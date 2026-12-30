export interface ExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: Date | string;
  productId?: string | null;
  productName?: string | null;
}

export interface IncomeEventItem {
  id: string;
  orderNumber: string;
  productName: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  costPerUnit: number;
  revenue: number;
  costAuto: number;
  net: number;
  date: Date | string;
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

export interface Product {
  id: string;
  name: string;
  stock: number;
  unit: string;
  priceFarmer: number;
  originPriceFarmer?: number | null;
  costFarmer?: number;
  costDetails?: unknown;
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
  verifiedBy?: { id: string; name: string | null; username: string } | null;
  soldQuantity?: number;
  totalEarned?: number;
  totalCost?: number;
  averageRating?: number | null;
}

export interface PetaniStats {
  totalProducts: number;
  verifiedCount: number;
  totalSoldUnits: number;
  totalRevenue: number;
  totalAutoCost: number;
  totalManualExpense: number;
  totalExpense: number;
  netProfit: number;
  profitMarginPercent: number;
}

export interface PetaniClientProps {
  products: Product[];
  stats: PetaniStats;
  expenses: ExpenseItem[];
  incomeEvents: IncomeEventItem[];
  benchmarkPrices?: BenchmarkItem[];
}

export interface CropCostDetails {
  seedCost: number;
  fertilizerCost: number;
  pesticideCost: number;
  laborCost: number;
  otherCost: number;
  totalCropCost: number;
  costPerUnit: number;
}

export interface ToastMessage {
  type: "success" | "error";
  text: string;
}

export type HarvestFilter = "SEMUA" | "AKTIF" | "HABIS";
export type TimeFilter = "SEMUA" | "BULAN_INI" | "HARI_INI";
export type PetaniTab = "PANEN" | "KEUANGAN";

export interface DeleteTarget {
  id: string;
  name: string;
  hasOrders?: boolean;
}

export interface FinishTarget {
  id: string;
  name: string;
}
