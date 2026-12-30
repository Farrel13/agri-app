export interface HubSalesItem {
  id: string;
  orderNumber: string;
  buyerName: string;
  productName: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  farmerCostPerUnit: number;
  revenue: number;
  farmerCost: number;
  netMargin: number;
  date: Date | string;
  status: string;
}

export interface HubExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: Date | string;
}

export interface HubProduct {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  unit: string;
  priceFarmer: number;
  originPriceFarmer?: number | null;
  priceHub: number | null;
  isVerified: boolean;
  priceReviewStatus?: "NORMAL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  priceDeviationPercent?: number | null;
  priceJustification?: string | null;
  isClearance?: boolean;
  clearanceNote?: string | null;
  normalPriceBeforeClearance?: number | null;
  isNegotiable?: boolean;
  minNegotiationQty?: number | null;
  imageUrl?: string | null;
  imageExpiresAt?: Date | string | null;
  createdAt: Date | string;
  user?: { id: string; name: string | null } | null;
  verifiedById?: string | null;
}

export interface BenchmarkItem {
  id: string;
  commodityName: string;
  category: string;
  unit: string;
  priceFarmer: number;
  priceConsumer: number;
  source: string;
  region?: string | null;
  notes?: string | null;
}

export interface HubFinancialStats {
  totalOrders: number;
  completedOrdersCount: number;
  totalRevenue: number;
  totalFarmerCost: number;
  totalManualExpense: number;
  totalExpense: number;
  netProfit: number;
  profitMarginPercent: number;
}

export interface HubClientProps {
  unverifiedProducts: HubProduct[];
  myStoreProducts: HubProduct[];
  financialStats: HubFinancialStats;
  salesEvents: HubSalesItem[];
  expenses: HubExpenseItem[];
  benchmarkPrices?: BenchmarkItem[];
  hubUser: { id: string; name: string };
}

export type HubTab = "VERIFIKASI" | "ETALASE" | "KEUANGAN";

export type HubTimeFilter = "SEMUA" | "BULAN_INI" | "HARI_INI";

export interface ToastMessage {
  type: "success" | "error";
  text: string;
}

export interface FilteredFinancialData {
  sales: HubSalesItem[];
  pendingSales: HubSalesItem[];
  manualExpenses: HubExpenseItem[];
  totalRevenue: number;
  pendingRevenue: number;
  totalFarmerCost: number;
  grossProfit: number;
  grossMarginPercent: number;
  totalManualExpense: number;
  totalExpense: number;
  netProfit: number;
  profitMarginPercent: number;
  inventoryAssetValue: number;
  lowStockCount: number;
}
