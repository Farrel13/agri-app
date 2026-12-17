export interface ProfitGuardInput {
  /** Modal / HPP per satuan (kg, porsi, pcs, dll.) */
  unitCost: number;
  /** Harga jual per satuan yang diinput user */
  sellingPrice: number;
  /** Estimasi biaya operasional per satuan dalam persen dari HPP (default 10%) */
  estimatedOpsPct?: number;
  /** Margin laba bersih minimum yang dianggap sehat (default 10%) */
  minHealthyNetMarginPct?: number;
  /** Target margin laba bersih untuk harga rekomendasi (default 25%) */
  targetNetMarginPct?: number;
  /** Pembulatan harga rekomendasi ke atas (default Rp 500) */
  roundStep?: number;
  /** Satuan produk (kg, porsi, pcs) */
  unitLabel?: string;
}

export interface ProfitGuardResult {
  needsAdjustment: boolean;
  unitCost: number;
  sellingPrice: number;
  estimatedOpsPerUnit: number;
  grossProfitPerUnit: number;
  netProfitPerUnit: number;
  netMarginPct: number;
  recommendedPrice: number;
  recommendedGrossProfit: number;
  recommendedNetProfit: number;
  recommendedNetMarginPct: number;
  unitLabel: string;
  reason: string;
}

/**
 * Mengevaluasi apakah harga jual per satuan sudah menghasilkan Laba Bersih yang sehat
 * (Laba Kotor > Laba Bersih > 0 setelah cadangan operasional), dan otomatis menghitung
 * harga rekomendasi yang menguntungkan jika harga saat ini rugi atau marginnya terlalu tipis.
 */
export function evaluateListingProfitability(input: ProfitGuardInput): ProfitGuardResult {
  const unitCost = Math.max(0, Math.round(Number(input.unitCost) || 0));
  const sellingPrice = Math.max(0, Math.round(Number(input.sellingPrice) || 0));
  const estimatedOpsPct = input.estimatedOpsPct ?? 10;
  const minHealthyNetMarginPct = input.minHealthyNetMarginPct ?? 10;
  const targetNetMarginPct = input.targetNetMarginPct ?? 25;
  const roundStep = input.roundStep ?? 500;
  const unitLabel = input.unitLabel || "unit";

  const estimatedOpsPerUnit = Math.round(unitCost * (estimatedOpsPct / 100));
  const fullCostPerUnit = unitCost + estimatedOpsPerUnit;

  const grossProfitPerUnit = sellingPrice - unitCost;
  const netProfitPerUnit = sellingPrice - fullCostPerUnit;
  const netMarginPct =
    sellingPrice > 0 ? Math.round((netProfitPerUnit / sellingPrice) * 1000) / 10 : -100;

  // Hitung harga rekomendasi agar memperoleh target margin laba bersih yang sehat
  const rawRecommended =
    fullCostPerUnit > 0
      ? fullCostPerUnit / Math.max(0.2, 1 - targetNetMarginPct / 100)
      : sellingPrice;
  const recommendedPrice =
    rawRecommended > 0
      ? Math.max(
          fullCostPerUnit + roundStep,
          Math.ceil(rawRecommended / roundStep) * roundStep
        )
      : sellingPrice;

  const recommendedGrossProfit = recommendedPrice - unitCost;
  const recommendedNetProfit = recommendedPrice - fullCostPerUnit;
  const recommendedNetMarginPct =
    recommendedPrice > 0
      ? Math.round((recommendedNetProfit / recommendedPrice) * 1000) / 10
      : 0;

  // Hanya aktifkan peringatan jika modal/HPP diketahui (> 0) dan harga belum sehat
  const needsAdjustment =
    unitCost > 0 && (netProfitPerUnit <= 0 || netMarginPct < minHealthyNetMarginPct);

  let reason = "";
  if (sellingPrice <= unitCost) {
    reason = `Harga jual Rp ${sellingPrice.toLocaleString("id-ID")}/${unitLabel} masih di bawah atau sama dengan HPP (Rp ${unitCost.toLocaleString("id-ID")}). Penjualan ini akan merugi.`;
  } else if (netProfitPerUnit <= 0) {
    reason = `Laba kotor (Rp ${grossProfitPerUnit.toLocaleString("id-ID")}/${unitLabel}) belum cukup menutup estimasi biaya operasional (~Rp ${estimatedOpsPerUnit.toLocaleString("id-ID")}), sehingga laba bersih berpotensi minus.`;
  } else {
    reason = `Margin laba bersih saat ini terlalu tipis (${netMarginPct}%). Menaikkan harga ke rekomendasi akan mengamankan laba bersih +${recommendedNetMarginPct}%.`;
  }

  return {
    needsAdjustment,
    unitCost,
    sellingPrice,
    estimatedOpsPerUnit,
    grossProfitPerUnit,
    netProfitPerUnit,
    netMarginPct,
    recommendedPrice,
    recommendedGrossProfit,
    recommendedNetProfit,
    recommendedNetMarginPct,
    unitLabel,
    reason,
  };
}
