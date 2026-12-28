import type { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export type MarketSupplyStatus =
  | "NORMAL"
  | "DEMAND_MENINGKAT"
  | "SUPPLY_TERBATAS"
  | "KELANGKAAN_WAJAR";

export interface SupplyDemandInput {
  totalSupply: number;
  recentDemand: number;
  basePrice?: number | null;
  category?: string | null;
}

export interface SupplyDemandSignal {
  totalSupply: number;
  recentDemand: number;
  demandSupplyRatio: number;
  status: MarketSupplyStatus;
  label: string;
  /** Persentase kenaikan harga wajar (0% s.d. maks 30% agar tetap adil & anti-tengkulak) */
  fairSurgePct: number;
  /** Harga acuan dasar sebelum penyesuaian supply-demand */
  basePrice: number | null;
  /** Harga acuan wajar setelah disesuaikan kondisi supply-demand */
  adjustedFairPrice: number | null;
  /** Rentang harga wajar yang direkomendasikan untuk negosiasi penjual & pembeli */
  fairPriceMin: number | null;
  fairPriceMax: number | null;
  explanation: string;
}

/**
 * Batas atas kenaikan harga wajar saat demand sangat tinggi dan supply kritis.
 * Dibatasi maksimal +30% agar harga naik secara sehat/wajar dan tidak dimanfaatkan tengkulak.
 */
export const MAX_FAIR_SURGE_PCT = 30;

/**
 * Menghitung penyesuaian harga wajar berdasarkan kondisi Demand vs Supply.
 * - Jika demand banyak dan supply sedikit, harga acuan naik secara proporsional & terkendali (maks +30%).
 * - Jika supply mencukupi/melimpah, tidak ada kenaikan (0%).
 */
export function calculateSupplyDemandAdjustment(
  input: SupplyDemandInput
): SupplyDemandSignal {
  const totalSupply = Math.max(0, Math.floor(Number(input.totalSupply) || 0));
  const recentDemand = Math.max(0, Math.floor(Number(input.recentDemand) || 0));
  const basePrice =
    input.basePrice && Number(input.basePrice) > 0
      ? Math.round(Number(input.basePrice))
      : null;

  const rawRatio =
    totalSupply > 0
      ? recentDemand / totalSupply
      : recentDemand > 0
      ? 5
      : 0;
  const demandSupplyRatio = Math.round(rawRatio * 100) / 100;

  let status: MarketSupplyStatus = "NORMAL";
  let label = "Pasar Stabil";
  let fairSurgePct = 0;
  let explanation =
    "Pasokan mencukupi permintaan saat ini. Harga mengikuti acuan normal dan kesepakatan negosiasi langsung.";

  if (recentDemand > 0) {
    const isCriticalLowSupply = totalSupply <= 20 && recentDemand >= 25;

    if (demandSupplyRatio >= 4.0 || isCriticalLowSupply) {
      status = "KELANGKAAN_WAJAR";
      label = "Demand Tinggi • Supply Kritis";
      fairSurgePct = MAX_FAIR_SURGE_PCT; // Maks +30%
      explanation = `Permintaan tinggi (${recentDemand} unit) sementara pasokan menipis (${totalSupply} unit). Harga dapat naik wajar hingga +${fairSurgePct}% (dibatasi agar tetap adil dan bebas tengkulak).`;
    } else if (demandSupplyRatio >= 2.5) {
      status = "SUPPLY_TERBATAS";
      label = "Demand Tinggi • Supply Terbatas";
      fairSurgePct = 20;
      explanation = `Permintaan (${recentDemand} unit) jauh melebihi pasokan tersedia (${totalSupply} unit). Penyesuaian kenaikan harga wajar +${fairSurgePct}% berlaku.`;
    } else if (demandSupplyRatio >= 1.5) {
      status = "SUPPLY_TERBATAS";
      label = "Permintaan Meningkat • Stok Menipis";
      fairSurgePct = 12;
      explanation = `Permintaan meningkat (${recentDemand} unit) dibanding pasokan (${totalSupply} unit). Kenaikan harga wajar +${fairSurgePct}% direkomendasikan.`;
    } else if (demandSupplyRatio >= 0.8) {
      status = "DEMAND_MENINGKAT";
      label = "Permintaan Aktif";
      fairSurgePct = 6;
      explanation = `Permintaan pasar cukup aktif (${recentDemand} unit vs pasokan ${totalSupply} unit). Penyesuaian wajar +${fairSurgePct}% diperbolehkan.`;
    }
  }

  const adjustedFairPrice =
    basePrice !== null ? Math.round(basePrice * (1 + fairSurgePct / 100)) : null;

  const fairPriceMin =
    basePrice !== null ? Math.round(basePrice * 0.9) : null;

  const fairPriceMax =
    adjustedFairPrice !== null
      ? Math.round(adjustedFairPrice * 1.15)
      : null;

  return {
    totalSupply,
    recentDemand,
    demandSupplyRatio,
    status,
    label,
    fairSurgePct,
    basePrice,
    adjustedFairPrice,
    fairPriceMin,
    fairPriceMax,
    explanation,
  };
}

/**
 * Mengambil sinyal Supply & Demand real-time dari database untuk suatu komoditas:
 * - Supply: total stok aktif komoditas sejenis yang masih tersedia di platform.
 * - Demand: total kuantitas pesanan 7 hari terakhir + permintaan negosiasi aktif (OPEN/COUNTERED).
 */
export async function getCommodityMarketSignal(
  db: DbClient,
  commodityName: string,
  basePrice?: number | null,
  category?: string | null
): Promise<SupplyDemandSignal> {
  const cleanName = commodityName.trim();
  if (!cleanName) {
    return calculateSupplyDemandAdjustment({
      totalSupply: 0,
      recentDemand: 0,
      basePrice,
      category,
    });
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Ambil kata kunci utama komoditas (misal "Cabai Rawit Merah" -> cari exact / contains)
  const [matchingProducts, recentOrderItems] = await Promise.all([
    db.product.findMany({
      where: {
        name: { contains: cleanName, mode: "insensitive" },
        stock: { gt: 0 },
      },
      select: { id: true, stock: true },
      take: 200,
    }),
    db.orderItem.findMany({
      where: {
        createdAt: { gte: sevenDaysAgo },
        product: {
          name: { contains: cleanName, mode: "insensitive" },
        },
        order: {
          status: { not: "DIBATALKAN" },
        },
      },
      select: { quantity: true },
      take: 500,
    }),
  ]);

  // Hitung juga demand dari negosiasi aktif jika tabel Negotiation sudah tersedia
  let activeNegotiationDemand = 0;
  try {
    const negotiationDelegate = (db as unknown as {
      negotiation?: {
        aggregate: (args: unknown) => Promise<{ _sum: { quantity: number | null } }>;
      };
    }).negotiation;
    if (negotiationDelegate) {
      const agg = await negotiationDelegate.aggregate({
        where: {
          status: { in: ["OPEN", "COUNTERED"] },
          product: {
            name: { contains: cleanName, mode: "insensitive" },
          },
        },
        _sum: { quantity: true },
      });
      activeNegotiationDemand = agg?._sum?.quantity ?? 0;
    }
  } catch {
    // Abaikan jika skema negosiasi belum dimigrasi
  }

  const totalSupply = matchingProducts.reduce((sum, p) => sum + Math.max(0, p.stock), 0);
  const orderDemand = recentOrderItems.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const recentDemand = orderDemand + activeNegotiationDemand;

  return calculateSupplyDemandAdjustment({
    totalSupply,
    recentDemand,
    basePrice,
    category,
  });
}
