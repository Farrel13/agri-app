import type {
  BenchmarkItem,
  ExpenseItem,
  IncomeEventItem,
  Product,
  TimeFilter,
} from "./_types";

export const EXPENSE_QUICK_TEMPLATES = [
  { label: "Beli Pupuk Urea/NPK", cat: "BIBIT_PUPUK" },
  { label: "Beli Benih/Bibit", cat: "BIBIT_PUPUK" },
  { label: "Upah Harian Cangkul/Buruh", cat: "OPERASIONAL" },
  { label: "Beli Pestisida/Obat Hama", cat: "OPERASIONAL" },
  { label: "BBM Pompa Irigasi", cat: "LOGISTIK" },
] as const;

export function findMatchingBenchmark(
  name: string,
  benchmarkPrices: BenchmarkItem[]
): BenchmarkItem | null {
  if (!name.trim()) return null;
  const q = name.toLowerCase().trim();
  return (
    benchmarkPrices.find((b) => b.commodityName.toLowerCase() === q) ||
    benchmarkPrices.find((b) => q.includes(b.commodityName.toLowerCase())) ||
    benchmarkPrices.find((b) => b.commodityName.toLowerCase().includes(q)) ||
    null
  );
}

export function calculateCropCosts(params: {
  seedCost: string;
  fertilizerCost: string;
  pesticideCost: string;
  laborCost: string;
  otherCost: string;
  stock: string;
  priceFarmer: string;
}) {
  const sCost = Math.max(0, Number(params.seedCost) || 0);
  const fCost = Math.max(0, Number(params.fertilizerCost) || 0);
  const pCost = Math.max(0, Number(params.pesticideCost) || 0);
  const lCost = Math.max(0, Number(params.laborCost) || 0);
  const oCost = Math.max(0, Number(params.otherCost) || 0);

  const totalCropCost = sCost + fCost + pCost + lCost + oCost;
  const stockQty = Math.max(0, Number(params.stock) || 0);
  const costPerUnit = stockQty > 0 ? Math.round(totalCropCost / stockQty) : 0;

  const sellPrice = Math.max(0, Number(params.priceFarmer) || 0);
  const totalOmzet = stockQty * sellPrice;
  const netProfit = totalOmzet - totalCropCost;
  const profitMargin = totalOmzet > 0 ? Math.round((netProfit / totalOmzet) * 100) : 0;

  return {
    sCost,
    fCost,
    pCost,
    lCost,
    oCost,
    totalCropCost,
    costPerUnit,
    totalOmzet,
    netProfit,
    profitMargin,
  };
}

export function evaluateFarmerPrice(
  matchedBenchmark: BenchmarkItem | null,
  priceFarmer: string
) {
  if (!matchedBenchmark || !priceFarmer) return null;
  const userPrice = Number(priceFarmer);
  const refPrice = matchedBenchmark.priceFarmer;
  const consumerRef = matchedBenchmark.priceConsumer;

  if (userPrice < refPrice * 0.85) {
    return {
      status: "LOW" as const,
      badge: "Di Bawah Acuan Pemerintah",
      color: "bg-amber-50 text-amber-800 border-amber-300",
      message: `Harga jual Anda (Rp ${userPrice.toLocaleString("id-ID")}) jauh di bawah acuan petani ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")}). Pastikan modal tertutup!`,
    };
  }
  if (userPrice > consumerRef) {
    return {
      status: "HIGH" as const,
      badge: "Melebihi Batas Restoran/Konsumen",
      color: "bg-rose-50 text-rose-800 border-rose-300",
      message: `Harga Anda (Rp ${userPrice.toLocaleString("id-ID")}) melebihi acuan konsumen/HET (Rp ${consumerRef.toLocaleString("id-ID")}). Toko Hub atau restoran mungkin akan menolak.`,
    };
  }
  return {
    status: "FAIR" as const,
    badge: "Harga Wajar & Sesuai Acuan",
    color: "bg-[#EBF1EC] text-[#143628] border-[#C5D7CA]",
    message: `Harga Anda kompetitif dan sesuai rentang acuan resmi ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")} - Rp ${consumerRef.toLocaleString("id-ID")}).`,
  };
}

export function filterFinanceByPeriod(
  incomeEvents: IncomeEventItem[],
  expenses: ExpenseItem[],
  timeFilter: TimeFilter,
  products: Product[] = []
) {
  const now = new Date();
  const isSameDay = (d: Date) =>
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const isSameMonth = (d: Date) =>
    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

  const datePasses = (dateInput: Date | string) => {
    const d = new Date(dateInput);
    if (timeFilter === "HARI_INI") return isSameDay(d);
    if (timeFilter === "BULAN_INI") return isSameMonth(d);
    return true;
  };

  const filteredIncomes = incomeEvents.filter((it) => datePasses(it.date));
  const filteredManualExpenses = expenses.filter((ex) => datePasses(ex.date));

  // Anti Double-Counting:
  // Jika pengeluaran manual ditautkan ke produk yang sudah memakai Kalkulator HPP (costFarmer > 0),
  // maka biaya tsb sudah tercakup di HPP terjual (totalAutoCost) dan tidak dipotong dua kali.
  const productIdsWithHpp = new Set(
    products.filter((p) => (p.costFarmer || 0) > 0).map((p) => p.id)
  );

  let effectiveManualExpense = 0;
  let overlappedHppExpense = 0;

  for (const ex of filteredManualExpenses) {
    if (ex.productId && productIdsWithHpp.has(ex.productId)) {
      overlappedHppExpense += ex.amount;
    } else {
      effectiveManualExpense += ex.amount;
    }
  }

  const totalRev = filteredIncomes.reduce((sum, it) => sum + it.revenue, 0);
  const totalAuto = filteredIncomes.reduce((sum, it) => sum + it.costAuto, 0);
  const grossProfit = totalRev - totalAuto;
  const grossMarginPercent =
    totalRev > 0 ? Math.round((grossProfit / totalRev) * 1000) / 10 : 0;

  const totalExp = totalAuto + effectiveManualExpense;
  const netProf = totalRev - totalExp;
  const marginPct = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;

  // Aset Stok Panen Tersisa & Progress Titik Impas (BEP)
  // Catatan: produk isVerified=true sudah dibeli putus oleh Toko Hub (terhitung di omzet),
  // sehingga stok tersisa milik Petani adalah produk listing petani yang belum dibeli Hub (!p.isVerified).
  const remainingStockValue = products.reduce(
    (sum, p) => sum + (!p.isVerified ? Math.max(0, p.stock) * p.priceFarmer : 0),
    0
  );
  const verifiedUnsoldValue = products.reduce(
    (sum, p) => sum + (p.isVerified && p.stock > 0 ? p.stock * (p.originPriceFarmer ?? p.priceFarmer) : 0),
    0
  );
  const totalHarvestCostCapital = products.reduce(
    (sum, p) =>
      sum +
      ((!p.isVerified ? Math.max(0, p.stock) : 0) + (p.soldQuantity || 0)) *
        (p.costFarmer || 0),
    0
  );
  const totalInvestedCapital = totalHarvestCostCapital + effectiveManualExpense;
  const bepProgressPercent =
    totalInvestedCapital > 0
      ? Math.min(100, Math.round((totalRev / totalInvestedCapital) * 100))
      : totalRev > 0
      ? 100
      : 0;
  const remainingToBep = Math.max(0, totalInvestedCapital - totalRev);

  return {
    incomes: filteredIncomes,
    manualExpenses: filteredManualExpenses,
    productIdsWithHpp,
    totalRevenue: totalRev,
    totalAutoCost: totalAuto,
    grossProfit,
    grossMarginPercent,
    totalManualExpense: effectiveManualExpense,
    overlappedHppExpense,
    totalExpense: totalExp,
    netProfit: netProf,
    profitMarginPercent: marginPct,
    remainingStockValue,
    verifiedUnsoldValue,
    totalInvestedCapital,
    bepProgressPercent,
    remainingToBep,
  };
}

export function getExpenseCategoryLabel(category: string): string {
  if (category === "BIBIT_PUPUK") return "Bibit & Pupuk";
  if (category === "OPERASIONAL") return "Operasional/Upah";
  if (category === "LOGISTIK") return "Logistik";
  return "Lainnya";
}
