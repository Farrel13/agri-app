export type MenuPricingModeType = "BIASA_HITUNG" | "BELUM_BIASA";

export interface MenuExpenseDetails {
  mainIngredientCost?: number;
  spiceCost?: number;
  gasOilCost?: number;
  packagingCost?: number;
  laborOtherCost?: number;
  targetMarginPercent?: number;
  unitCostInput?: number;
}

export interface PublicRestaurantMenuItem {
  id: string;
  name: string;
  category: string;
  yieldUnit?: string;
  sellingPrice: number;
  stock: number;
  soldCount: number;
  notes: string | null;
  isClearance?: boolean;
  clearanceNote?: string | null;
  normalPriceBeforeClearance?: number | null;
  createdAt: string;
}

export interface PublicRestaurantProfile {
  id: string;
  name: string;
  username: string;
  menuCount: number;
}

export interface RestaurantMenuItem {
  id: string;
  name: string;
  category: string;
  pricingMode: MenuPricingModeType;
  expenseAmount: number;
  expenseDetails?: MenuExpenseDetails | null;
  portionProduced: number;
  yieldUnit: string;
  sellingPrice: number;
  stock: number;
  soldCount: number;
  notes: string | null;
  isClearance?: boolean;
  clearanceNote?: string | null;
  normalPriceBeforeClearance?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantIngredientItem {
  id: string;
  name: string;
  unit: string;
  purchasedQty: number;
  remainingQty: number;
  costPerUnit: number;
  totalCost: number;
  orderNumber: string | null;
  purchasedAt: string;
  productId: string | null;
}

export interface RestaurantMenuIngredientUsageItem {
  id: string;
  menuId: string;
  menuName: string;
  ingredientId: string;
  ingredientName: string;
  quantityUsed: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  notes: string | null;
  usedAt: string;
}

export interface MenuIngredientInput {
  ingredientId: string;
  quantityUsed: number;
  notes?: string;
}

export interface BuyerMenuOrderLineItem {
  id: string;
  menuId: string;
  menuName: string;
  category: string;
  quantity: number;
  pricePerUnit: number;
  subtotal: number;
}

export interface BuyerMenuOrderView {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: number;
  paymentMethod: "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "COD" | "SALDO_PENDAPATAN";
  paymentStatus: "PENDING" | "LUNAS" | "GAGAL" | "REFUND";
  paidAt: string | null;
  sandboxRef: string | null;
  customerName: string;
  tableOrNote: string | null;
  createdAt: string;
  restaurant: {
    id: string;
    name: string;
    username: string;
  };
  items: BuyerMenuOrderLineItem[];
}

export interface RestaurantSelfConsumptionItem {
  id: string;
  menuId: string;
  menuName: string;
  menuCategory: string;
  portions: number;
  unitPrice: number;
  totalAmount: number;
  notes: string | null;
  consumedAt: string;
}

export interface RestaurantBalanceSummary {
  totalMenuSalesRevenue: number;
  totalOrderRefunds?: number;
  totalSelfConsumption: number;
  totalHubOrderPaidByBalance: number;
  totalExternalMenuOrderPaidByBalance: number;
  totalBalanceUsed: number;
  availableBalance: number;
}

export interface RestaurantMenuSaleItem {
  id: string;
  menuId: string;
  menuName: string;
  menuCategory: string;
  pricingMode: MenuPricingModeType;
  portionsSold: number;
  sellingPrice: number;
  totalRevenue: number;
  notes: string | null;
  soldAt: string;
}

export interface RestaurantHubOrderItem {
  id: string;
  orderNumber: string;
  hubName: string;
  finalAmount: number;
  totalAmount: number;
  deliveryFee: number;
  status: string;
  paymentStatus: string;
  itemsSummary: string;
  createdAt: string;
}

export interface RestaurantExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: string;
}

export interface MenuCalculationResult {
  costPerPortion: number;
  profitPerPortion: number;
  unitMarginPercent: number;
  recommendedSellingPrice: number;
  bepPortions: number;
  actualRevenue: number;
  actualNetFromExpense: number;
  actualRoiPercent: number;
  revenueMultiplier: number;
  projectedRevenue: number;
  projectedNetFromExpense: number;
  projectedRoiPercent: number;
  isBreakEven: boolean;
}

export function calculateMenuMetrics(params: {
  expenseAmount: number;
  sellingPrice: number;
  portionProduced: number;
  soldCount: number;
  targetMarginPercent?: number;
}): MenuCalculationResult {
  const expenseAmount = Math.max(0, Math.round(params.expenseAmount || 0));
  const sellingPrice = Math.max(0, Math.round(params.sellingPrice || 0));
  const portionProduced = Math.max(1, Math.round(params.portionProduced || 1));
  const soldCount = Math.max(0, Math.round(params.soldCount || 0));
  const targetMarginPercent = Math.max(0, Number(params.targetMarginPercent ?? 30));

  const costPerPortion = Math.round(expenseAmount / portionProduced);
  const profitPerPortion = sellingPrice - costPerPortion;
  const unitMarginPercent =
    sellingPrice > 0 ? Math.round(((sellingPrice - costPerPortion) / sellingPrice) * 1000) / 10 : 0;

  const recommendedSellingPrice =
    costPerPortion > 0 ? Math.round(costPerPortion * (1 + targetMarginPercent / 100)) : 0;

  const bepPortions =
    sellingPrice > 0 && expenseAmount > 0 ? Math.ceil(expenseAmount / sellingPrice) : 0;

  const actualRevenue = sellingPrice * soldCount;
  const actualNetFromExpense = actualRevenue - expenseAmount;
  const actualRoiPercent =
    expenseAmount > 0
      ? Math.round(((actualRevenue - expenseAmount) / expenseAmount) * 1000) / 10
      : 0;
  const revenueMultiplier =
    expenseAmount > 0 ? Math.round((actualRevenue / expenseAmount) * 100) / 100 : 0;

  const projectedRevenue = sellingPrice * portionProduced;
  const projectedNetFromExpense = projectedRevenue - expenseAmount;
  const projectedRoiPercent =
    expenseAmount > 0
      ? Math.round(((projectedRevenue - expenseAmount) / expenseAmount) * 1000) / 10
      : 0;

  return {
    costPerPortion,
    profitPerPortion,
    unitMarginPercent,
    recommendedSellingPrice,
    bepPortions,
    actualRevenue,
    actualNetFromExpense,
    actualRoiPercent,
    revenueMultiplier,
    projectedRevenue,
    projectedNetFromExpense,
    projectedRoiPercent,
    isBreakEven: actualRevenue >= expenseAmount,
  };
}

export const MENU_CATEGORY_LABELS: Record<string, string> = {
  MAKANAN: "Makanan Berat",
  MINUMAN: "Minuman",
  CAMILAN: "Camilan / Snack",
  PAKET: "Paket Hemat",
  LAINNYA: "Lainnya",
};

export const MENU_CATEGORY_BADGES: Record<string, string> = {
  MAKANAN: "bg-[#EBF1EC] text-[#143628] border-[#C5D7CA]",
  MINUMAN: "bg-sky-50 text-sky-900 border-sky-200",
  CAMILAN: "bg-amber-50 text-amber-900 border-amber-200",
  PAKET: "bg-teal-50 text-teal-900 border-teal-200",
  LAINNYA: "bg-stone-100 text-stone-700 border-stone-200",
};

export function formatRupiah(amount: number): string {
  return "Rp " + (amount || 0).toLocaleString("id-ID");
}
