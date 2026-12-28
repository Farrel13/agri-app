import type { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

const ACTIVE_ORDER_STATUSES = [
  "MENUNGGU_PEMBAYARAN",
  "DIPROSES_HUB",
  "DIKIRIM",
] as const;

export interface ActiveTransactionCheckResult {
  hasActiveTransactions: boolean;
  activeOrderCount: number;
  activeMenuOrderCount: number;
  activeNegotiationCount: number;
  summaryMessage: string | null;
}

/**
 * Memeriksa apakah pengguna sedang terlibat dalam transaksi atau negosiasi aktif.
 * Digunakan untuk menegakkan batasan role ADMIN agar tidak dapat mengintervensi,
 * memblokir, mengubah role, atau menghapus akun yang sedang bertransaksi antar role.
 */
export async function checkUserActiveTransactions(
  db: DbClient,
  userId: string
): Promise<ActiveTransactionCheckResult> {
  const [activeOrderCount, activeMenuOrderCount] = await Promise.all([
    db.order.count({
      where: {
        status: { in: [...ACTIVE_ORDER_STATUSES] },
        OR: [{ buyerId: userId }, { hubId: userId }],
      },
    }),
    db.menuOrder.count({
      where: {
        status: { in: [...ACTIVE_ORDER_STATUSES] },
        OR: [{ buyerId: userId }, { restaurantId: userId }],
      },
    }),
  ]);

  let activeNegotiationCount = 0;
  try {
    const negotiationDelegate = (db as unknown as {
      negotiation?: {
        count: (args: unknown) => Promise<number>;
      };
    }).negotiation;
    if (negotiationDelegate) {
      activeNegotiationCount = await negotiationDelegate.count({
        where: {
          status: { in: ["OPEN", "COUNTERED"] },
          OR: [{ sellerId: userId }, { buyerId: userId }],
        },
      });
    }
  } catch {
    activeNegotiationCount = 0;
  }

  const totalActive = activeOrderCount + activeMenuOrderCount + activeNegotiationCount;
  if (totalActive === 0) {
    return {
      hasActiveTransactions: false,
      activeOrderCount: 0,
      activeMenuOrderCount: 0,
      activeNegotiationCount: 0,
      summaryMessage: null,
    };
  }

  const parts: string[] = [];
  if (activeOrderCount > 0) parts.push(`${activeOrderCount} pesanan bahan baku aktif`);
  if (activeMenuOrderCount > 0) parts.push(`${activeMenuOrderCount} pesanan menu aktif`);
  if (activeNegotiationCount > 0) parts.push(`${activeNegotiationCount} negosiasi jual-beli berlangsung`);

  return {
    hasActiveTransactions: true,
    activeOrderCount,
    activeMenuOrderCount,
    activeNegotiationCount,
    summaryMessage: `Dibatasi oleh kebijakan non-intervensi Admin: pengguna sedang memiliki ${parts.join(", ")}. Admin tidak diperkenankan mengintervensi akun yang sedang bertransaksi sampai proses selesai.`,
  };
}
