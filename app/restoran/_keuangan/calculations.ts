import {
  calculateMenuMetrics,
  type BuyerMenuOrderView,
  type RestaurantBalanceSummary,
  type RestaurantExpenseItem,
  type RestaurantHubOrderItem,
  type RestaurantIngredientItem,
  type RestaurantMenuItem,
  type RestaurantMenuSaleItem,
  type RestaurantSelfConsumptionItem,
} from "@/lib/restaurant-finance";
import type {
  AllMenusTotals,
  FilteredFinancialSummary,
  KeuanganTimeFilter,
} from "./types";

export function computeFilteredFinancial(params: {
  menuSales: RestaurantMenuSaleItem[];
  selfConsumptions: RestaurantSelfConsumptionItem[];
  balanceMenuOrders: BuyerMenuOrderView[];
  menus: RestaurantMenuItem[];
  hubOrders: RestaurantHubOrderItem[];
  expenses: RestaurantExpenseItem[];
  ingredients?: RestaurantIngredientItem[];
  timeFilter: KeuanganTimeFilter;
}): FilteredFinancialSummary {
  const {
    menuSales,
    selfConsumptions,
    balanceMenuOrders,
    menus,
    hubOrders,
    expenses,
    ingredients = [],
    timeFilter,
  } = params;

  const now = new Date();
  const isSameDay = (d: Date) =>
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const isSameMonth = (d: Date) =>
    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

  const datePasses = (dateInput: string) => {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return true;
    if (timeFilter === "HARI_INI") return isSameDay(d);
    if (timeFilter === "BULAN_INI") return isSameMonth(d);
    return true;
  };

  const sales = menuSales.filter((s) => datePasses(s.soldAt));
  const periodConsumptions = selfConsumptions.filter((c) => datePasses(c.consumedAt));
  const periodBalanceMenuOrders = balanceMenuOrders.filter((o) =>
    datePasses(o.paidAt || o.createdAt)
  );
  const periodMenus = menus.filter((m) => datePasses(m.createdAt));
  const orders = hubOrders.filter((o) => datePasses(o.createdAt));
  const manualExpenses = expenses.filter((e) => datePasses(e.date));

  // Peta HPP per porsi tiap menu untuk perhitungan COGS akurat (anti double-counting)
  const hppPerPortionByMenuId = new Map<string, number>();
  for (const m of menus) {
    const hpp = m.portionProduced > 0 ? Math.round(m.expenseAmount / m.portionProduced) : 0;
    hppPerPortionByMenuId.set(m.id, hpp);
  }

  const totalRevenue = sales.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalSoldPortions = sales.reduce((sum, s) => sum + s.portionsSold, 0);
  const totalSelfConsumptionAmount = periodConsumptions.reduce((sum, c) => sum + c.totalAmount, 0);
  const totalSelfConsumptionPortions = periodConsumptions.reduce((sum, c) => sum + c.portions, 0);
  const totalExternalMenuOrderAmount = periodBalanceMenuOrders.reduce(
    (sum, o) => sum + o.totalAmount,
    0
  );

  // HPP khusus porsi yang benar-benar terjual (COGS)
  const totalCogsSold = sales.reduce(
    (sum, s) => sum + s.portionsSold * (hppPerPortionByMenuId.get(s.menuId) ?? 0),
    0
  );

  // Arus kas pembelian stok & modal produksi (dicatat terpisah sebagai persediaan, tidak ditumpuk ke beban Laba Rugi)
  const totalMenuExpense = periodMenus.reduce((sum, m) => sum + m.expenseAmount, 0);
  const totalHubOrderExpense = orders.reduce((sum, o) => sum + o.finalAmount, 0);
  const totalManualExpense = manualExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Fondasi Akuntansi Laba Rugi: Beban = HPP Porsi Terjual + Biaya Operasional Dapur Murni
  const grossProfit = totalRevenue - totalCogsSold;
  const grossMarginPercent =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;

  const totalExpense = totalCogsSold + totalManualExpense;
  const netProfit = totalRevenue - totalExpense;
  const profitMarginPercent =
    totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;

  // Nilai Aset Persediaan (Bahan mentah tersisa + stok menu belum terjual)
  const remainingIngredientValue = ingredients.reduce(
    (sum, ing) => sum + Math.round(Math.max(0, ing.remainingQty) * Math.max(0, ing.costPerUnit)),
    0
  );
  const unsoldMenuStockValue = menus.reduce((sum, m) => {
    const hpp = hppPerPortionByMenuId.get(m.id) ?? 0;
    return sum + Math.max(0, m.stock) * hpp;
  }, 0);

  // Estimasi BEP (berapa porsi lagi yang perlu terjual untuk menutup defisit operasional)
  let avgContributionPerPortion = 0;
  if (totalSoldPortions > 0 && grossProfit > 0) {
    avgContributionPerPortion = grossProfit / totalSoldPortions;
  } else if (menus.length > 0) {
    const positiveMargins = menus
      .map((m) => m.sellingPrice - (hppPerPortionByMenuId.get(m.id) ?? 0))
      .filter((margin) => margin > 0);
    if (positiveMargins.length > 0) {
      avgContributionPerPortion =
        positiveMargins.reduce((a, b) => a + b, 0) / positiveMargins.length;
    }
  }
  const bepRemainingPortions =
    netProfit < 0 && avgContributionPerPortion > 0
      ? Math.ceil(Math.abs(netProfit) / avgContributionPerPortion)
      : 0;

  return {
    sales,
    periodConsumptions,
    periodBalanceMenuOrders,
    periodMenus,
    orders,
    manualExpenses,
    totalRevenue,
    totalSoldPortions,
    totalSelfConsumptionAmount,
    totalSelfConsumptionPortions,
    totalExternalMenuOrderAmount,
    totalCogsSold,
    grossProfit,
    grossMarginPercent,
    totalMenuExpense,
    totalHubOrderExpense,
    totalManualExpense,
    totalExpense,
    netProfit,
    profitMarginPercent,
    remainingIngredientValue,
    unsoldMenuStockValue,
    bepRemainingPortions,
  };
}

export function computeEffectiveBalance(params: {
  balanceSummary?: RestaurantBalanceSummary;
  menuSales: RestaurantMenuSaleItem[];
  selfConsumptions: RestaurantSelfConsumptionItem[];
}): RestaurantBalanceSummary {
  const { balanceSummary, menuSales, selfConsumptions } = params;
  if (balanceSummary) return balanceSummary;

  const totalMenuSalesRevenue = menuSales.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalSelfConsumption = selfConsumptions.reduce((sum, c) => sum + c.totalAmount, 0);

  return {
    totalMenuSalesRevenue,
    totalSelfConsumption,
    totalHubOrderPaidByBalance: 0,
    totalExternalMenuOrderPaidByBalance: 0,
    totalBalanceUsed: totalSelfConsumption,
    availableBalance: Math.max(0, totalMenuSalesRevenue - totalSelfConsumption),
  };
}

export function computeAllMenusTotals(menus: RestaurantMenuItem[]): AllMenusTotals {
  let totalMenuExpense = 0;
  let totalActualRevenue = 0;
  let totalProjectedRevenue = 0;
  let totalSoldPortions = 0;
  let totalSoldCogs = 0;
  let totalUnsoldStockValue = 0;

  for (const m of menus) {
    const calc = calculateMenuMetrics({
      expenseAmount: m.expenseAmount,
      sellingPrice: m.sellingPrice,
      portionProduced: m.portionProduced,
      soldCount: m.soldCount,
    });
    const hppPerPortion = m.portionProduced > 0 ? Math.round(m.expenseAmount / m.portionProduced) : 0;
    totalMenuExpense += m.expenseAmount;
    totalActualRevenue += calc.actualRevenue;
    totalProjectedRevenue += calc.projectedRevenue;
    totalSoldPortions += m.soldCount;
    totalSoldCogs += m.soldCount * hppPerPortion;
    totalUnsoldStockValue += Math.max(0, m.stock) * hppPerPortion;
  }

  const totalGrossProfit = totalActualRevenue - totalSoldCogs;
  const totalGrossMarginPercent =
    totalActualRevenue > 0 ? Math.round((totalGrossProfit / totalActualRevenue) * 1000) / 10 : 0;

  // Gunakan laba aktual berbasis COGS porsi terjual (bukan mengurangi seluruh modal batch yg belum terjual)
  const totalActualNet = totalGrossProfit;
  const totalActualRoi =
    totalSoldCogs > 0
      ? Math.round((totalActualNet / totalSoldCogs) * 1000) / 10
      : 0;
  const totalProjectedNet = totalProjectedRevenue - totalMenuExpense;

  return {
    totalMenuExpense,
    totalActualRevenue,
    totalProjectedRevenue,
    totalSoldPortions,
    totalSoldCogs,
    totalGrossProfit,
    totalGrossMarginPercent,
    totalUnsoldStockValue,
    totalActualNet,
    totalActualRoi,
    totalProjectedNet,
  };
}
