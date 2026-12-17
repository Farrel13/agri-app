import {
  calculateMenuMetrics,
  type BuyerMenuOrderView,
  type RestaurantBalanceSummary,
  type RestaurantExpenseItem,
  type RestaurantHubOrderItem,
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
  timeFilter: KeuanganTimeFilter;
}): FilteredFinancialSummary {
  const {
    menuSales,
    selfConsumptions,
    balanceMenuOrders,
    menus,
    hubOrders,
    expenses,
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

  const totalRevenue = sales.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalSoldPortions = sales.reduce((sum, s) => sum + s.portionsSold, 0);
  const totalSelfConsumptionAmount = periodConsumptions.reduce((sum, c) => sum + c.totalAmount, 0);
  const totalSelfConsumptionPortions = periodConsumptions.reduce((sum, c) => sum + c.portions, 0);
  const totalExternalMenuOrderAmount = periodBalanceMenuOrders.reduce(
    (sum, o) => sum + o.totalAmount,
    0
  );
  const totalMenuExpense = periodMenus.reduce((sum, m) => sum + m.expenseAmount, 0);
  const totalHubOrderExpense = orders.reduce((sum, o) => sum + o.finalAmount, 0);
  const totalManualExpense = manualExpenses.reduce((sum, e) => sum + e.amount, 0);

  const totalExpense = totalMenuExpense + totalHubOrderExpense + totalManualExpense;
  const netProfit = totalRevenue - totalExpense;
  const profitMarginPercent =
    totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;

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
    totalMenuExpense,
    totalHubOrderExpense,
    totalManualExpense,
    totalExpense,
    netProfit,
    profitMarginPercent,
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

  for (const m of menus) {
    const calc = calculateMenuMetrics({
      expenseAmount: m.expenseAmount,
      sellingPrice: m.sellingPrice,
      portionProduced: m.portionProduced,
      soldCount: m.soldCount,
    });
    totalMenuExpense += m.expenseAmount;
    totalActualRevenue += calc.actualRevenue;
    totalProjectedRevenue += calc.projectedRevenue;
    totalSoldPortions += m.soldCount;
  }

  const totalActualNet = totalActualRevenue - totalMenuExpense;
  const totalActualRoi =
    totalMenuExpense > 0
      ? Math.round((totalActualNet / totalMenuExpense) * 1000) / 10
      : 0;
  const totalProjectedNet = totalProjectedRevenue - totalMenuExpense;

  return {
    totalMenuExpense,
    totalActualRevenue,
    totalProjectedRevenue,
    totalSoldPortions,
    totalActualNet,
    totalActualRoi,
    totalProjectedNet,
  };
}
