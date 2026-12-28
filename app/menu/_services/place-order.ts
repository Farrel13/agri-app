import crypto from "crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import {
  isValidEntityId,
  isValidUsername,
  sanitizePlainText,
} from "@/lib/security-validators";
import {
  createSandboxPaymentToken,
  notifyMenuOutOfStock,
} from "@/lib/menu-order-security";
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";
import {
  generateSandboxRef,
  getCallerRateKey,
  recordPaidMenuOrderEffects,
  resolveOrderPaymentMethod,
  revalidateStorefrontPaths,
  type SandboxPaymentMethod,
} from "./helpers";

export interface PlaceMenuOrderInput {
  restaurantUsername: string;
  items: Array<{ menuId: string; quantity: number }>;
  customerName: string;
  tableOrNote?: string;
  paymentMethod: SandboxPaymentMethod;
}

export async function executePlaceMenuOrder(input: PlaceMenuOrderInput) {
  try {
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
      "place_menu_order",
      rateKey,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const cleanUsername = (input.restaurantUsername || "").trim().toLowerCase();
    if (!isValidUsername(cleanUsername)) {
      return { success: false, message: "Restoran tujuan tidak valid." };
    }

    const isRestaurantBuyer = Boolean(
      session?.user?.id && session.user.role === "RESTAURANT"
    );
    const paymentMethod = resolveOrderPaymentMethod(
      isRestaurantBuyer,
      input.paymentMethod
    );

    const customerName = sanitizePlainText(input.customerName, 80);
    if (customerName.length < 2) {
      return {
        success: false,
        message: "Nama pemesan wajib diisi (minimal 2 karakter).",
      };
    }

    const tableOrNote = sanitizePlainText(input.tableOrNote, 200) || null;

    if (!Array.isArray(input.items) || input.items.length === 0) {
      return { success: false, message: "Keranjang belanja masih kosong." };
    }

    if (input.items.length > 50) {
      return {
        success: false,
        message: "Maksimal 50 item menu dalam satu kali pesanan.",
      };
    }

    const mergedMap = new Map<string, number>();
    for (const raw of input.items) {
      if (!raw || !isValidEntityId(raw.menuId)) {
        return { success: false, message: "ID menu pada keranjang tidak valid." };
      }
      const qty = Math.floor(Number(raw.quantity));
      if (!Number.isInteger(qty) || qty <= 0 || qty > 1_000_000) {
        return {
          success: false,
          message: "Jumlah pesanan tiap menu harus berupa bilangan bulat positif.",
        };
      }
      mergedMap.set(raw.menuId, (mergedMap.get(raw.menuId) || 0) + qty);
    }

    const restaurant = await prisma.user.findFirst({
      where: { username: cleanUsername, role: "RESTAURANT" },
      select: { id: true, name: true, username: true },
    });

    if (!restaurant) {
      return { success: false, message: "Restoran tidak ditemukan." };
    }

    const menuIds = Array.from(mergedMap.keys()).sort();
    const menus = await prisma.restaurantMenu.findMany({
      where: { id: { in: menuIds }, userId: restaurant.id },
      select: { id: true, name: true, sellingPrice: true, stock: true },
    });

    if (menus.length !== menuIds.length) {
      return {
        success: false,
        message: "Sebagian menu tidak ditemukan di restoran ini.",
      };
    }

    const menuById = new Map(menus.map((m) => [m.id, m]));
    const shortages: Array<{
      menuId: string;
      name: string;
      stock: number;
      requestedQty: number;
    }> = [];

    for (const menuId of menuIds) {
      const m = menuById.get(menuId)!;
      const requestedQty = mergedMap.get(menuId)!;
      if (m.stock <= 0 || m.stock < requestedQty) {
        shortages.push({ menuId: m.id, name: m.name, stock: m.stock, requestedQty });
      }
    }

    if (shortages.length > 0) {
      const linkUrl = restaurant.username
        ? `/menu/${encodeURIComponent(restaurant.username)}`
        : "/restoran/keuangan";
      await prisma.notification.createMany({
        data: shortages.map((s) => {
          const statusDetail =
            s.stock < 0 ? `stok minus (${s.stock} porsi)` : `tersisa ${s.stock} porsi`;
          const requestNote =
            s.requestedQty > s.stock
              ? ` Pembeli mencoba memesan ${s.requestedQty} porsi.`
              : "";
          return {
            userId: restaurant.id,
            type: "STOK_HABIS" as const,
            title: `Menu Habis: ${s.name}`,
            message: `Stok menu "${s.name}" saat ini habis (${statusDetail}).${requestNote} Segera perbarui stok di etalase restoran.`,
            linkUrl,
          };
        }),
      });
      revalidateStorefrontPaths(restaurant.username);
      const first = shortages[0];
      return {
        success: false,
        message:
          first.stock <= 0
            ? `Maaf, menu "${first.name}" sedang habis (stok ${first.stock} porsi). Notifikasi habis telah dikirim ke restoran.`
            : `Stok "${first.name}" tidak mencukupi (tersisa ${first.stock} porsi, diminta ${first.requestedQty}). Notifikasi telah dikirim ke restoran.`,
        outOfStockMenuIds: shortages.map((s) => s.menuId),
      };
    }

    const orderNumber = `MENU-ORD-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    const sandboxRef = generateSandboxRef(paymentMethod);
    const isBalancePayment = paymentMethod === "SALDO_PENDAPATAN";
    const isSelfConsumption = Boolean(
      isBalancePayment && session?.user?.id && restaurant.id === session.user.id
    );
    const paidAtNow = new Date();

    const created = await prisma.$transaction(async (tx) => {
      let availableBefore = 0;
      if (isBalancePayment && session?.user?.id) {
        const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
        availableBefore = balance.availableBalance;
      }

      let totalAmount = 0;
      const orderItemsData: Array<{
        menuId: string;
        quantity: number;
        pricePerUnit: number;
        subtotal: number;
      }> = [];
      const depletedNames: string[] = [];

      for (const menuId of menuIds) {
        const qty = mergedMap.get(menuId)!;
        const m = menuById.get(menuId)!;

        const updated = await tx.restaurantMenu.updateMany({
          where: { id: menuId, userId: restaurant.id, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        });

        if (updated.count === 0) {
          throw new Error(`OUT_OF_STOCK:${menuId}:${m.name}`);
        }

        const freshMenu = await tx.restaurantMenu.findUnique({
          where: { id: menuId },
          select: { stock: true, name: true, sellingPrice: true },
        });

        if (!freshMenu) {
          throw new Error(`MENU_MISSING:${menuId}`);
        }

        if (freshMenu.stock <= 0) {
          depletedNames.push(freshMenu.name);
          await notifyMenuOutOfStock(tx, {
            menuName: freshMenu.name,
            currentStock: freshMenu.stock,
            ownerId: restaurant.id,
            restaurantUsername: restaurant.username,
          });
        }

        const subtotal = freshMenu.sellingPrice * qty;
        totalAmount += subtotal;
        orderItemsData.push({
          menuId,
          quantity: qty,
          pricePerUnit: freshMenu.sellingPrice,
          subtotal,
        });
      }

      if (isBalancePayment && availableBefore < totalAmount) {
        throw new Error(`SALDO_TIDAK_CUKUP:${availableBefore}:${totalAmount}`);
      }

      const order = await tx.menuOrder.create({
        data: {
          orderNumber,
          status: isBalancePayment ? "SELESAI" : "MENUNGGU_PEMBAYARAN",
          totalAmount,
          paymentMethod,
          paymentStatus: isBalancePayment ? "LUNAS" : "PENDING",
          paidAt: isBalancePayment ? paidAtNow : null,
          sandboxRef,
          customerName,
          tableOrNote,
          buyerId: session?.user?.id ?? null,
          restaurantId: restaurant.id,
          items: { create: orderItemsData },
        },
        include: {
          items: {
            include: {
              menu: { select: { id: true, name: true, category: true } },
            },
          },
        },
      });

      if (isBalancePayment && session?.user?.id) {
        await recordPaidMenuOrderEffects(tx, {
          orderNumber,
          totalAmount,
          customerName,
          tableOrNote,
          restaurantId: restaurant.id,
          buyerId: session.user.id,
          paymentMethod,
          isSelfConsumption,
          paidAt: paidAtNow,
          items: orderItemsData,
          buyerLabel: "Pembelian Restoran",
          notificationTitle: `Pembayaran Lunas #${orderNumber}`,
          notificationMessage: `${customerName} memesan ${orderItemsData.length} jenis menu senilai Rp ${totalAmount.toLocaleString("id-ID")} (Lunas via Saldo Pendapatan).`,
        });
      } else {
        await tx.notification.create({
          data: {
            userId: restaurant.id,
            type: "PESANAN_BARU",
            title: `Pesanan Etalase Baru #${orderNumber}`,
            message: `${customerName} memesan ${orderItemsData.length} jenis menu senilai Rp ${totalAmount.toLocaleString("id-ID")} (Menunggu Pembayaran Sandbox ${paymentMethod}).`,
            linkUrl: `/menu/${encodeURIComponent(restaurant.username)}`,
          },
        });
      }

      return {
        order,
        depletedNames,
        remainingBalance: isBalancePayment
          ? Math.max(0, availableBefore - totalAmount)
          : undefined,
      };
    }, { timeout: 10_000 });

    const paymentToken = createSandboxPaymentToken(
      created.order.id,
      created.order.orderNumber
    );

    logServerEvent({
      severity: "INFO",
      action: "BUYER_PLACE_MENU_ORDER",
      message: `Pesanan etalase #${created.order.orderNumber} dibuat untuk '${restaurant.username}' senilai Rp ${created.order.totalAmount.toLocaleString("id-ID")}`,
      userId: session?.user?.id,
      endpoint: "ServerAction:placeMenuOrderAction",
      metadata: {
        orderId: created.order.id,
        restaurantId: restaurant.id,
        paymentMethod,
        totalAmount: created.order.totalAmount,
      },
    }).catch(() => {});

    revalidateStorefrontPaths(restaurant.username);
    if (session?.user?.username && session.user.username !== restaurant.username) {
      revalidateStorefrontPaths(session.user.username);
    }

    return {
      success: true,
      isSelfConsumption,
      remainingBalance: created.remainingBalance,
      message: isSelfConsumption
        ? `Konsumsi sendiri #${created.order.orderNumber} berhasil dicatat (-Rp ${created.order.totalAmount.toLocaleString("id-ID")} dari Saldo Pendapatan, sisa Rp ${(created.remainingBalance ?? 0).toLocaleString("id-ID")})!`
        : isBalancePayment
        ? `Pesanan #${created.order.orderNumber} berhasil dibayar lunas dari Saldo Pendapatan (sisa Rp ${(created.remainingBalance ?? 0).toLocaleString("id-ID")})!`
        : created.depletedNames.length > 0
        ? `Pesanan #${created.order.orderNumber} dibuat! Menu ${created.depletedNames.join(", ")} kini habis & restoran telah dinotifikasi. Selesaikan pembayaran Sandbox.`
        : `Pesanan #${created.order.orderNumber} berhasil dibuat! Silakan selesaikan pembayaran Sandbox.`,
      paymentToken,
      order: {
        id: created.order.id,
        orderNumber: created.order.orderNumber,
        status: created.order.status,
        totalAmount: created.order.totalAmount,
        paymentMethod: created.order.paymentMethod as SandboxPaymentMethod,
        paymentStatus: created.order.paymentStatus,
        paidAt: created.order.paidAt ? created.order.paidAt.toISOString() : null,
        sandboxRef: created.order.sandboxRef,
        customerName: created.order.customerName,
        tableOrNote: created.order.tableOrNote,
        createdAt: created.order.createdAt.toISOString(),
        restaurant: {
          id: restaurant.id,
          name: restaurant.name,
          username: restaurant.username,
        },
        items: created.order.items.map((item) => ({
          id: item.id,
          menuId: item.menuId,
          menuName: item.menu.name,
          category: item.menu.category,
          quantity: item.quantity,
          pricePerUnit: item.pricePerUnit,
          subtotal: item.subtotal,
        })),
      },
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : "";
    if (errMsg.startsWith("SALDO_TIDAK_CUKUP:")) {
      const [, avail, needed] = errMsg.split(":");
      return {
        success: false,
        message: `Saldo pendapatan penjualan menu tidak mencukupi (tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, total pesanan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
      };
    }
    if (errMsg.startsWith("OUT_OF_STOCK:")) {
      const parts = errMsg.split(":");
      const menuId = parts[1];
      const menuName = parts.slice(2).join(":") || "Menu";
      const menu = await prisma.restaurantMenu.findUnique({
        where: { id: menuId },
        select: {
          stock: true,
          userId: true,
          user: { select: { username: true } },
        },
      });
      if (menu) {
        await notifyMenuOutOfStock(prisma, {
          menuName,
          currentStock: menu.stock,
          ownerId: menu.userId,
          restaurantUsername: menu.user.username,
        }).catch(() => {});
        revalidateStorefrontPaths(menu.user.username);
      }
      return {
        success: false,
        message: `Stok "${menuName}" baru saja habis / tidak mencukupi. Restoran telah menerima notifikasi stok habis.`,
        outOfStockMenuIds: menuId ? [menuId] : [],
      };
    }

    console.error("Gagal membuat pesanan menu:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat memproses pesanan menu.",
    };
  }
}
