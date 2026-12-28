import type { SandboxPaymentMethod } from "@/app/menu/actions";
import type {
  PublicRestaurantMenuItem,
  PublicRestaurantProfile,
  RestaurantIngredientItem,
  RestaurantMenuIngredientUsageItem,
  RestaurantMenuItem,
} from "@/lib/restaurant-finance";

export interface PublicCartItem {
  menu: PublicRestaurantMenuItem;
  quantity: number;
}

export interface SandboxOrderModalData {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paymentMethod: SandboxPaymentMethod;
  paymentStatus: string;
  sandboxRef: string | null;
  customerName: string;
  tableOrNote: string | null;
  paidAt?: string | null;
  items: Array<{
    id: string;
    menuName: string;
    quantity: number;
    subtotal: number;
  }>;
}

export interface PublicMenuClientProps {
  restaurant: PublicRestaurantProfile;
  menus: PublicRestaurantMenuItem[];
  allRestaurants?: PublicRestaurantProfile[];
  isLoggedIn?: boolean;
  defaultCustomerName?: string;
  isOwner?: boolean;
  ownerMenus?: RestaurantMenuItem[];
  ownerIngredients?: RestaurantIngredientItem[];
  ownerIngredientUsages?: RestaurantMenuIngredientUsageItem[];
  isRestaurantUser?: boolean;
  restaurantBalance?: number;
}

export type MenuSortOption = "POPULAR" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC";

export const MENU_FILTER_CATEGORIES = [
  "ALL",
  "MAKANAN",
  "MINUMAN",
  "CAMILAN",
  "PAKET",
  "LAINNYA",
] as const;
