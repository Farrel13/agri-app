import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import type {
  MenuExpenseDetails,
  MenuIngredientInput,
  MenuPricingModeType,
} from "@/lib/restaurant-finance";

export const ALLOWED_MENU_CATEGORIES = [
  "MAKANAN",
  "MINUMAN",
  "CAMILAN",
  "PAKET",
  "LAINNYA",
];

export const ALLOWED_PRICING_MODES: MenuPricingModeType[] = [
  "BIASA_HITUNG",
  "BELUM_BIASA",
];

export const ALLOWED_YIELD_UNITS = ["porsi", "pcs", "potong"];

export interface RestaurantMenuInput {
  name: string;
  category?: string;
  pricingMode: MenuPricingModeType;
  expenseAmount: number;
  expenseDetails?: MenuExpenseDetails | null;
  portionProduced?: number;
  yieldUnit?: string;
  sellingPrice: number;
  stock?: number;
  initialSoldCount?: number;
  notes?: string;
  usedIngredients?: MenuIngredientInput[];
  isClearance?: boolean;
  clearanceNote?: string;
  priceChangeReason?: string;
  priceJustification?: string;
  priceProofUrl?: string | null;
}

export function sanitizeExpenseDetails(
  raw?: MenuExpenseDetails | null
): Prisma.InputJsonValue | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const sanitizeNum = (val: unknown, max = 1_000_000_000) => {
    const n = Math.round(Number(val) || 0);
    return Math.min(Math.max(0, n), max);
  };
  return {
    mainIngredientCost: sanitizeNum(raw.mainIngredientCost),
    spiceCost: sanitizeNum(raw.spiceCost),
    gasOilCost: sanitizeNum(raw.gasOilCost),
    packagingCost: sanitizeNum(raw.packagingCost),
    laborOtherCost: sanitizeNum(raw.laborOtherCost),
    targetMarginPercent: sanitizeNum(raw.targetMarginPercent, 1000),
    unitCostInput: sanitizeNum(raw.unitCostInput),
  };
}

export function revalidateRestaurantPaths(username?: string) {
  revalidatePath("/restoran");
  revalidatePath("/restoran/keuangan");
  revalidatePath("/menu");
  if (username) {
    revalidatePath(`/menu/${encodeURIComponent(username)}`);
  }
}
