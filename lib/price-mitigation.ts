import type { Prisma, PrismaClient, PriceAuditAction, PriceReviewStatus, Role } from "@prisma/client";

export interface ToleranceBandConfig {
  upperPct: number;
  lowerPct: number;
  label: string;
}

/**
 * Batas toleransi deviasi asimetris berdasarkan volatilitas kategori komoditas.
 * - SEMBAKO (beras, jagung, minyak): lebih stabil (+15% / -20%)
 * - SAYURAN & BUMBU (cabai, bawang, tomat): volatilitas harian tinggi (+25% / -25%)
 * - Lainnya: standar (+20% / -20%)
 */
export function getToleranceBandForCategory(category?: string | null): ToleranceBandConfig {
  const cat = (category || "").toUpperCase();
  if (cat === "SEMBAKO") {
    return { upperPct: 15, lowerPct: 20, label: "Sembako (+15% / -20%)" };
  }
  if (cat === "SAYURAN" || cat === "BUMBU") {
    return { upperPct: 25, lowerPct: 25, label: "Sayuran/Bumbu (+25% / -25%)" };
  }
  return { upperPct: 20, lowerPct: 20, label: "Standar (+20% / -20%)" };
}

export interface PriceDeviationInput {
  price: number;
  benchmarkPrice: number | null;
  benchmarkSource?: string | null;
  category?: string | null;
  isClearance?: boolean;
  normalPriceBeforeClearance?: number | null;
  justification?: string | null;
}

export interface PriceDeviationResult {
  allowed: boolean;
  reviewStatus: PriceReviewStatus;
  deviationPercent: number | null;
  band: ToleranceBandConfig;
  requiresJustification: boolean;
  warningMessage: string | null;
  errorMessage: string | null;
}

/**
 * Evaluasi Asymmetric Tolerance Band + Clearance Mode Guardrails.
 * Dapat digunakan baik di Server Actions maupun preview di Client.
 */
export function evaluatePriceDeviation(input: PriceDeviationInput): PriceDeviationResult {
  const band = getToleranceBandForCategory(input.category);
  const {
    price,
    benchmarkPrice,
    benchmarkSource = "BPS/Bapanas",
    isClearance = false,
    normalPriceBeforeClearance = null,
    justification = "",
  } = input;

  // Guardrail Anti Diskon Palsu: saat Mode Diskon Tutup / Cuci Gudang aktif,
  // harga baru harus lebih rendah dari harga normal sebelumnya yang terkunci.
  if (
    isClearance &&
    normalPriceBeforeClearance !== null &&
    normalPriceBeforeClearance > 0 &&
    price >= normalPriceBeforeClearance
  ) {
    return {
      allowed: false,
      reviewStatus: "NORMAL",
      deviationPercent:
        benchmarkPrice && benchmarkPrice > 0
          ? Math.round(((price - benchmarkPrice) / benchmarkPrice) * 1000) / 10
          : null,
      band,
      requiresJustification: false,
      warningMessage: null,
      errorMessage: `Mode Diskon Tutup mensyaratkan harga jual lebih rendah dari harga normal sebelumnya (Rp ${normalPriceBeforeClearance.toLocaleString("id-ID")}) untuk mencegah diskon palsu.`,
    };
  }

  if (!benchmarkPrice || benchmarkPrice <= 0) {
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent: null,
      band,
      requiresJustification: false,
      warningMessage: null,
      errorMessage: null,
    };
  }

  const deviationPercent =
    Math.round(((price - benchmarkPrice) / benchmarkPrice) * 1000) / 10;

  // 1. Mode Diskon Tutup / Cuci Gudang: auto-approve batas bawah (anti food waste)
  if (isClearance) {
    if (deviationPercent > band.upperPct) {
      return {
        allowed: false,
        reviewStatus: "NORMAL",
        deviationPercent,
        band,
        requiresJustification: false,
        warningMessage: null,
        errorMessage: `Mode Diskon Tutup tidak dapat digunakan untuk harga di atas batas acuan ${benchmarkSource} (+${deviationPercent}%).`,
      };
    }
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent,
      band,
      requiresJustification: false,
      warningMessage: `Mode Diskon Tutup aktif (${deviationPercent}% dari acuan ${benchmarkSource}). Lolos otomatis tanpa antrean verifikasi agar stok cepat terjual.`,
      errorMessage: null,
    };
  }

  // 2. Melebihi batas atas toleransi (+upperPct%) -> Soft-block: wajib justifikasi, tetap tayang dengan status PENDING_REVIEW
  if (deviationPercent > band.upperPct) {
    const cleanReason = (justification || "").trim();
    if (cleanReason.length < 10) {
      return {
        allowed: false,
        reviewStatus: "PENDING_REVIEW",
        deviationPercent,
        band,
        requiresJustification: true,
        warningMessage: `Harga melebihi batas toleransi +${band.upperPct}% dari acuan ${benchmarkSource} (deviasi +${deviationPercent}%).`,
        errorMessage: `Harga melebihi batas wajar +${band.upperPct}% dari acuan ${benchmarkSource} (Rp ${benchmarkPrice.toLocaleString("id-ID")}, deviasi +${deviationPercent}%). Wajib isi catatan justifikasi minimal 10 karakter (misal biaya pupuk/ongkir/kualitas) atau unggah bukti nota.`,
      };
    }

    return {
      allowed: true,
      reviewStatus: "PENDING_REVIEW",
      deviationPercent,
      band,
      requiresJustification: true,
      warningMessage: `Harga +${deviationPercent}% di atas acuan ${benchmarkSource}. Produk tetap tayang dengan tanda "Sedang Diverifikasi Admin" agar komoditas tidak tertahan.`,
      errorMessage: null,
    };
  }

  // 3. Jauh di bawah batas bawah tanpa Mode Diskon Tutup -> cegah typo ekstrem (<-50%)
  if (deviationPercent < -50) {
    return {
      allowed: false,
      reviewStatus: "NORMAL",
      deviationPercent,
      band,
      requiresJustification: false,
      warningMessage: null,
      errorMessage: `Harga ${deviationPercent}% di bawah acuan ${benchmarkSource} (Rp ${benchmarkPrice.toLocaleString("id-ID")}). Jika memang ingin obral menjelang tutup, aktifkan "Mode Diskon Tutup / Cuci Gudang".`,
    };
  }

  if (deviationPercent < -band.lowerPct) {
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent,
      band,
      requiresJustification: false,
      warningMessage: `Harga ${deviationPercent}% di bawah acuan ${benchmarkSource}. Jika sedang obral stok sisa, Anda bisa mengaktifkan Mode Diskon Tutup agar tampil badge Cuci Gudang.`,
      errorMessage: null,
    };
  }

  return {
    allowed: true,
    reviewStatus: "NORMAL",
    deviationPercent,
    band,
    requiresJustification: false,
    warningMessage: null,
    errorMessage: null,
  };
}

/**
 * Menghitung Harga Beli Asal (Immutable Origin Price) secara rata-rata tertimbang
 * saat Hub melakukan restock tambahan dari petani pada produk etalase yang sudah ada.
 */
export function computeWeightedOriginPrice(
  existingStock: number,
  existingOriginPrice: number,
  addedQty: number,
  newFarmerPrice: number
): number {
  const safeExistingStock = Math.max(0, existingStock);
  const safeAddedQty = Math.max(0, addedQty);
  const totalQty = safeExistingStock + safeAddedQty;
  if (totalQty <= 0) return newFarmerPrice;
  return Math.round(
    (safeExistingStock * existingOriginPrice + safeAddedQty * newFarmerPrice) / totalQty
  );
}

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface MatchedBenchmark {
  id: string;
  commodityName: string;
  category: string;
  priceFarmer: number;
  priceConsumer: number;
  source: string;
  region: string | null;
}

/**
 * Mencocokkan nama komoditas dengan tabel BenchmarkPrice (BPS/Bapanas/Kemendag)
 * dengan prioritas exact match lalu substring match, dipadukan rata-rata pasar non-clearance jika tersedia.
 */
export async function findServerBenchmarkForProduct(
  db: DbClient,
  productName: string
): Promise<MatchedBenchmark | null> {
  const normalized = productName.trim().toLowerCase();
  if (!normalized) return null;

  const allBenchmarks = await db.benchmarkPrice.findMany({
    select: {
      id: true,
      commodityName: true,
      category: true,
      priceFarmer: true,
      priceConsumer: true,
      source: true,
      region: true,
    },
    take: 250,
  });

  const matches = allBenchmarks.filter((b) => {
    const bName = b.commodityName.toLowerCase();
    return bName === normalized || normalized.includes(bName) || bName.includes(normalized);
  });

  if (matches.length === 0) return null;

  // Prioritaskan exact match lalu Nasional
  return (
    matches.find((b) => b.commodityName.toLowerCase() === normalized) ||
    matches.find((b) => (b.region || "").toLowerCase() === "nasional") ||
    matches[0]
  );
}

export interface RecordPriceAuditInput {
  entityType: "PRODUCT_FARMER" | "PRODUCT_HUB" | "RESTAURANT_MENU";
  entityName: string;
  action: PriceAuditAction;
  oldPrice?: number | null;
  newPrice: number;
  originPrice?: number | null;
  benchmarkPrice?: number | null;
  benchmarkSource?: string | null;
  deviationPercent?: number | null;
  isClearance?: boolean;
  reviewStatus?: PriceReviewStatus;
  reason?: string | null;
  proofUrl?: string | null;
  actorId: string;
  actorRole: Role;
  productId?: string | null;
  menuId?: string | null;
}

/**
 * Mencatat jejak audit perubahan harga secara permanen (append-only).
 * Tidak ada endpoint/action update maupun delete untuk tabel ini.
 */
export async function recordPriceAuditLog(
  db: DbClient,
  input: RecordPriceAuditInput
) {
  return db.priceAuditLog.create({
    data: {
      entityType: input.entityType,
      entityName: input.entityName.slice(0, 120),
      action: input.action,
      oldPrice: input.oldPrice ?? null,
      newPrice: Math.floor(input.newPrice),
      originPrice: input.originPrice ?? null,
      benchmarkPrice: input.benchmarkPrice ?? null,
      benchmarkSource: input.benchmarkSource ?? null,
      deviationPercent: input.deviationPercent ?? null,
      isClearance: Boolean(input.isClearance),
      reviewStatus: input.reviewStatus ?? "NORMAL",
      reason: input.reason ? input.reason.trim().slice(0, 500) : null,
      proofUrl: input.proofUrl ?? null,
      actorId: input.actorId,
      actorRole: input.actorRole,
      productId: input.productId ?? null,
      menuId: input.menuId ?? null,
    },
  });
}
