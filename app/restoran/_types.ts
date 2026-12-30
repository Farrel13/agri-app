import type { RestoranFinancialPayload } from "@/lib/restoran-data";
import { isSameProvince } from "@/lib/indonesia-provinces";

export const DELIVERY_FEE_PER_HUB = 15000;

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phoneNumber: string;
  street: string;
  city: string;
  province: string;
  postalCode?: string | null;
  isPrimary: boolean;
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  unit: string;
  priceFarmer?: number;
  originPriceFarmer?: number | null;
  priceHub: number | null;
  priceReviewStatus?: "NORMAL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  priceDeviationPercent?: number | null;
  priceJustification?: string | null;
  isClearance?: boolean;
  clearanceNote?: string | null;
  normalPriceBeforeClearance?: number | null;
  imageUrl?: string | null;
  imageExpiresAt?: Date | string | null;
  user?: { id: string; name: string | null } | null;
  verifiedBy?: {
    id: string;
    name: string | null;
    city?: string | null;
    province?: string | null;
  } | null;
  averageRating?: number | null;
  reviewCount?: number;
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

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface FarmerHarvestProduct {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  unit: string;
  priceFarmer: number;
  imageUrl?: string | null;
  user: {
    id: string;
    name: string | null;
    city?: string | null;
    province?: string | null;
  };
}

export type RestoranTab = "KATALOG" | "PETANI" | "KEUANGAN";

export type ProductSortBy =
  | "DEFAULT"
  | "PRICE_ASC"
  | "PRICE_DESC"
  | "RATING_DESC"
  | "STOCK_DESC";

export type PaymentMethod =
  | "QRIS"
  | "TRANSFER_BANK"
  | "E_WALLET"
  | "SALDO_PENDAPATAN";

export interface ToastMessage {
  type: "success" | "error";
  text: string;
}

export interface RestoranClientProps {
  products: Product[];
  farmerProducts?: FarmerHarvestProduct[];
  userAddresses: Address[];
  benchmarkPrices?: BenchmarkItem[];
  financialData: RestoranFinancialPayload;
}

export function findBenchmarkForProduct(
  productName: string,
  benchmarkPrices: BenchmarkItem[],
  activeProvince: string | null
): BenchmarkItem | undefined {
  const normalizedName = productName.toLowerCase();
  const matchingBenchmarks = benchmarkPrices.filter(
    (b) =>
      b.commodityName.toLowerCase() === normalizedName ||
      normalizedName.includes(b.commodityName.toLowerCase())
  );

  return (
    (activeProvince
      ? matchingBenchmarks.find((b) => isSameProvince(b.region, activeProvince))
      : undefined) ||
    matchingBenchmarks.find((b) => b.region?.toLowerCase() === "nasional") ||
    matchingBenchmarks[0]
  );
}
