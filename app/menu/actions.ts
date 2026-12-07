"use server";

import crypto from "crypto";
import { headers } from "next/headers";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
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
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";

export type SandboxPaymentMethod = "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "SALDO_PENDAPATAN";
const ALLOWED_SANDBOX_METHODS: SandboxPaymentMethod[] = [
  "QRIS",
  "TRANSFER_BANK",
  "E_WALLET",
  "SALDO_PENDAPATAN",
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
  if (method === "SALDO_PENDAPATAN") {
    return `SLD-${hex}`;
  }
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

function resolveOrderPaymentMethod(
  isRestaurantBuyer: boolean,
  requestedMethod?: SandboxPaymentMethod,
  fallbackMethod?: string
): SandboxPaymentMethod {
  if (isRestaurantBuyer) return "SALDO_PENDAPATAN";
  if (
    requestedMethod &&
    requestedMethod !== "SALDO_PENDAPATAN" &&
    ALLOWED_SANDBOX_METHODS.includes(requestedMethod)
  ) {
    return requestedMethod;
  }
  if (
    fallbackMethod &&
    fallbackMethod !== "SALDO_PENDAPATAN" &&
    ALLOWED_SANDBOX_METHODS.includes(fallbackMethod as SandboxPaymentMethod)
  ) {
    return fallbackMethod as SandboxPaymentMethod;
  }
  return "QRIS";
}

interface SettledOrderItem {
  menuId: string;
  quantity: number;
  pricePerUnit: number;
  subtotal: number;
}

/**
 * Mencatat efek samping finansial & notifikasi untuk pesanan menu yang sudah LUNAS
 * (dipakai bersama oleh placeMenuOrderAction & confirmSandboxMenuPaymentAction).
 */
async function recordPaidMenuOrderEffects(
  tx: Prisma.TransactionClient,
  params: {
    orderNumber: string;
    totalAmount: number;
    customerName: string;
    tableOrNote: string | null;
    restaurantId: string;
    buyerId?: string | null;
    paymentMethod: SandboxPaymentMethod;
    isSelfConsumption: boolean;
    paidAt: Date;
    items: SettledOrderItem[];
    buyerLabel: string;
    notificationTitle: string;
    notificationMessage: string;
  }
) {
  const {
    orderNumber,
    tableOrNote,
    restaurantId,
    buyerId,
    paymentMethod,
    isSelfConsumption,
    paidAt,
    items,
    buyerLabel,
    notificationTitle,
    notificationMessage,
  } = params;

  if (isSelfConsumption && buyerId) {
    await tx.restaurantSelfConsumption.createMany({
      data: items.map((item) => ({
        menuId: item.menuId,
        userId: buyerId,
        portions: item.quantity,
        unitPrice: item.pricePerUnit,
        totalAmount: item.subtotal,
        notes: [
          `Konsumsi sendiri via Etalase #${orderNumber}`,
          tableOrNote || null,
        ]
          .filter(Boolean)
          .join(" • ")
          .slice(0, 200),
        consumedAt: paidAt,
      })),
    });
    return;
  }

  const paymentLabel =
    paymentMethod === "SALDO_PENDAPATAN"
      ? "Saldo Pendapatan"
      : `Sandbox ${paymentMethod}`;

  await Promise.all([
    ...items.map((item) =>
      tx.restaurantMenu.update({
        where: { id: item.menuId },
        data: { soldCount: { increment: item.quantity } },
      })
    ),
    tx.restaurantMenuSale.createMany({
      data: items.map((item) => ({
        menuId: item.menuId,
        userId: restaurantId,
        portionsSold: item.quantity,
        sellingPrice: item.pricePerUnit,
        totalRevenue: item.subtotal,
        notes: `${buyerLabel} #${orderNumber} (${params.customerName}) via ${paymentLabel}`,
        soldAt: paidAt,
      })),
    }),
  ]);

  await tx.notification.create({
    data: {
      userId: restaurantId,
      type: "PESANAN_BARU",
      title: notificationTitle,
      message: notificationMessage,
      linkUrl: "/restoran/keuangan",
    },
  });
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

    const isRestaurantBuyer = Boolean(session?.user?.id && session.user.role === "RESTAURANT");

    // Setiap user dengan role RESTAURANT yang membeli menu otomatis memotong Saldo Pendapatan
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
      return {
        success: false,
        message: "Keranjang belanja masih kosong.",
      };
    }

    if (input.items.length > 50) {
      return {
        success: false,
        message: "Maksimal 50 item menu dalam satu kali pesanan.",
      };
    }

    // Gabungkan & validasi kuantitas per menuId agar tidak ada manipulasi duplikat ID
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
      const nextQty = (mergedMap.get(raw.menuId) || 0) + qty;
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
      const linkUrl = restaurant.username
        ? `/menu/${encodeURIComponent(restaurant.username)}`
        : "/restoran/keuangan";
      await prisma.notification.createMany({
        data: shortages.map((s) => {
          const statusDetail =
            s.stock < 0 ? `stok minus (${s.stock} porsi)` : `tersisa ${s.stock} porsi`;
          const requestNote =
            s.requestedQty > s.stock ? ` Pembeli mencoba memesan ${s.requestedQty} porsi.` : "";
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
          notificationMessage: `${customerName} memesan ${orderItemsData.length} jenis menu senilai Rp ${totalAmount.toLocaleString(
            "id-ID"
          )} (Lunas via Saldo Pendapatan).`,
        });
      } else {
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
      }

      return { order, depletedNames, remainingBalance: isBalancePayment ? Math.max(0, availableBefore - totalAmount) : undefined };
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

    const isRestaurantBuyer = Boolean(session?.user?.id && session.user.role === "RESTAURANT");

    const chosenMethod = resolveOrderPaymentMethod(
      isRestaurantBuyer,
      input.paymentMethod,
      order.paymentMethod
    );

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
      (!session?.user?.id || session.user.role !== "RESTAURANT" || !isBuyerOwner)
    ) {
      return {
        success: false,
        message: "Pembayaran dengan Saldo Pendapatan hanya dapat dilakukan oleh akun Restoran pemilik pesanan.",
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
        remainingBalance = Math.max(0, balance.availableBalance - order.totalAmount);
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
        notificationMessage: `Pembayaran Rp ${order.totalAmount.toLocaleString(
          "id-ID"
        )} dari ${order.customerName} (${chosenMethod}) berhasil diverifikasi.`,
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
    if (session?.user?.username && session.user.username !== order.restaurant.username) {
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
