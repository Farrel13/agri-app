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
  /** Kenaikan harga wajar (%) akibat demand tinggi & supply terbatas (maks +30%) */
  marketSurgePct?: number;
  marketConditionLabel?: string | null;
}

export interface PriceDeviationResult {
  allowed: boolean;
  reviewStatus: PriceReviewStatus;
  deviationPercent: number | null;
  band: ToleranceBandConfig;
  effectiveBenchmarkPrice: number | null;
  appliedSurgePct: number;
  requiresJustification: boolean;
  warningMessage: string | null;
  errorMessage: string | null;
}

/**
 * Evaluasi Asymmetric Tolerance Band + Supply-Demand Fair Surge + Clearance Mode Guardrails.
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
    marketSurgePct = 0,
    marketConditionLabel = null,
  } = input;

  const appliedSurgePct = Math.min(Math.max(0, Number(marketSurgePct) || 0), 30);
  const effectiveBenchmarkPrice =
    benchmarkPrice && benchmarkPrice > 0
      ? Math.round(benchmarkPrice * (1 + appliedSurgePct / 100))
      : null;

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
        effectiveBenchmarkPrice && effectiveBenchmarkPrice > 0
          ? Math.round(((price - effectiveBenchmarkPrice) / effectiveBenchmarkPrice) * 1000) / 10
          : null,
      band,
      effectiveBenchmarkPrice,
      appliedSurgePct,
      requiresJustification: false,
      warningMessage: null,
      errorMessage: `Mode Diskon Tutup mensyaratkan harga jual lebih rendah dari harga normal sebelumnya (Rp ${normalPriceBeforeClearance.toLocaleString("id-ID")}) untuk mencegah diskon palsu.`,
    };
  }

  if (!effectiveBenchmarkPrice || effectiveBenchmarkPrice <= 0) {
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent: null,
      band,
      effectiveBenchmarkPrice: null,
      appliedSurgePct,
      requiresJustification: false,
      warningMessage: null,
      errorMessage: null,
    };
  }

  const deviationPercent =
    Math.round(((price - effectiveBenchmarkPrice) / effectiveBenchmarkPrice) * 1000) / 10;

  // 1. Mode Diskon Tutup / Cuci Gudang: auto-approve batas bawah (anti food waste)
  if (isClearance) {
    if (deviationPercent > band.upperPct) {
      return {
        allowed: false,
        reviewStatus: "NORMAL",
        deviationPercent,
        band,
        effectiveBenchmarkPrice,
        appliedSurgePct,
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
      effectiveBenchmarkPrice,
      appliedSurgePct,
      requiresJustification: false,
      warningMessage: `Mode Diskon Tutup aktif (${deviationPercent}% dari acuan ${benchmarkSource}). Lolos otomatis tanpa antrean verifikasi agar stok cepat terjual.`,
      errorMessage: null,
    };
  }

  const surgeNote =
    appliedSurgePct > 0
      ? ` (sudah disesuaikan kenaikan wajar +${appliedSurgePct}% karena ${marketConditionLabel || "demand tinggi & supply terbatas"})`
      : "";

  // 2. Melebihi batas atas toleransi (+upperPct% di atas acuan dinamis) -> Alert saja (non-blocking), transaksi tetap dapat dilakukan
  if (deviationPercent > band.upperPct) {
    return {
      allowed: true,
      reviewStatus: "PENDING_REVIEW",
      deviationPercent,
      band,
      effectiveBenchmarkPrice,
      appliedSurgePct,
      requiresJustification: false,
      warningMessage: `Peringatan Harga Tidak Wajar: harga +${deviationPercent}% melebihi batas wajar +${band.upperPct}% dari acuan dinamis ${benchmarkSource} (Rp ${effectiveBenchmarkPrice.toLocaleString("id-ID")}${surgeNote}). Transaksi tetap dapat dilakukan dan tercatat di Jejak Audit untuk transparansi pembeli.`,
      errorMessage: null,
    };
  }

  // 3. Jauh di bawah batas bawah tanpa Mode Diskon Tutup -> Alert saja (non-blocking), transaksi tetap dapat dilakukan
  if (deviationPercent < -50) {
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent,
      band,
      effectiveBenchmarkPrice,
      appliedSurgePct,
      requiresJustification: false,
      warningMessage: `Peringatan Harga Tidak Wajar: harga ${deviationPercent}% jauh di bawah acuan ${benchmarkSource} (Rp ${effectiveBenchmarkPrice.toLocaleString("id-ID")}). Transaksi tetap dapat dilakukan; pastikan bukan salah ketik atau aktifkan "Mode Diskon Tutup" jika obral.`,
      errorMessage: null,
    };
  }

  if (deviationPercent < -band.lowerPct) {
    return {
      allowed: true,
      reviewStatus: "NORMAL",
      deviationPercent,
      band,
      effectiveBenchmarkPrice,
      appliedSurgePct,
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
    effectiveBenchmarkPrice,
    appliedSurgePct,
    requiresJustification: false,
    warningMessage:
      appliedSurgePct > 0
        ? `Harga berada dalam rentang kenaikan wajar (+${appliedSurgePct}% karena ${marketConditionLabel || "demand tinggi & supply terbatas"}).`
        : null,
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
 * Ambang batas kenaikan harga jual terhadap HPP pokok (25%).
 * Jika melebihi >25% (di luar Mode Diskon Tutup), wajib melampirkan bukti kuat (catatan + foto/nota)
 * dan sistem otomatis mengirim notifikasi alert ke Dashboard Admin untuk potensi pemblokiran akun & toko.
 */
export const HPP_STRONG_PROOF_THRESHOLD_PCT = 25;

export interface HppMarkupGuardInput {
  sellingPrice: number;
  hppPokok: number | null | undefined;
  isClearance?: boolean;
  justification?: string | null;
  proofUrl?: string | null;
  roleLabel?: string;
  /** Penyesuaian kenaikan wajar (%) saat demand tinggi & supply sedikit (maks +30%) */
  marketSurgePct?: number;
}

export interface HppMarkupGuardResult {
  allowed: boolean;
  exceeds25Pct: boolean;
  effectiveThresholdPct: number;
  hppMarkupPct: number | null;
  triggersAdminAlert: boolean;
  requiresStrongProof: boolean;
  errorMessage: string | null;
}

/**
 * Evaluasi batas jual wajar dari HPP pokok untuk setiap role (Petani, Hub, Restoran).
 * Otomatis mengakomodasi kenaikan wajar saat demand tinggi & supply sedikit (marketSurgePct),
 * sekaligus tetap menjaga transparansi agar tidak terjadi permainan harga tengkulak.
 */
export function evaluateHppMarkupGuard(input: HppMarkupGuardInput): HppMarkupGuardResult {
  const {
    sellingPrice,
    hppPokok,
    isClearance = false,
    roleLabel = "Penjual",
    marketSurgePct = 0,
  } = input;

  const appliedSurgePct = Math.min(Math.max(0, Number(marketSurgePct) || 0), 30);
  const effectiveThresholdPct = HPP_STRONG_PROOF_THRESHOLD_PCT + appliedSurgePct;

  if (!hppPokok || hppPokok <= 0 || sellingPrice <= 0) {
    return {
      allowed: true,
      exceeds25Pct: false,
      effectiveThresholdPct,
      hppMarkupPct: null,
      triggersAdminAlert: false,
      requiresStrongProof: false,
      errorMessage: null,
    };
  }

  const hppMarkupPct =
    Math.round(((sellingPrice - hppPokok) / hppPokok) * 1000) / 10;

  if (isClearance || hppMarkupPct <= effectiveThresholdPct) {
    return {
      allowed: true,
      exceeds25Pct: false,
      effectiveThresholdPct,
      hppMarkupPct,
      triggersAdminAlert: false,
      requiresStrongProof: false,
      errorMessage: null,
    };
  }

  // Melebihi batas wajar dinamis -> Hanya tampilkan alert peringatan harga tidak wajar (non-blocking), transaksi tetap bisa dilakukan
  const surgeInfo =
    appliedSurgePct > 0
      ? ` (batas dasar +25% + kenaikan wajar supply-demand +${appliedSurgePct}% = +${effectiveThresholdPct}%)`
      : "";

  return {
    allowed: true,
    exceeds25Pct: true,
    effectiveThresholdPct,
    hppMarkupPct,
    triggersAdminAlert: true,
    requiresStrongProof: false,
    errorMessage: `Peringatan Harga Tidak Wajar: harga jual ${roleLabel} melebihi batas wajar +${effectiveThresholdPct}% dari HPP pokok${surgeInfo} (HPP Rp ${hppPokok.toLocaleString("id-ID")}, margin +${hppMarkupPct}%). Transaksi tetap dapat dilakukan; disarankan melampirkan catatan alasan untuk transparansi pembeli.`,
  };
}

export interface NotifyAdminPriceAlertInput {
  actorName: string;
  actorUsername: string;
  actorRole: Role;
  entityName: string;
  hppPokok: number | null;
  sellingPrice: number;
  deviationPercent: number;
  reason?: string | null;
}

/**
 * Mengirim notifikasi alert real-time ke seluruh akun ADMIN saat terdeteksi
 * harga jual melebihi batas +25% dari HPP pokok / acuan pasar agar Admin bisa langsung menindak.
 */
export async function notifyAdminsPriceAlert(
  db: DbClient,
  input: NotifyAdminPriceAlertInput
) {
  const admins = await db.user.findMany({
    where: { role: "ADMIN" },
    select: { id: true },
  });

  if (admins.length === 0) return;

  const hppText =
    input.hppPokok && input.hppPokok > 0
      ? `HPP Rp ${input.hppPokok.toLocaleString("id-ID")} → `
      : "";

  await db.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      title: `🚨 Alert Harga >25%: ${input.entityName} (${input.actorRole})`,
      message: `${input.actorName} (@${input.actorUsername}) menetapkan harga ${hppText}Rp ${input.sellingPrice.toLocaleString("id-ID")} (+${input.deviationPercent}% di atas batas 25%). Cek bukti nota di Audit Harga; klik Blokir Akun & Toko jika terindikasi manipulasi.${input.reason ? ` Alasan: "${input.reason.slice(0, 120)}"` : ""}`,
      type: "SISTEM",
      linkUrl: "/admin?tab=PRICE_AUDIT",
    })),
  });
}

/**
 * Memastikan akun pengguna tidak sedang diblokir oleh Admin (misal akibat manipulasi harga).
 * Mencegah aksi lanjutan meskipun pengguna masih memiliki sesi JWT aktif.
 */
export async function checkUserBlockedStatus(
  db: DbClient,
  userId: string
): Promise<{ blocked: boolean; message: string | null }> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { isBlocked: true, blockedReason: true },
  });
  if (user?.isBlocked) {
    return {
      blocked: true,
      message: `Akun Anda sedang diblokir oleh Admin${user.blockedReason ? ` (${user.blockedReason})` : " karena indikasi manipulasi harga"}. Anda tidak dapat mengubah atau menambah data harga.`,
    };
  }
  return { blocked: false, message: null };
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
