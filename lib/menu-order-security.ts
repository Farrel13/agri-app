import crypto from "crypto";
import type { Prisma } from "@prisma/client";

function getSandboxSigningSecret(): string {
  const secret = process.env.SANDBOX_PAYMENT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SANDBOX_PAYMENT_SECRET atau NEXTAUTH_SECRET wajib dikonfigurasi di production!");
    }
    return "agri-chain-sandbox-dev-secret-local-only";
  }
  return secret;
}

export function createSandboxPaymentToken(orderId: string, orderNumber: string): string {
  const payload = `${orderId}:${orderNumber}`;
  return crypto
    .createHmac("sha256", getSandboxSigningSecret())
    .update(payload)
    .digest("hex");
}

export function verifySandboxPaymentToken(
  orderId: string,
  orderNumber: string,
  token?: string | null
): boolean {
  if (!token || typeof token !== "string") return false;
  const expected = createSandboxPaymentToken(orderId, orderNumber);
  const expectedBuf = Buffer.from(expected, "utf8");
  const tokenBuf = Buffer.from(token.trim(), "utf8");
  if (expectedBuf.length !== tokenBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, tokenBuf);
}

export async function notifyMenuOutOfStock(
  db: Prisma.TransactionClient | { notification: { create: (args: Prisma.NotificationCreateArgs) => Promise<unknown> } },
  params: {
    menuName: string;
    currentStock: number;
    requestedQty?: number;
    ownerId: string;
    restaurantUsername?: string;
  }
) {
  const linkUrl = params.restaurantUsername
    ? `/menu/${encodeURIComponent(params.restaurantUsername)}`
    : "/restoran/keuangan";

  const statusDetail =
    params.currentStock < 0
      ? `stok minus (${params.currentStock} porsi)`
      : `tersisa ${params.currentStock} porsi`;

  const requestNote =
    typeof params.requestedQty === "number" && params.requestedQty > params.currentStock
      ? ` Pembeli mencoba memesan ${params.requestedQty} porsi.`
      : "";

  await db.notification.create({
    data: {
      userId: params.ownerId,
      type: "STOK_HABIS",
      title: `Menu Habis: ${params.menuName}`,
      message: `Stok menu "${params.menuName}" saat ini habis (${statusDetail}).${requestNote} Segera perbarui stok di etalase restoran.`,
      linkUrl,
    },
  });
}
