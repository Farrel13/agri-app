import type { Role } from "@prisma/client";
import type { SupplyDemandSignal } from "@/lib/supply-demand-pricing";

export interface SerializedNegotiationMessage {
  id: string;
  message: string;
  proposedPrice: number | null;
  proposedQty: number | null;
  senderRole: Role;
  senderId: string;
  createdAt: string;
  sender: {
    id: string;
    name: string;
    username: string;
    role: Role;
  };
}

export interface SerializedNegotiation {
  id: string;
  status: "OPEN" | "COUNTERED" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  quantity: number;
  initialPrice: number;
  offeredPrice: number;
  agreedPrice: number | null;
  lastOfferById: string;
  isDirectFarmer: boolean;
  marketSurgePct: number | null;
  fairPriceMin: number | null;
  fairPriceMax: number | null;
  marketLabel: string | null;
  notes: string | null;
  sellerId: string;
  buyerId: string;
  createdAt: string;
  updatedAt: string;
  product: {
    id: string;
    name: string;
    unit: string;
    stock: number;
    priceFarmer: number;
    priceHub: number | null;
    isVerified: boolean;
    minNegotiationQty: number | null;
  };
  seller: { id: string; name: string; username: string; role: Role };
  buyer: { id: string; name: string; username: string; role: Role };
  messages: SerializedNegotiationMessage[];
}

export interface OpenNegotiableProduct {
  id: string;
  name: string;
  unit: string;
  stock: number;
  priceFarmer: number;
  priceHub: number | null;
  displayPrice: number;
  isDirectFarmer: boolean;
  sellerName: string;
  sellerUsername: string;
  sellerRole: string;
  minNegotiationQty: number | null;
  marketSignal: SupplyDemandSignal | null;
}

export interface FarmerOwnProduct {
  id: string;
  name: string;
  unit: string;
  stock: number;
  priceFarmer: number;
  isNegotiable: boolean;
  minNegotiationQty: number | null;
}

export interface NegosiasiClientProps {
  currentUserId: string;
  currentUserRole: Role;
  negotiations: SerializedNegotiation[];
  openProducts: OpenNegotiableProduct[];
  farmerProducts?: FarmerOwnProduct[];
  initialProductId?: string | null;
}

export const NEGOTIATION_STATUS_BADGE: Record<
  SerializedNegotiation["status"],
  { label: string; className: string }
> = {
  OPEN: {
    label: "Menunggu Respons",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  COUNTERED: {
    label: "Tawar-Menawar Berjalan",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  ACCEPTED: {
    label: "Sepakat (Deal)",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  REJECTED: {
    label: "Ditolak",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
  CANCELLED: {
    label: "Dibatalkan",
    className: "bg-stone-100 text-stone-600 border-stone-200",
  },
};
