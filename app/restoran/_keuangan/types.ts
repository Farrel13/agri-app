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
  /** HPP porsi menu yang benar-benar terjual (COGS) — anti double-counting */
  totalCogsSold: number;
  /** Laba Kotor = Omzet Penjualan - HPP Porsi Terjual */
  grossProfit: number;
  grossMarginPercent: number;
  /** Total modal produksi menu yang dibuat di periode ini (Arus Kas / Persediaan, bukan beban langsung) */
  totalMenuExpense: number;
  /** Total arus kas belanja bahan baku ke Hub (Persediaan bahan mentah, tidak dijumlah ulang ke HPP) */
  totalHubOrderExpense: number;
  /** Biaya operasional dapur murni (listrik, sewa, gaji, dll.) */
  totalManualExpense: number;
  /** Total Beban Laba Rugi = HPP Porsi Terjual + Biaya Operasional Dapur */
  totalExpense: number;
  /** Laba Bersih = Omzet Penjualan - (HPP Porsi Terjual + Biaya Operasional Dapur) */
  netProfit: number;
  profitMarginPercent: number;
  /** Nilai aset stok bahan mentah yang masih tersisa */
  remainingIngredientValue: number;
  /** Nilai aset stok porsi menu yang belum terjual (berdasarkan HPP) */
  unsoldMenuStockValue: number;
  /** Estimasi tambahan porsi yang perlu terjual untuk menutup defisit operasional (BEP) */
  bepRemainingPortions: number;
}

export interface AllMenusTotals {
  totalMenuExpense: number;
  totalActualRevenue: number;
  totalProjectedRevenue: number;
  totalSoldPortions: number;
  /** HPP khusus porsi yang sudah terjual */
  totalSoldCogs: number;
  /** Laba kotor dari porsi yang sudah terjual (Pendapatan Aktual - HPP Porsi Terjual) */
  totalGrossProfit: number;
  totalGrossMarginPercent: number;
  /** Nilai stok porsi menu tersisa berdasarkan HPP */
  totalUnsoldStockValue: number;
  /** Selisih arus kas produksi menu (Pendapatan Aktual - Total Modal Produksi) */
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
