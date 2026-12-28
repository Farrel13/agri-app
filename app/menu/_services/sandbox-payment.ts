import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { isValidEntityId } from "@/lib/security-validators";
import { verifySandboxPaymentToken } from "@/lib/menu-order-security";
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";
import {
  generateSandboxRef,
  getCallerRateKey,
  recordPaidMenuOrderEffects,
  resolveOrderPaymentMethod,
  revalidateStorefrontPaths,
  type SandboxPaymentMethod,
} from "./helpers";

export interface ConfirmSandboxPaymentInput {
  orderId: string;
  paymentMethod?: SandboxPaymentMethod;
  paymentToken?: string;
  simulateFailure?: boolean;
}

export async function executeConfirmSandboxMenuPayment(
  input: ConfirmSandboxPaymentInput
) {
  try {
    if (!isValidEntityId(input.orderId)) {
      return { success: false, message: "ID pesanan tidak valid." };
    }

    const session = await getServerSession(authOptions);
    if (session?.user?.role === "ADMIN") {
      return {
        success: false,
        message:
          "Role Admin dibatasi dari aktivitas transaksi jual-beli. Gunakan akun pembeli/restoran untuk bertransaksi.",
      };
    }

    const rateKey = await getCallerRateKey(session?.user?.id);
    const rateCheck = await checkServerActionRateLimit(
      "confirm_sandbox_menu_payment",
      rateKey,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const order = await prisma.menuOrder.findUnique({
      where: { id: input.orderId },
      include: {
        restaurant: { select: { id: true, name: true, username: true } },
        items: {
          include: {
            menu: { select: { id: true, name: true, stock: true } },
          },
        },
      },
    });

    if (!order) {
      return { success: false, message: "Pesanan tidak ditemukan." };
    }

    const isBuyerOwner = Boolean(
      session?.user?.id && order.buyerId && order.buyerId === session.user.id
    );
    const hasValidToken = verifySandboxPaymentToken(
      order.id,
      order.orderNumber,
      input.paymentToken
    );

    if (!isBuyerOwner && !hasValidToken) {
      return {
        success: false,
        message: "Akses pembayaran sandbox tidak sah atau sesi kedaluwarsa.",
      };
    }

    if (order.paymentStatus === "LUNAS") {
      return {
        success: true,
        alreadyPaid: true,
        message: `Pesanan #${order.orderNumber} sudah berstatus LUNAS.`,
      };
    }

    if (order.paymentStatus !== "PENDING") {
      return {
        success: false,
        message: `Pesanan #${order.orderNumber} tidak lagi menunggu pembayaran (${order.paymentStatus}).`,
      };
    }

    const isRestaurantBuyer = Boolean(
      session?.user?.id && session.user.role === "RESTAURANT"
    );

    const chosenMethod = resolveOrderPaymentMethod(
      isRestaurantBuyer,
      input.paymentMethod,
      order.paymentMethod
    );

    if (input.simulateFailure) {
      await prisma.$transaction(async (tx) => {
        const res = await tx.menuOrder.updateMany({
          where: { id: order.id, paymentStatus: "PENDING" },
          data: { paymentStatus: "GAGAL", status: "DIBATALKAN" },
        });
        if (res.count === 0) return;

        await Promise.all(
          order.items.map((item) =>
            tx.restaurantMenu.update({
              where: { id: item.menuId },
              data: { stock: { increment: item.quantity } },
            })
          )
        );
      }, { timeout: 10_000 });

      revalidateStorefrontPaths(order.restaurant.username);
      return {
        success: false,
        paymentFailed: true,
        message: `Simulasi pembayaran Sandbox GAGAL untuk #${order.orderNumber}. Stok porsi dikembalikan.`,
      };
    }

    const nextSandboxRef =
      order.paymentMethod === chosenMethod && order.sandboxRef
        ? order.sandboxRef
        : generateSandboxRef(chosenMethod);

    if (
      chosenMethod === "SALDO_PENDAPATAN" &&
      (!session?.user?.id ||
        session.user.role !== "RESTAURANT" ||
        !isBuyerOwner)
    ) {
      return {
        success: false,
        message:
          "Pembayaran dengan Saldo Pendapatan hanya dapat dilakukan oleh akun Restoran pemilik pesanan.",
      };
    }

    const paidAt = new Date();
    const isSelfConsumptionPayment = Boolean(
      chosenMethod === "SALDO_PENDAPATAN" &&
        session?.user?.id &&
        order.restaurantId === session.user.id
    );

    let remainingBalance: number | undefined;

    const confirmed = await prisma.$transaction(async (tx) => {
      if (chosenMethod === "SALDO_PENDAPATAN" && session?.user?.id) {
        const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
        if (balance.availableBalance < order.totalAmount) {
          throw new Error(
            `SALDO_TIDAK_CUKUP:${balance.availableBalance}:${order.totalAmount}`
          );
        }
        remainingBalance = Math.max(
          0,
          balance.availableBalance - order.totalAmount
        );
      }

      const claim = await tx.menuOrder.updateMany({
        where: { id: order.id, paymentStatus: "PENDING" },
        data: {
          paymentStatus: "LUNAS",
          status: "SELESAI",
          paymentMethod: chosenMethod,
          sandboxRef: nextSandboxRef,
          paidAt,
        },
      });

      if (claim.count === 0) {
        return false;
      }

      await recordPaidMenuOrderEffects(tx, {
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        customerName: order.customerName,
        tableOrNote: order.tableOrNote,
        restaurantId: order.restaurantId,
        buyerId: session?.user?.id,
        paymentMethod: chosenMethod,
        isSelfConsumption: isSelfConsumptionPayment,
        paidAt,
        items: order.items,
        buyerLabel: "Pembelian Pembeli",
        notificationTitle: `Pembayaran ${chosenMethod === "SALDO_PENDAPATAN" ? "Saldo Pendapatan" : "Sandbox"} Lunas #${order.orderNumber}`,
        notificationMessage: `Pembayaran Rp ${order.totalAmount.toLocaleString("id-ID")} dari ${order.customerName} (${chosenMethod}) berhasil diverifikasi.`,
      });

      return true;
    }, { timeout: 10_000 });

    if (!confirmed) {
      return {
        success: true,
        alreadyPaid: true,
        message: `Pesanan #${order.orderNumber} sudah dibayar sebelumnya.`,
      };
    }

    logServerEvent({
      severity: "INFO",
      action: "SANDBOX_MENU_PAYMENT_PAID",
      message: `Pembayaran LUNAS untuk #${order.orderNumber} (${chosenMethod}) senilai Rp ${order.totalAmount.toLocaleString("id-ID")}`,
      userId: session?.user?.id,
      endpoint: "ServerAction:confirmSandboxMenuPaymentAction",
      metadata: {
        orderId: order.id,
        restaurantId: order.restaurantId,
        paymentMethod: chosenMethod,
        sandboxRef: nextSandboxRef,
      },
    }).catch(() => {});

    revalidateStorefrontPaths(order.restaurant.username);
    if (
      session?.user?.username &&
      session.user.username !== order.restaurant.username
    ) {
      revalidateStorefrontPaths(session.user.username);
    }

    return {
      success: true,
      remainingBalance,
      message: isSelfConsumptionPayment
        ? `Konsumsi sendiri #${order.orderNumber} dibayar dari Saldo Pendapatan (sisa Rp ${(remainingBalance ?? 0).toLocaleString("id-ID")})!`
        : chosenMethod === "SALDO_PENDAPATAN"
        ? `Pembayaran via Saldo Pendapatan LUNAS (sisa saldo Rp ${(remainingBalance ?? 0).toLocaleString("id-ID")})! Terima kasih, ${order.customerName}.`
        : `Pembayaran Sandbox (${chosenMethod}) LUNAS! Terima kasih, ${order.customerName}.`,
      paidAt: paidAt.toISOString(),
      sandboxRef: nextSandboxRef,
      paymentMethod: chosenMethod,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SALDO_TIDAK_CUKUP:")) {
      const [, avail, needed] = error.message.split(":");
      return {
        success: false,
        message: `Saldo pendapatan penjualan menu tidak mencukupi (tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, total pesanan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
      };
    }
    console.error("Gagal memproses pembayaran sandbox:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat memverifikasi pembayaran sandbox.",
    };
  }
}
