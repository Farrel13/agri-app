import crypto from "crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";

export type SandboxPaymentMethod =
  | "QRIS"
  | "TRANSFER_BANK"
  | "E_WALLET"
  | "SALDO_PENDAPATAN";

export const ALLOWED_SANDBOX_METHODS: SandboxPaymentMethod[] = [
  "QRIS",
  "TRANSFER_BANK",
  "E_WALLET",
  "SALDO_PENDAPATAN",
];

export async function getCallerRateKey(userId?: string): Promise<string> {
  if (userId) return `user:${userId}`;
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const ip = forwarded
      ? forwarded.split(",")[0].trim()
      : hdrs.get("x-real-ip") || "anon";
    return `ip:${ip}`;
  } catch {
    return "ip:anon";
  }
}

export function generateSandboxRef(method: SandboxPaymentMethod): string {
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

export function revalidateStorefrontPaths(username?: string) {
  revalidatePath("/menu");
  if (username) {
    revalidatePath(`/menu/${encodeURIComponent(username)}`);
  }
  revalidatePath("/restoran");
  revalidatePath("/restoran/keuangan");
}

export function resolveOrderPaymentMethod(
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

export interface SettledOrderItem {
  menuId: string;
  quantity: number;
  pricePerUnit: number;
  subtotal: number;
}

/**
 * Mencatat efek samping finansial & notifikasi untuk pesanan menu yang sudah LUNAS
 * (dipakai bersama oleh placeMenuOrderAction & confirmSandboxMenuPaymentAction).
 */
export async function recordPaidMenuOrderEffects(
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
