"use server";

import crypto from "crypto";
import { headers } from "next/headers";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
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
  verifySandboxPaymentToken,
} from "@/lib/menu-order-security";

export type SandboxPaymentMethod = "QRIS" | "TRANSFER_BANK" | "E_WALLET";
const ALLOWED_SANDBOX_METHODS: SandboxPaymentMethod[] = [
  "QRIS",
  "TRANSFER_BANK",
  "E_WALLET",
];

async function getCallerRateKey(userId?: string): Promise<string> {
  if (userId) return `user:${userId}`;
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : hdrs.get("x-real-ip") || "anon";
    return `ip:${ip}`;
  } catch {
    return "ip:anon";
  }
}

function generateSandboxRef(method: SandboxPaymentMethod): string {
  const hex = crypto.randomBytes(4).toString("hex").toUpperCase();
  if (method === "TRANSFER_BANK") {
    const digits = crypto.randomInt(10000000, 99999999);
    return `8808${digits}`;
  }
  if (method === "E_WALLET") {
    const digits = crypto.randomInt(100000, 999999);
    return `0812-SBX-${digits}`;
  }
  return `SBX-QRIS-${hex}`;
}

function revalidateStorefrontPaths(username?: string) {
  revalidatePath("/menu");
  if (username) {
    revalidatePath(`/menu/${encodeURIComponent(username)}`);
  }
  revalidatePath("/restoran");
  revalidatePath("/restoran/keuangan");
}

export async function placeMenuOrderAction(input: {
  restaurantUsername: string;
  items: Array<{ menuId: string; quantity: number }>;
  customerName: string;
  tableOrNote?: string;
  paymentMethod: SandboxPaymentMethod;
}) {
  try {
    const session = await getServerSession(authOptions);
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

    const paymentMethod: SandboxPaymentMethod = ALLOWED_SANDBOX_METHODS.includes(
      input.paymentMethod
    )
      ? input.paymentMethod
      : "QRIS";

    const customerName = sanitizePlainText(input.customerName, 80);
    if (customerName.length < 2) {
      return {
        success: false,
        message: "Nama pemesan wajib diisi (minimal 2 karakter).",
      };
    }

    const tableOrNote = sanitizePlainText(input.tableOrNote, 200) || null;

    if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
      return {
        success: false,
        message: "Keranjang belanja kosong atau melebihi batas item.",
      };
    }

    // Gabungkan & validasi kuantitas per menuId agar tidak ada manipulasi duplikat ID
    const mergedMap = new Map<string, number>();
    for (const raw of input.items) {
      if (!raw || !isValidEntityId(raw.menuId)) {
        return { success: false, message: "ID menu pada keranjang tidak valid." };
      }
      const qty = Math.floor(Number(raw.quantity));
      if (!Number.isInteger(qty) || qty <= 0 || qty > 100) {
        return {
          success: false,
          message: "Jumlah pesanan tiap menu harus bilangan bulat antara 1 - 100.",
        };
      }
      const nextQty = (mergedMap.get(raw.menuId) || 0) + qty;
      if (nextQty > 100) {
        return {
          success: false,
          message: "Maksimal 100 porsi per menu dalam satu transaksi.",
        };
      }
      mergedMap.set(raw.menuId, nextQty);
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
      where: {
        id: { in: menuIds },
        userId: restaurant.id,
      },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        stock: true,
      },
    });

    if (menus.length !== menuIds.length) {
      return {
        success: false,
        message: "Sebagian menu tidak ditemukan di restoran ini.",
      };
    }

    const menuById = new Map(menus.map((m) => [m.id, m]));

    // Cek awal stok habis/minus sebelum transaksi & kirim notifikasi jika stok habis
    const shortages: Array<{ menuId: string; name: string; stock: number; requestedQty: number }> =
      [];
    for (const menuId of menuIds) {
      const m = menuById.get(menuId)!;
      const requestedQty = mergedMap.get(menuId)!;
      if (m.stock <= 0 || m.stock < requestedQty) {
        shortages.push({
          menuId: m.id,
          name: m.name,
          stock: m.stock,
          requestedQty,
        });
      }
    }

    if (shortages.length > 0) {
      for (const s of shortages) {
        await notifyMenuOutOfStock(prisma, {
          menuName: s.name,
          currentStock: s.stock,
          requestedQty: s.requestedQty,
          ownerId: restaurant.id,
          restaurantUsername: restaurant.username,
        });
      }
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

    const created = await prisma.$transaction(async (tx) => {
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

        // Atomic decrement untuk mencegah race condition stok minus
        const updated = await tx.restaurantMenu.updateMany({
          where: {
            id: menuId,
            userId: restaurant.id,
            stock: { gte: qty },
          },
          data: {
            stock: { decrement: qty },
          },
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

      const order = await tx.menuOrder.create({
        data: {
          orderNumber,
          status: "MENUNGGU_PEMBAYARAN",
          totalAmount,
          paymentMethod,
          paymentStatus: "PENDING",
          sandboxRef,
          customerName,
          tableOrNote,
          buyerId: session?.user?.id ?? null,
          restaurantId: restaurant.id,
          items: {
            create: orderItemsData,
          },
        },
        include: {
          items: {
            include: {
              menu: { select: { id: true, name: true, category: true } },
            },
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: restaurant.id,
          type: "PESANAN_BARU",
          title: `Pesanan Etalase Baru #${orderNumber}`,
          message: `${customerName} memesan ${orderItemsData.length} jenis menu senilai Rp ${totalAmount.toLocaleString(
            "id-ID"
          )} (Menunggu Pembayaran Sandbox ${paymentMethod}).`,
          linkUrl: `/menu/${encodeURIComponent(restaurant.username)}`,
        },
      });

      return { order, depletedNames };
    });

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

    return {
      success: true,
      message:
        created.depletedNames.length > 0
          ? `Pesanan #${created.order.orderNumber} dibuat! Menu ${created.depletedNames.join(
              ", "
            )} kini habis & restoran telah dinotifikasi. Selesaikan pembayaran Sandbox.`
          : `Pesanan #${created.order.orderNumber} berhasil dibuat! Silakan selesaikan pembayaran Sandbox.`,
      paymentToken,
      order: {
        id: created.order.id,
        orderNumber: created.order.orderNumber,
        status: created.order.status,
        totalAmount: created.order.totalAmount,
        paymentMethod: created.order.paymentMethod as SandboxPaymentMethod,
        paymentStatus: created.order.paymentStatus,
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

export async function confirmSandboxMenuPaymentAction(input: {
  orderId: string;
  paymentMethod?: SandboxPaymentMethod;
  paymentToken?: string;
  simulateFailure?: boolean;
}) {
  try {
    if (!isValidEntityId(input.orderId)) {
      return { success: false, message: "ID pesanan tidak valid." };
    }

    const session = await getServerSession(authOptions);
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

    const chosenMethod: SandboxPaymentMethod =
      input.paymentMethod && ALLOWED_SANDBOX_METHODS.includes(input.paymentMethod)
        ? input.paymentMethod
        : (ALLOWED_SANDBOX_METHODS.includes(order.paymentMethod as SandboxPaymentMethod)
            ? (order.paymentMethod as SandboxPaymentMethod)
            : "QRIS");

    if (input.simulateFailure) {
      await prisma.$transaction(async (tx) => {
        const res = await tx.menuOrder.updateMany({
          where: { id: order.id, paymentStatus: "PENDING" },
          data: {
            paymentStatus: "GAGAL",
            status: "DIBATALKAN",
          },
        });
        if (res.count === 0) return;

        // Kembalikan stok porsi jika pembayaran sandbox disimulasikan gagal/dibatalkan
        for (const item of order.items) {
          await tx.restaurantMenu.update({
            where: { id: item.menuId },
            data: { stock: { increment: item.quantity } },
          });
        }
      });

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

    const paidAt = new Date();

    const confirmed = await prisma.$transaction(async (tx) => {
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

      for (const item of order.items) {
        await tx.restaurantMenu.update({
          where: { id: item.menuId },
          data: {
            soldCount: { increment: item.quantity },
          },
        });

        await tx.restaurantMenuSale.create({
          data: {
            menuId: item.menuId,
            userId: order.restaurantId,
            portionsSold: item.quantity,
            sellingPrice: item.pricePerUnit,
            totalRevenue: item.subtotal,
            notes: `Pembelian Pembeli #${order.orderNumber} (${order.customerName}) via Sandbox ${chosenMethod}`,
            soldAt: paidAt,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: order.restaurantId,
          type: "PESANAN_BARU",
          title: `Pembayaran Sandbox Lunas #${order.orderNumber}`,
          message: `Pembayaran Rp ${order.totalAmount.toLocaleString(
            "id-ID"
          )} dari ${order.customerName} (${chosenMethod}) berhasil diverifikasi (Sandbox).`,
          linkUrl: "/restoran/keuangan",
        },
      });

      return true;
    });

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
      message: `Pembayaran sandbox LUNAS untuk #${order.orderNumber} (${chosenMethod}) senilai Rp ${order.totalAmount.toLocaleString("id-ID")}`,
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

    return {
      success: true,
      message: `Pembayaran Sandbox (${chosenMethod}) LUNAS! Terima kasih, ${order.customerName}.`,
      paidAt: paidAt.toISOString(),
      sandboxRef: nextSandboxRef,
      paymentMethod: chosenMethod,
    };
  } catch (error) {
    console.error("Gagal memproses pembayaran sandbox:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat memverifikasi pembayaran sandbox.",
    };
  }
}
