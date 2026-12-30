import type {
  BenchmarkItem,
  FilteredFinancialData,
  HubExpenseItem,
  HubProduct,
  HubSalesItem,
  HubTimeFilter,
} from "./_types";

export function findMatchingBenchmark(
  productName: string,
  benchmarkPrices: BenchmarkItem[]
): BenchmarkItem | undefined {
  const lowerName = productName.toLowerCase();
  return benchmarkPrices.find((b) => {
    const lowerBench = b.commodityName.toLowerCase();
    return (
      lowerBench === lowerName ||
      lowerName.includes(lowerBench) ||
      lowerBench.includes(lowerName)
    );
  });
}

const PAID_HUB_ORDER_STATUSES = new Set(["DIPROSES_HUB", "DIKIRIM", "SELESAI"]);

export function computeFilteredFinancialData(
  salesEvents: HubSalesItem[],
  expenses: HubExpenseItem[],
  timeFilter: HubTimeFilter,
  storeProducts: HubProduct[] = []
): FilteredFinancialData {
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

  // Pisahkan order lunas/diproses vs menunggu pembayaran; abaikan order DIBATALKAN
  const periodNonCancelledSales = salesEvents.filter(
    (s) => s.status !== "DIBATALKAN" && datePasses(s.date)
  );
  const paidSales = periodNonCancelledSales.filter((s) =>
    PAID_HUB_ORDER_STATUSES.has(s.status)
  );
  const pendingSales = periodNonCancelledSales.filter(
    (s) => s.status === "MENUNGGU_PEMBAYARAN"
  );
  const filteredExpenses = expenses.filter((ex) => datePasses(ex.date));

  const totalRev = paidSales.reduce((sum, s) => sum + s.revenue, 0);
  const pendingRevenue = pendingSales.reduce((sum, s) => sum + s.revenue, 0);
  const totalFarmer = paidSales.reduce((sum, s) => sum + s.farmerCost, 0);
  const grossProfit = totalRev - totalFarmer;
  const grossMarginPercent =
    totalRev > 0 ? Math.round((grossProfit / totalRev) * 1000) / 10 : 0;

  const totalManual = filteredExpenses.reduce((sum, ex) => sum + ex.amount, 0);
  const totalExp = totalFarmer + totalManual;
  const netProf = grossProfit - totalManual;
  const marginPct = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;

  // Nilai aset stok etalase & jumlah komoditas stok menipis (<= 5 unit)
  const inventoryAssetValue = storeProducts.reduce(
    (sum, p) => sum + Math.max(0, p.stock) * (p.priceHub || p.priceFarmer || 0),
    0
  );
  const lowStockCount = storeProducts.filter((p) => p.stock > 0 && p.stock <= 5).length;

  return {
    sales: paidSales,
    pendingSales,
    manualExpenses: filteredExpenses,
    totalRevenue: totalRev,
    pendingRevenue,
    totalFarmerCost: totalFarmer,
    grossProfit,
    grossMarginPercent,
    totalManualExpense: totalManual,
    totalExpense: totalExp,
    netProfit: netProf,
    profitMarginPercent: marginPct,
    inventoryAssetValue,
    lowStockCount,
  };
}

export function formatExpenseCategory(category: string): string {
  if (category === "BELI_PANEN") return "Beli Panen Petani";
  if (category === "LOGISTIK") return "Logistik / Bensin";
  if (category === "OPERASIONAL") return "Operasional Toko";
  return category;
}
