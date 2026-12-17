import type {
  BenchmarkItem,
  FilteredFinancialData,
  HubExpenseItem,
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

export function computeFilteredFinancialData(
  salesEvents: HubSalesItem[],
  expenses: HubExpenseItem[],
  timeFilter: HubTimeFilter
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

  const filteredSales = salesEvents.filter((s) => datePasses(s.date));
  const filteredExpenses = expenses.filter((ex) => datePasses(ex.date));

  const totalRev = filteredSales.reduce((sum, s) => sum + s.revenue, 0);
  const totalFarmer = filteredSales.reduce((sum, s) => sum + s.farmerCost, 0);
  const totalManual = filteredExpenses.reduce((sum, ex) => sum + ex.amount, 0);
  const totalExp = totalFarmer + totalManual;
  const netProf = totalRev - totalExp;
  const marginPct = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;

  return {
    sales: filteredSales,
    manualExpenses: filteredExpenses,
    totalRevenue: totalRev,
    totalFarmerCost: totalFarmer,
    totalManualExpense: totalManual,
    totalExpense: totalExp,
    netProfit: netProf,
    profitMarginPercent: marginPct,
  };
}

export function formatExpenseCategory(category: string): string {
  if (category === "LOGISTIK") return "Logistik / Bensin";
  if (category === "OPERASIONAL") return "Operasional Toko";
  return category;
}
