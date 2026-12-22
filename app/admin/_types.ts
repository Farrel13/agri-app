import { LogSeverity, Role } from "@prisma/client";

export type AdminTab = "USERS" | "ORDERS" | "BENCHMARK" | "PRICE_AUDIT" | "WAF" | "SERVER";

export interface ToastMessage {
  text: string;
  success: boolean;
}

export interface UserItem {
  id: string;
  name: string;
  username: string;
  email?: string | null;
  role: Role;
  createdAt: Date | string;
  _count: {
    products: number;
    ordersAsBuyer: number;
    ordersAsHub: number;
  };
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  status: string;
  finalAmount: number;
  createdAt: Date | string;
  buyer: { id: string; name: string };
  hub: { id: string; name: string };
  payment?: { method: string; status: string } | null;
}

export interface SerializedSystemLog {
  id: string;
  type: "WAF" | "SERVER" | "SECURITY" | "AUTH";
  severity: LogSeverity;
  action: string;
  message: string;
  endpoint?: string | null;
  method?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  userId?: string | null;
  metadata?: unknown;
  createdAt: string;
}

export interface ServerMetricsData {
  server: {
    uptimeSeconds: number;
    nodeVersion: string;
    environment: string;
    platform: string;
    memory: {
      heapUsedMB: number;
      heapTotalMB: number;
      rssMB: number;
    };
  };
  database: {
    status: string;
    latencyMs: number;
    provider: string;
  };
  rateLimiter: {
    backend: string;
    status: string;
  };
  stats: {
    totalWafLogs: number;
    totalServerLogs: number;
    criticalAlerts: number;
    recentWafThreats24h: number;
    activeBlockedIps?: number;
  };
}

export interface SerializedBlockedIp {
  id: string;
  ipAddress: string;
  reason: string;
  source: string;
  actionType?: string | null;
  hitCount: number;
  isActive: boolean;
  expiresAt?: string | null;
  blockedById?: string | null;
  blockedBy?: { name: string; username: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedBenchmarkPrice {
  id: string;
  commodityName: string;
  category: string;
  unit: string;
  priceFarmer: number;
  priceConsumer: number;
  source: string;
  region?: string | null;
  notes?: string | null;
  createdById?: string | null;
  createdBy?: { name: string; username: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStatsSummary {
  totalUsers: number;
  petaniCount: number;
  hubCount: number;
  restaurantCount: number;
  totalOrders: number;
  totalGMV: number;
}

export interface SerializedPriceAuditLog {
  id: string;
  entityType: string;
  entityName: string;
  action: string;
  oldPrice: number | null;
  newPrice: number;
  originPrice: number | null;
  benchmarkPrice: number | null;
  benchmarkSource: string | null;
  deviationPercent: number | null;
  isClearance: boolean;
  reviewStatus: "NORMAL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  reason: string | null;
  proofUrl: string | null;
  actorRole: Role;
  actor: { id: string; name: string; username: string; role: Role };
  productId: string | null;
  menuId: string | null;
  createdAt: string;
}

export interface FlaggedProductItem {
  id: string;
  name: string;
  unit: string;
  stock: number;
  isVerified: boolean;
  priceFarmer: number;
  originPriceFarmer: number | null;
  priceHub: number | null;
  priceReviewStatus: "NORMAL" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  priceDeviationPercent: number | null;
  priceJustification: string | null;
  priceProofUrl: string | null;
  isClearance: boolean;
  sellerName: string;
  sellerRole: "PETANI" | "HUB";
  updatedAt: string;
}

export interface AdminClientProps {
  users: UserItem[];
  orders: OrderItem[];
  stats: AdminStatsSummary;
  initialWafLogs: SerializedSystemLog[];
  initialServerLogs: SerializedSystemLog[];
  initialMetrics: ServerMetricsData;
  initialBenchmarkPrices?: SerializedBenchmarkPrice[];
  initialBlockedIps?: SerializedBlockedIp[];
  initialPriceAuditLogs?: SerializedPriceAuditLog[];
  initialFlaggedProducts?: FlaggedProductItem[];
}
