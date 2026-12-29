import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { isValidEntityId } from "@/lib/security-validators";
import { getCallerRateKey, revalidateStorefrontPaths } from "./helpers";

/**
 * Membatalkan pesanan menu restoran (oleh Pembeli pemilik pesanan atau Restoran terkait)
 * dan mengembalikan seluruh porsi ke stok menu persediaan sebelum pesanan dibuat.
 */
export async function executeCancelMenuOrder(orderId: string) {
  try {
    if (!isValidEntityId(orderId)) {
      return { success: false, message: "ID pesanan menu tidak valid." };
    }

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return { success: false, message: "Silakan login untuk membatalkan pesanan." };
    }

    if (session.user.role === "ADMIN") {
      return {
        success: false,
        message: "Role Admin dibatasi dari aktivitas pembatalan/intervensi transaksi.",
      };
    }

    const rateKey = await getCallerRateKey(session.user.id);
    const rateCheck = await checkServerActionRateLimit(
      "cancel_menu_order",
      rateKey,
      15,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const order = await prisma.menuOrder.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { id: true, name: true, username: true } },
        items: {
          include: {
            menu: { select: { id: true, name: true, soldCount: true } },
          },
        },
      },
    });

    if (!order) {
      return { success: false, message: "Pesanan menu tidak ditemukan." };
    }

    const isBuyerOwner = Boolean(order.buyerId && order.buyerId === session.user.id);
    const isRestaurantOwner = order.restaurantId === session.user.id;
    if (!isBuyerOwner && !isRestaurantOwner) {
      return {
        success: false,
        message: "Anda tidak berhak membatalkan pesanan menu ini.",
      };
    }

    if (order.status === "DIBATALKAN" || order.paymentStatus === "GAGAL" || order.paymentStatus === "REFUND") {
      return {
        success: false,
        message: `Pesanan #${order.orderNumber} sudah dibatalkan sebelumnya.`,
      };
    }

    const wasPaid = order.paymentStatus === "LUNAS";
    const nextPaymentStatus = wasPaid ? "REFUND" : "GAGAL";

    const cancelled = await prisma.$transaction(async (tx) => {
      const claim = await tx.menuOrder.updateMany({
        where: {
          id: order.id,
          status: { not: "DIBATALKAN" },
        },
        data: {
          status: "DIBATALKAN",
          paymentStatus: nextPaymentStatus,
        },
      });

      if (claim.count === 0) return false;

      // 1. Kembalikan seluruh porsi ke stok menu persediaan sebelum pesanan dibuat
      for (const item of order.items) {
        const nextSold = wasPaid
          ? Math.max(0, (item.menu?.soldCount ?? 0) - item.quantity)
          : undefined;
        await tx.restaurantMenu.update({
          where: { id: item.menuId },
          data: {
            stock: { increment: item.quantity },
            ...(nextSold !== undefined ? { soldCount: nextSold } : {}),
          },
        });
      }

      // 2. Jika pesanan sempat tercatat LUNAS, bersihkan catatan penjualan/konsumsi terkait nomor pesanan ini
      if (wasPaid) {
        await Promise.all([
          tx.restaurantMenuSale.deleteMany({
            where: {
              userId: order.restaurantId,
              notes: { contains: `#${order.orderNumber}` },
            },
          }),
          tx.restaurantSelfConsumption.deleteMany({
            where: {
              userId: order.restaurantId,
              notes: { contains: `#${order.orderNumber}` },
            },
          }),
        ]);
      }

      // 3. Kirim notifikasi ke pihak lawan
      const notifyTargetId = isRestaurantOwner ? order.buyerId : order.restaurantId;
      if (notifyTargetId && notifyTargetId !== session.user.id) {
        await tx.notification.create({
          data: {
            userId: notifyTargetId,
            type: "STATUS_PESANAN",
            title: `Pesanan Menu #${order.orderNumber} Dibatalkan`,
            message: wasPaid
              ? `${session.user.name} membatalkan pesanan #${order.orderNumber}. Dana Rp ${order.totalAmount.toLocaleString("id-ID")} dikembalikan (REFUND), pendapatan restoran dikurangi, dan seluruh porsi kembali ke stok menu.`
              : `${session.user.name} membatalkan pesanan #${order.orderNumber}. Seluruh porsi telah dikembalikan ke stok menu persediaan.`,
            linkUrl: isRestaurantOwner ? "/menu" : "/restoran/keuangan",
          },
        });
      }

      return true;
    }, { timeout: 10_000 });

    if (!cancelled) {
      return {
        success: false,
        message: `Pesanan #${order.orderNumber} sudah dibatalkan sebelumnya.`,
      };
    }

    logServerEvent({
      severity: "INFO",
      action: "CANCEL_MENU_ORDER",
      message: `Pesanan menu #${order.orderNumber} dibatalkan oleh '${session.user.username}' (stok dikembalikan)`,
      userId: session.user.id,
      endpoint: "ServerAction:cancelMenuOrderAction",
      metadata: { orderId: order.id, restaurantId: order.restaurantId, wasPaid },
    }).catch(() => {});

    revalidateStorefrontPaths(order.restaurant.username);
    if (session.user.username && session.user.username !== order.restaurant.username) {
      revalidateStorefrontPaths(session.user.username);
    }

    const wasPaidByBalance = wasPaid && order.paymentMethod === "SALDO_PENDAPATAN";

    return {
      success: true,
      refundedAmount: wasPaidByBalance ? order.totalAmount : 0,
      message: wasPaidByBalance
        ? `Pesanan #${order.orderNumber} dibatalkan! Saldo Pendapatan Rp ${order.totalAmount.toLocaleString("id-ID")} dikembalikan, pendapatan restoran dikurangi, dan stok menu dipulihkan.`
        : wasPaid
        ? `Pesanan #${order.orderNumber} dibatalkan! Dana Rp ${order.totalAmount.toLocaleString("id-ID")} dikembalikan (REFUND), pendapatan restoran dikurangi, dan stok menu dipulihkan.`
        : `Pesanan #${order.orderNumber} berhasil dibatalkan dan seluruh porsi telah dikembalikan ke stok persediaan menu.`,
    };
  } catch (error) {
    console.error("Gagal membatalkan pesanan menu:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat membatalkan pesanan menu.",
    };
  }
}
