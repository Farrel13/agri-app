import type {
  BuyerMenuOrderView,
  RestaurantBalanceSummary,
  RestaurantExpenseItem,
  RestaurantHubOrderItem,
  RestaurantIngredientItem,
  RestaurantMenuIngredientUsageItem,
  RestaurantMenuItem,
  RestaurantMenuSaleItem,
  RestaurantSelfConsumptionItem,
} from "@/lib/restaurant-finance";

export type KeuanganTimeFilter = "SEMUA" | "BULAN_INI" | "HARI_INI";

export interface NotifyPayload {
  type: "success" | "error";
  text: string;
}

export interface FilteredFinancialSummary {
  sales: RestaurantMenuSaleItem[];
  periodConsumptions: RestaurantSelfConsumptionItem[];
  periodBalanceMenuOrders: BuyerMenuOrderView[];
  periodMenus: RestaurantMenuItem[];
  orders: RestaurantHubOrderItem[];
  manualExpenses: RestaurantExpenseItem[];
  totalRevenue: number;
  totalSoldPortions: number;
  totalSelfConsumptionAmount: number;
  totalSelfConsumptionPortions: number;
  totalExternalMenuOrderAmount: number;
  totalMenuExpense: number;
  totalHubOrderExpense: number;
  totalManualExpense: number;
  totalExpense: number;
  netProfit: number;
  profitMarginPercent: number;
}

export interface AllMenusTotals {
  totalMenuExpense: number;
  totalActualRevenue: number;
  totalProjectedRevenue: number;
  totalSoldPortions: number;
  totalActualNet: number;
  totalActualRoi: number;
  totalProjectedNet: number;
}

export interface RestoranKeuanganViewProps {
  menus: RestaurantMenuItem[];
  menuSales: RestaurantMenuSaleItem[];
  selfConsumptions?: RestaurantSelfConsumptionItem[];
  balanceMenuOrders?: BuyerMenuOrderView[];
  balanceSummary?: RestaurantBalanceSummary;
  hubOrders: RestaurantHubOrderItem[];
  expenses: RestaurantExpenseItem[];
  ingredients?: RestaurantIngredientItem[];
  menuIngredientUsages?: RestaurantMenuIngredientUsageItem[];
  onNotify?: (msg: NotifyPayload) => void;
}
