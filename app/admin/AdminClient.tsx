"use client";

import { useState, useEffect, useTransition, useRef, useId, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  changeUserRoleAction,
  deleteUserAction,
  getLogsAction,
  getServerMetricsAction,
  clearOldLogsAction,
  triggerManualCronCleanupAction,
  simulateWafAttackAction,
  createBenchmarkPriceAction,
  updateBenchmarkPriceAction,
  deleteBenchmarkPriceAction,
  seedStandardBenchmarkPricesAction,
  BenchmarkPriceInput,
} from "./actions";
import { Role, LogSeverity } from "@prisma/client";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";
import { getOrderStatusInfo, getRoleLabel } from "@/lib/formatters";
import { isLoopbackIp, isValidIpAddress, normalizeIpAddress } from "@/lib/waf-ip";
import { runViewTransition } from "@/lib/view-transition";

interface UserItem {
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

interface OrderItem {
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

interface AdminClientProps {
  users: UserItem[];
  orders: OrderItem[];
  stats: {
    totalUsers: number;
    petaniCount: number;
    hubCount: number;
    restaurantCount: number;
    totalOrders: number;
    totalGMV: number;
  };
  initialWafLogs: SerializedSystemLog[];
  initialServerLogs: SerializedSystemLog[];
  initialMetrics: ServerMetricsData;
  initialBenchmarkPrices?: SerializedBenchmarkPrice[];
  initialBlockedIps?: SerializedBlockedIp[];
}

export default function AdminClient({
  users,
  orders,
  stats,
  initialWafLogs,
  initialServerLogs,
  initialMetrics,
  initialBenchmarkPrices = [],
  initialBlockedIps = [],
}: AdminClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"USERS" | "ORDERS" | "BENCHMARK" | "WAF" | "SERVER">("USERS");
  const benchmarkModalTitleId = useId();
  const [userList, setUserList] = useState<UserItem[]>(users);
  const [searchUser, setSearchUser] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [searchOrder, setSearchOrder] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ text: string; success: boolean } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<"CLEAR_LOGS" | "SEED_BENCHMARK" | null>(null);

  // Benchmark Prices State
  const [benchmarkList, setBenchmarkList] = useState<SerializedBenchmarkPrice[]>(initialBenchmarkPrices);
  const [searchBenchmark, setSearchBenchmark] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [isAddingBenchmark, setIsAddingBenchmark] = useState(false);
  const [editingBenchmark, setEditingBenchmark] = useState<SerializedBenchmarkPrice | null>(null);
  const [deleteBenchmarkTarget, setDeleteBenchmarkTarget] = useState<SerializedBenchmarkPrice | null>(null);

  // Form Benchmark Input State
  const [benchCommodity, setBenchCommodity] = useState("");
  const [benchCategory, setBenchCategory] = useState("SAYURAN");
  const [benchUnit, setBenchUnit] = useState("kg");
  const [benchPriceFarmer, setBenchPriceFarmer] = useState("");
  const [benchPriceConsumer, setBenchPriceConsumer] = useState("");
  const [benchSource, setBenchSource] = useState("BPS");
  const [benchRegion, setBenchRegion] = useState("Nasional");
  const [benchNotes, setBenchNotes] = useState("");

  // WAF Logs & Blacklist IP State
  const [wafLogs, setWafLogs] = useState<SerializedSystemLog[]>(initialWafLogs);
  const [wafSeverityFilter, setWafSeverityFilter] = useState<string>("ALL");
  const [wafSearch, setWafSearch] = useState<string>("");
  const [selectedMetaLog, setSelectedMetaLog] = useState<SerializedSystemLog | null>(null);
  const [blockedIps, setBlockedIps] = useState<SerializedBlockedIp[]>(initialBlockedIps);
  const [blockingIpLoading, setBlockingIpLoading] = useState(false);
  const [manualBlockIp, setManualBlockIp] = useState("");
  const [manualBlockReason, setManualBlockReason] = useState("");
  const [manualBlockDuration, setManualBlockDuration] = useState<string>("PERMANENT");
  const [unblockTarget, setUnblockTarget] = useState<{ id?: string; ipAddress: string } | null>(null);
  const metaDialogRef = useRef<HTMLDialogElement>(null);
  const metaDialogBackdropPressRef = useRef(false);
  const metaDialogTitleId = useId();

  const blockedIpSet = useMemo(
    () => new Set(blockedIps.map((item) => normalizeIpAddress(item.ipAddress))),
    [blockedIps]
  );

  // Sinkronkan daftar harga acuan & IP terblokir ketika Server Component di-refresh (pola React 19 tanpa setState-in-effect)
  const [prevInitialBenchmarks, setPrevInitialBenchmarks] = useState(initialBenchmarkPrices);
  if (initialBenchmarkPrices !== prevInitialBenchmarks) {
    setPrevInitialBenchmarks(initialBenchmarkPrices);
    setBenchmarkList(initialBenchmarkPrices);
  }

  const [prevInitialBlockedIps, setPrevInitialBlockedIps] = useState(initialBlockedIps);
  if (initialBlockedIps !== prevInitialBlockedIps) {
    setPrevInitialBlockedIps(initialBlockedIps);
    setBlockedIps(initialBlockedIps);
  }

  // Buka/tutup native <dialog> untuk Inspeksi Rincian Payload Log
  useEffect(() => {
    const dialog = metaDialogRef.current;
    if (!dialog) return;

    if (selectedMetaLog && !dialog.open) {
      dialog.showModal();
    } else if (!selectedMetaLog && dialog.open) {
      dialog.close();
    }
  }, [selectedMetaLog]);

  // Server Logs & Metrics State
  const [serverLogs, setServerLogs] = useState<SerializedSystemLog[]>(initialServerLogs);
  const [serverSearch, setServerSearch] = useState<string>("");
  const [metrics, setMetrics] = useState<ServerMetricsData>(initialMetrics);

  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => setMsg(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [msg]);

  // Format Helper Waktu Indonesia (WIB)
  const formatTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / (24 * 3600));
    const hours = Math.floor((seconds % (24 * 3600)) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (days > 0) return `${days}h ${hours}j ${minutes}m`;
    if (hours > 0) return `${hours}j ${minutes}m ${secs}d`;
    return `${minutes}m ${secs}d`;
  };

  const getSeverityBadge = (severity: LogSeverity) => {
    switch (severity) {
      case "CRITICAL":
        return "bg-rose-100 text-rose-800 border-rose-300 font-bold";
      case "ALERT":
        return "bg-amber-100 text-amber-800 border-amber-300 font-bold";
      case "WARN":
        return "bg-yellow-100 text-yellow-800 border-yellow-300";
      case "INFO":
      default:
        return "bg-blue-50 text-blue-700 border-blue-200";
    }
  };

  // Refresh Daftar Hitam IP WAF
  const fetchBlockedIps = async () => {
    try {
      const res = await fetch("/api/waf/block-ip", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.blockedIps)) {
          setBlockedIps(data.blockedIps as SerializedBlockedIp[]);
        }
      }
    } catch {}
  };

  // Blokir IP melalui endpoint internal /api/waf/block-ip tanpa re-deploy
  const handleBlockIp = async (
    rawIp: string,
    reason?: string,
    actionType?: string,
    durationHours?: number | null
  ) => {
    const cleanIp = normalizeIpAddress(rawIp);
    if (!cleanIp || !isValidIpAddress(cleanIp)) {
      setMsg({ text: "Alamat IP tidak valid untuk diblokir.", success: false });
      return;
    }

    setBlockingIpLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/waf/block-ip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ipAddress: cleanIp,
          reason:
            reason ||
            `Diblokir melalui Inspeksi Log WAF (${actionType || "MANUAL_ADMIN_BLOCK"})`,
          actionType: actionType || "MANUAL_ADMIN_BLOCK",
          durationHours: durationHours ?? null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMsg({ text: data.message, success: true });
        if (data.blockedIp) {
          setBlockedIps((prev) => {
            const exists = prev.some(
              (item) => normalizeIpAddress(item.ipAddress) === cleanIp
            );
            if (exists) {
              return prev.map((item) =>
                normalizeIpAddress(item.ipAddress) === cleanIp
                  ? (data.blockedIp as SerializedBlockedIp)
                  : item
              );
            }
            return [data.blockedIp as SerializedBlockedIp, ...prev];
          });
        } else {
          fetchBlockedIps();
        }
        fetchWafLogs(wafSeverityFilter, wafSearch);
      } else {
        setMsg({
          text: data.message || "Gagal memblokir alamat IP.",
          success: false,
        });
      }
    } catch {
      setMsg({ text: "Terjadi kesalahan jaringan saat memblokir IP.", success: false });
    } finally {
      setBlockingIpLoading(false);
    }
  };

  // Cabut blokir IP melalui endpoint internal /api/waf/block-ip
  const handleUnblockIp = async (target: { id?: string; ipAddress: string }) => {
    setBlockingIpLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/waf/block-ip", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMsg({ text: data.message, success: true });
        const targetNorm = normalizeIpAddress(target.ipAddress);
        setBlockedIps((prev) =>
          prev.filter(
            (item) =>
              item.id !== target.id && normalizeIpAddress(item.ipAddress) !== targetNorm
          )
        );
        fetchWafLogs(wafSeverityFilter, wafSearch);
      } else {
        setMsg({
          text: data.message || "Gagal mencabut blokir alamat IP.",
          success: false,
        });
      }
    } catch {
      setMsg({ text: "Terjadi kesalahan jaringan saat mencabut blokir IP.", success: false });
    } finally {
      setBlockingIpLoading(false);
      setUnblockTarget(null);
    }
  };

  // Submit form blokir IP manual pada panel Blacklist WAF
  const handleManualBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const durationHours =
      manualBlockDuration === "PERMANENT" ? null : Number(manualBlockDuration);
    await handleBlockIp(
      manualBlockIp,
      manualBlockReason.trim() || "Diblokir manual melalui panel Blacklist WAF",
      "MANUAL_ADMIN_BLOCK",
      durationHours
    );
    setManualBlockIp("");
    setManualBlockReason("");
  };

  // Refresh WAF Logs
  const fetchWafLogs = async (severity = wafSeverityFilter, search = wafSearch) => {
    setLoading(true);
    const [res] = await Promise.all([
      getLogsAction({
        type: "WAF",
        severity: severity === "ALL" ? undefined : (severity as LogSeverity),
        search: search || undefined,
        limit: 50,
      }),
      fetchBlockedIps(),
    ]);
    setLoading(false);
    if (res.success && res.logs) {
      setWafLogs(res.logs as SerializedSystemLog[]);
    }
  };

  // Refresh Server Logs & Metrics
  const fetchServerLogsAndMetrics = async (search = serverSearch) => {
    setLoading(true);
    const [logsRes, metricsRes] = await Promise.all([
      getLogsAction({
        type: "ALL",
        search: search || undefined,
        limit: 50,
      }),
      getServerMetricsAction(),
    ]);
    setLoading(false);

    if (logsRes.success && logsRes.logs) {
      // Filter out WAF only if we want purely server/security/auth, or keep all
      setServerLogs(logsRes.logs as SerializedSystemLog[]);
    }
    if (metricsRes.success && metricsRes.metrics) {
      setMetrics(metricsRes.metrics);
    }
  };

  // Handle Simulasi Serangan WAF
  const handleSimulateAttack = (attackType: string) => {
    startTransition(async () => {
      setLoading(true);
      const res = await simulateWafAttackAction(attackType);
      setLoading(false);
      if (res.success) {
        setMsg({ text: res.message, success: true });
        if (res.log) {
          setWafLogs((prev) => [res.log as SerializedSystemLog, ...prev]);
        }
      } else {
        setMsg({ text: res.message, success: false });
      }
    });
  };

  // Handle Manual Cron Cleanup
  const handleManualCron = async () => {
    setLoading(true);
    const res = await triggerManualCronCleanupAction();
    setLoading(false);
    if (res.success) {
      setMsg({ text: res.message, success: true });
      fetchServerLogsAndMetrics();
    } else {
      setMsg({ text: res.message, success: false });
    }
  };

  // Handle Pembersihan Log Lama
  const handleClearOldLogs = async () => {
    setLoading(true);
    const res = await clearOldLogsAction(7);
    setLoading(false);
    setConfirmAction(null);
    if (res.success) {
      setMsg({ text: res.message, success: true });
      fetchWafLogs();
      fetchServerLogsAndMetrics();
    } else {
      setMsg({ text: res.message, success: false });
    }
  };

  // Filtered Users
  const filteredUsers = userList.filter((u) => {
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
    const q = searchUser.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  // Filtered Orders
  const filteredOrders = orders.filter((ord) => {
    if (orderStatusFilter !== "ALL" && ord.status !== orderStatusFilter) return false;
    const q = searchOrder.toLowerCase().trim();
    if (!q) return true;
    return (
      ord.orderNumber.toLowerCase().includes(q) ||
      ord.buyer.name.toLowerCase().includes(q) ||
      ord.hub.name.toLowerCase().includes(q)
    );
  });

  const handleRoleChange = async (userId: string, newRole: Role) => {
    setLoading(true);
    setMsg(null);
    const res = await changeUserRoleAction(userId, newRole);
    setLoading(false);

    if (res.success) {
      setMsg({ text: res.message, success: true });
      setUserList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
    } else {
      setMsg({ text: res.message, success: false });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setLoading(true);
    setMsg(null);
    const res = await deleteUserAction(userId);
    setLoading(false);
    setDeleteTarget(null);

    if (res.success) {
      setMsg({ text: res.message, success: true });
      setUserList((prev) => prev.filter((u) => u.id !== userId));
    } else {
      setMsg({ text: res.message, success: false });
    }
  };

  const resetBenchmarkForm = () => {
    setBenchCommodity("");
    setBenchCategory("SAYURAN");
    setBenchUnit("kg");
    setBenchPriceFarmer("");
    setBenchPriceConsumer("");
    setBenchSource("BPS");
    setBenchRegion("Nasional");
    setBenchNotes("");
    setEditingBenchmark(null);
  };

  const openAddBenchmarkModal = () => {
    resetBenchmarkForm();
    setIsAddingBenchmark(true);
  };

  const openEditBenchmarkModal = (b: SerializedBenchmarkPrice) => {
    setEditingBenchmark(b);
    setBenchCommodity(b.commodityName);
    setBenchCategory(b.category);
    setBenchUnit(b.unit);
    setBenchPriceFarmer(b.priceFarmer.toString());
    setBenchPriceConsumer(b.priceConsumer.toString());
    setBenchSource(b.source);
    setBenchRegion(b.region || "Nasional");
    setBenchNotes(b.notes || "");
    setIsAddingBenchmark(true);
  };

  const handleSaveBenchmark = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMsg(null);

      const payload: BenchmarkPriceInput = {
        commodityName: benchCommodity,
        category: benchCategory,
        unit: benchUnit,
        priceFarmer: Number(benchPriceFarmer),
        priceConsumer: Number(benchPriceConsumer),
        source: benchSource,
        region: benchRegion,
        notes: benchNotes,
      };

      let res;
      if (editingBenchmark) {
        res = await updateBenchmarkPriceAction(editingBenchmark.id, payload);
      } else {
        res = await createBenchmarkPriceAction(payload);
      }

      if (res.success) {
        setMsg({ text: res.message, success: true });
        setIsAddingBenchmark(false);
        resetBenchmarkForm();
        router.refresh();
      } else {
        setMsg({ text: res.message, success: false });
      }
    } catch {
      setMsg({ text: "Terjadi kesalahan saat menyimpan harga acuan.", success: false });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBenchmark = async (id: string) => {
    try {
      setLoading(true);
      const res = await deleteBenchmarkPriceAction(id);
      if (res.success) {
        setMsg({ text: res.message, success: true });
        setBenchmarkList((prev) => prev.filter((b) => b.id !== id));
      } else {
        setMsg({ text: res.message, success: false });
      }
    } catch {
      setMsg({ text: "Gagal menghapus harga acuan.", success: false });
    } finally {
      setLoading(false);
      setDeleteBenchmarkTarget(null);
    }
  };

  const handleSeedStandard = async () => {
    try {
      setLoading(true);
      setMsg(null);
      const res = await seedStandardBenchmarkPricesAction();
      if (res.success) {
        setMsg({ text: res.message, success: true });
        setConfirmAction(null);
        router.refresh();
      } else {
        setMsg({ text: res.message, success: false });
      }
    } catch {
      setMsg({ text: "Gagal memuat preset acuan.", success: false });
    } finally {
      setLoading(false);
      setConfirmAction(null);
    }
  };

  // Filtered Benchmark Prices
  const filteredBenchmarks = benchmarkList.filter((b) => {
    const q = searchBenchmark.toLowerCase().trim();
    const matchQuery =
      !q ||
      b.commodityName.toLowerCase().includes(q) ||
      (b.notes && b.notes.toLowerCase().includes(q));
    const matchSource = sourceFilter === "ALL" || b.source === sourceFilter;
    const matchCategory = categoryFilter === "ALL" || b.category === categoryFilter;
    return matchQuery && matchSource && matchCategory;
  });

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            Admin Dashboard & Keamanan
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manajemen pengguna, audit pesanan, pengawasan firewall (WAF), dan diagnostik kesehatan server.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-lime-50 text-[#143628] border border-lime-300">
            <span className="w-2 h-2 rounded-full bg-[#84cc16] animate-pulse"></span>
            WAF & Server Online
          </span>
        </div>
      </div>

      {msg && (
        <div
          className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] animate-in fade-in duration-150 ${
            msg.success
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{msg.text}</span>
          <button
            type="button"
            onClick={() => setMsg(null)}
            className="opacity-80 hover:opacity-100 p-1 text-xs font-bold cursor-pointer"
            title="Tutup"
          >
            ✕
          </button>
        </div>
      )}

      {/* Ringkasan Statistik Ekosistem */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-medium text-gray-500 block">Total Pengguna</span>
          <p className="text-lg font-bold text-gray-900 mt-1">{stats.totalUsers}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-medium text-gray-500 block">Petani Terdaftar</span>
          <p className="text-lg font-bold text-gray-900 mt-1">{stats.petaniCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-medium text-gray-500 block">Toko Hub Aktif</span>
          <p className="text-lg font-bold text-gray-900 mt-1">{stats.hubCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-medium text-gray-500 block">Restoran Mitra</span>
          <p className="text-lg font-bold text-gray-900 mt-1">{stats.restaurantCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-200 border-l-4 border-l-[#84cc16] col-span-2 lg:col-span-1 shadow-2xs">
          <span className="text-xs font-medium text-gray-500 block">Perputaran GMV</span>
          <p className="text-base font-bold text-[#143628] mt-1">
            Rp {stats.totalGMV.toLocaleString("id-ID")}
          </p>
        </div>
      </div>

      {/* Navigasi Tab */}
      <div className="scroll-fade-x flex gap-2 border-b border-gray-200 overflow-x-auto">
        <button
          onClick={() => runViewTransition(() => setActiveTab("USERS"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === "USERS"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Manajemen Pengguna ({userList.length})
        </button>
        <button
          onClick={() => runViewTransition(() => setActiveTab("ORDERS"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === "ORDERS"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Pengawasan Transaksi ({orders.length})
        </button>
        <button
          onClick={() => runViewTransition(() => setActiveTab("BENCHMARK"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "BENCHMARK"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <span> Harga Acuan Pemerintah (BPS/Bapanas)</span>
          <span className="px-1.5 py-0.2 rounded-full bg-lime-100 text-[#143628] text-[10px] font-bold">
            {benchmarkList.length}
          </span>
        </button>
        <button
          onClick={() => {
            runViewTransition(() => setActiveTab("WAF"));
            fetchWafLogs();
          }}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "WAF"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <span> Log Aktivitas WAF</span>
          <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
            {metrics.stats.totalWafLogs}
          </span>
        </button>
        <button
          onClick={() => {
            runViewTransition(() => setActiveTab("SERVER"));
            fetchServerLogsAndMetrics();
          }}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "SERVER"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <span> Log Aktivitas Server & Sistem</span>
          <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 text-[10px] font-semibold">
            {metrics.stats.totalServerLogs}
          </span>
        </button>
      </div>

      {/* ========================================================
          TAB 1: MANAJEMEN PENGGUNA
         ======================================================== */}
      {activeTab === "USERS" && (
        <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
            <input
              type="text"
              placeholder="Cari user (nama, username, email)..."
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              className="w-full sm:max-w-sm border border-gray-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
            />

            <select
              aria-label="Filter Role Pengguna"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold text-gray-700 bg-white outline-none focus:border-[#143628] cursor-pointer"
            >
              <option value="ALL">Semua Peran ({userList.length})</option>
              <option value="PETANI">Petani</option>
              <option value="HUB">Toko Hub</option>
              <option value="RESTAURANT">Restoran</option>
              <option value="PEMBELI">Pembeli Restoran</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>

          <div className="scroll-fade-x cv-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-gray-500 border-b border-gray-200 text-xs font-semibold">
                <tr>
                  <th className="p-3">Nama Lengkap</th>
                  <th className="p-3">Username / Email</th>
                  <th className="p-3">Role Saat Ini</th>
                  <th className="p-3 text-center">Aktivitas</th>
                  <th className="p-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 transition">
                    <td className="p-3 font-semibold text-gray-800">{u.name}</td>
                    <td className="p-3 text-gray-500">
                      <div>@{u.username}</div>
                      <div className="text-xs text-gray-400">{u.email || "-"}</div>
                    </td>
                    <td className="p-3">
                      <select
                        value={u.role}
                        disabled={loading}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as Role)}
                        className="text-xs font-semibold rounded-xl px-2.5 py-1.5 border border-gray-300 outline-none bg-white text-gray-700 focus:border-[#143628] cursor-pointer"
                      >
                        <option value="PETANI">{getRoleLabel("PETANI")}</option>
                        <option value="HUB">{getRoleLabel("HUB")}</option>
                        <option value="RESTAURANT">{getRoleLabel("RESTAURANT")}</option>
                        <option value="PEMBELI">{getRoleLabel("PEMBELI")}</option>
                        <option value="ADMIN">{getRoleLabel("ADMIN")}</option>
                      </select>
                    </td>
                    <td className="p-3 text-center text-xs text-gray-500">
                      {u.role === "PETANI" && `${u._count.products} Panen`}
                      {u.role === "HUB" && `${u._count.ordersAsHub} Pesanan Masuk`}
                      {u.role === "RESTAURANT" && `${u._count.ordersAsBuyer} Pesanan Dibuat`}
                      {u.role === "PEMBELI" && `Pembeli Makanan`}
                      {u.role === "ADMIN" && `Administrator`}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => setDeleteTarget({ id: u.id, name: u.name })}
                        disabled={loading}
                        className="text-rose-600 hover:text-rose-700 font-semibold text-xs border border-rose-200 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition bg-white cursor-pointer"
                      >
                        Hapus Akun
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: PENGAWASAN TRANSAKSI
         ======================================================== */}
      {activeTab === "ORDERS" && (
        <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
            <input
              type="text"
              placeholder="Cari no. pesanan, restoran, atau toko hub..."
              value={searchOrder}
              onChange={(e) => setSearchOrder(e.target.value)}
              className="w-full sm:max-w-sm border border-gray-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
            />

            <select
              aria-label="Filter Status Transaksi"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold text-gray-700 bg-white outline-none focus:border-[#143628] cursor-pointer"
            >
              <option value="ALL">Semua Status ({orders.length})</option>
              <option value="MENUNGGU_PEMBAYARAN">Menunggu Pembayaran</option>
              <option value="DIPROSES_HUB">Diproses Hub</option>
              <option value="DIKIRIM">Dalam Pengiriman</option>
              <option value="SELESAI">Selesai</option>
              <option value="DIBATALKAN">Dibatalkan</option>
            </select>
          </div>

          <div className="scroll-fade-x cv-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-gray-500 border-b border-gray-200 text-xs font-semibold">
                <tr>
                  <th className="p-3">No. Pesanan</th>
                  <th className="p-3">Pembeli (Resto)</th>
                  <th className="p-3">Pemasok (Hub)</th>
                  <th className="p-3">Metode Bayar</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Nilai Transaksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400">
                      Tidak ada transaksi yang sesuai dengan pencarian atau filter.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                    const statusInfo = getOrderStatusInfo(ord.status);
                    return (
                      <tr key={ord.id} className="hover:bg-gray-50 transition">
                        <td className="p-3 font-mono font-semibold text-gray-900">#{ord.orderNumber}</td>
                        <td className="p-3 font-medium text-gray-800">{ord.buyer.name}</td>
                        <td className="p-3 font-medium text-gray-800">{ord.hub.name}</td>
                        <td className="p-3 text-gray-500 font-mono">
                          {ord.payment?.method || "-"} ({ord.payment?.status || "PENDING"})
                        </td>
                        <td className="p-3">
                          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${statusInfo.badgeClass}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-gray-900">
                          Rp {ord.finalAmount.toLocaleString("id-ID")}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: HARGA ACUAN PEMERINTAH (BPS / BAPANAS / KEMENDAG)
         ======================================================== */}
      {activeTab === "BENCHMARK" && (
        <div className="space-y-4">
          {/* Header & Deskripsi */}
          <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span> Pusat Harga Acuan Pangan Pemerintah</span>
                <span className="text-xs bg-lime-100 text-[#143628] font-bold px-2.5 py-0.5 rounded-full">
                  Acuan Resmi
                </span>
              </h2>
              {/* <p className="text-xs text-gray-500 mt-1 max-w-2xl leading-relaxed">
                Data harga resmi dari Badan Pusat Statistik (BPS), Badan Pangan Nasional (Bapanas), dan Kemendag. Digunakan sebagai batas referensi jual-beli adil dari Petani ke Toko Hub, dan perlindungan harga wajar bagi Restoran / Warung makan agar tidak ada manipulasi harga.
              </p> */}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction("SEED_BENCHMARK")}
                disabled={loading}
                className="px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Muat 13 komoditas pangan pokok nasional dari BPS & Bapanas secara instan"
              >
                <span> Muat Acuan BPS/Bapanas Standar</span>
              </button>
              <button
                type="button"
                onClick={openAddBenchmarkModal}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg transition shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>+ Tambah Harga Acuan</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-lg border border-gray-200 shadow-2xs">
              <span className="text-xs font-medium text-gray-500 block">Total Komoditas Terdaftar</span>
              <p className="text-xl font-bold text-gray-900 mt-1">{benchmarkList.length} Komoditas</p>
              <span className="text-[11px] text-gray-400">Dalam basis data acuan</span>
            </div>
            <div className="bg-white p-3.5 rounded-lg border border-gray-200 shadow-2xs">
              <span className="text-xs font-medium text-gray-500 block">Sumber Bapanas (HAP)</span>
              <p className="text-xl font-bold text-[#143628] mt-1">
                {benchmarkList.filter((b) => b.source === "BAPANAS").length} Komoditas
              </p>
              <span className="text-[11px] text-gray-400">Badan Pangan Nasional</span>
            </div>
            <div className="bg-white p-3.5 rounded-lg border border-gray-200 shadow-2xs">
              <span className="text-xs font-medium text-gray-500 block">Sumber BPS (Statistik)</span>
              <p className="text-xl font-bold text-blue-700 mt-1">
                {benchmarkList.filter((b) => b.source === "BPS").length} Komoditas
              </p>
              <span className="text-[11px] text-gray-400">Survei Produsen & Konsumen</span>
            </div>
            <div className="bg-white p-3.5 rounded-lg border border-gray-200 shadow-2xs">
              <span className="text-xs font-medium text-gray-500 block">Kemendag & Pemda (HET)</span>
              <p className="text-xl font-bold text-purple-700 mt-1">
                {benchmarkList.filter((b) => b.source === "KEMENDAG" || b.source === "DINAS_KETAHANAN_PANGAN").length} Komoditas
              </p>
              <span className="text-[11px] text-gray-400">Kementerian & Dinas Pangan</span>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Cari komoditas atau catatan acuan (cth: Cabai, Beras, BPS)..."
                value={searchBenchmark}
                onChange={(e) => setSearchBenchmark(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="border border-gray-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
              >
                <option value="ALL">Semua Lembaga Sumber</option>
                <option value="BAPANAS">Bapanas</option>
                <option value="BPS">BPS</option>
                <option value="KEMENDAG">Kemendag</option>
                <option value="DINAS_KETAHANAN_PANGAN">Dinas Ketahanan Pangan</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="border border-gray-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="SEMBAKO">Sembako</option>
                <option value="SAYURAN">Sayuran</option>
                <option value="BUMBU">Bumbu</option>
                <option value="BUAH">Buah</option>
                <option value="DAGING_UNGGAS">Daging & Unggas</option>
                <option value="LAINNYA">Lainnya</option>
              </select>
            </div>
          </div>

          {/* Table Data */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-2xs">
            {filteredBenchmarks.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-xs space-y-2">
                <p className="font-semibold text-gray-700">Belum ada data harga acuan pemerintah yang sesuai filter.</p>
                <p className="text-gray-400">Klik &quot; Muat Acuan BPS/Bapanas Standar&quot; untuk memasukkan 13 bahan pangan pokok nasional otomatis, atau klik &quot;+ Tambah Harga Acuan&quot;.</p>
                <button
                  type="button"
                  onClick={() => setConfirmAction("SEED_BENCHMARK")}
                  className="mt-3 px-3 py-1.5 bg-[#143628] text-white text-xs font-semibold rounded-lg hover:bg-[#0e271d] cursor-pointer"
                >
                  Muat Sekarang
                </button>
              </div>
            ) : (
              <div className="scroll-fade-x cv-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-700">
                    <tr>
                      <th className="p-3 font-semibold">Komoditas & Kategori</th>
                      <th className="p-3 font-semibold">Lembaga Sumber</th>
                      <th className="p-3 font-semibold text-right">Acuan Petani (Beli Hub)</th>
                      <th className="p-3 font-semibold text-right">Acuan Konsumen (HET Resto)</th>
                      <th className="p-3 font-semibold text-center">Margin Wajar</th>
                      <th className="p-3 font-semibold">Wilayah & Dasar Regulasi</th>
                      <th className="p-3 font-semibold text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredBenchmarks.map((item) => {
                      const marginRp = item.priceConsumer - item.priceFarmer;
                      const marginPct = item.priceFarmer > 0 ? Math.round((marginRp / item.priceFarmer) * 100) : 0;
                      return (
                        <tr key={item.id} className="hover:bg-gray-50/50 transition">
                          <td className="p-3">
                            <div className="font-bold text-gray-900 text-xs">{item.commodityName}</div>
                            <span className="text-[10px] text-gray-500 font-medium bg-gray-100 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                              {item.category} • Satuan: {item.unit}
                            </span>
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.source === "BAPANAS"
                                  ? "bg-lime-100 text-[#143628] border border-lime-300"
                                  : item.source === "BPS"
                                  ? "bg-blue-100 text-blue-800 border border-blue-200"
                                  : item.source === "KEMENDAG"
                                  ? "bg-purple-100 text-purple-800 border border-purple-200"
                                  : "bg-amber-100 text-amber-800 border border-amber-200"
                              }`}
                            >
                              {item.source}
                            </span>
                            <div className="text-[10px] text-gray-400 mt-0.5">{item.region || "Nasional"}</div>
                          </td>
                          <td className="p-3 text-right">
                            <div className="font-bold text-[#143628]">
                              Rp {item.priceFarmer.toLocaleString("id-ID")}
                            </div>
                            <div className="text-[10px] text-gray-400">per {item.unit}</div>
                          </td>
                          <td className="p-3 text-right">
                            <div className="font-bold text-gray-900">
                              Rp {item.priceConsumer.toLocaleString("id-ID")}
                            </div>
                            <div className="text-[10px] text-gray-400">per {item.unit}</div>
                          </td>
                          <td className="p-3 text-center">
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                              +Rp {marginRp.toLocaleString("id-ID")} (+{marginPct}%)
                            </span>
                          </td>
                          <td className="p-3 max-w-55">
                            <div className="text-[11px] text-gray-600 truncate" title={item.notes || "-"}>
                              {item.notes || "-"}
                            </div>
                            <div className="text-[10px] text-gray-400 mt-0.5">
                              Update: {new Date(item.updatedAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditBenchmarkModal(item)}
                                className="px-2 py-1 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition cursor-pointer"
                                title="Ubah harga acuan"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteBenchmarkTarget(item)}
                                className="px-2 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded transition cursor-pointer"
                                title="Hapus acuan"
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: LOG AKTIVITAS WAF (FIREWALL KEAMANAN)
         ======================================================== */}
      {activeTab === "WAF" && (
        <div className="space-y-4">
          {/* Kartu Status Proteksi WAF */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Total Ancaman WAF Dicegah</span>
              <p className="text-xl font-bold text-rose-600 mt-1">{metrics.stats.totalWafLogs}</p>
              <span className="text-[11px] text-gray-400">24 jam terakhir: {metrics.stats.recentWafThreats24h} event</span>
            </div>
            <div className="bg-white p-3.5 rounded-md border border-gray-200 border-l-4 border-l-rose-600">
              <span className="text-xs font-medium text-gray-500 block">IP Diblokir</span>
              <p className="text-xl font-bold text-rose-700 mt-1">{blockedIps.length} IP</p>
              <span className="text-[11px] text-gray-400">
                Pre-check aktif di tahap awal Edge WAF
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Status Mesin WAF & Auto-Ban</span>
              <div className="flex items-center gap-1.5 mt-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#84cc16] animate-pulse"></span>
                <span className="text-xs font-bold text-[#143628]">PRE-CHECK + AUTO-BAN AKTIF</span>
              </div>
              <span className="text-[11px] text-gray-400">Header IP Vercel: x-real-ip</span>
            </div>
            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Aturan Auto-Ban Kritis</span>
              <p className="text-xs font-semibold text-gray-800 mt-1">
                ≥ 3x UNAUTHORIZED_ADMIN_ACCESS / CRITICAL (5 mnt)
              </p>
              <span className="text-[11px] text-[#143628] font-semibold">Otomatis blokir 24 jam + OWASP Top 10</span>
            </div>
          </div>

          {/* Panel Manajemen Daftar Hitam IP (Blacklist WAF & Auto-Ban) */}
          <div className="bg-white rounded-md border border-gray-200 p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-gray-900 flex items-center gap-2">
                  <span>Daftar Hitam IP WAF (Pre-check Blacklist)</span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                    {blockedIps.length} Aktif
                  </span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Setiap request diperiksa pada tahap awal WAF berdasarkan header Vercel (<code className="font-mono text-[10px] bg-gray-100 px-1 rounded">x-real-ip</code> / indeks pertama <code className="font-mono text-[10px] bg-gray-100 px-1 rounded">x-forwarded-for</code>) sebelum inspeksi payload maupun otorisasi.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchBlockedIps}
                disabled={blockingIpLoading}
                className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition cursor-pointer self-start md:self-auto"
              >
                Refresh Blacklist
              </button>
            </div>

            {/* Form Blokir IP Manual Instan */}
            <form
              onSubmit={handleManualBlockSubmit}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 bg-rose-50/40 border border-rose-100 p-3 rounded-md"
            >
              <input
                type="text"
                required
                placeholder="Alamat IP (cth: 103.53.20.241)"
                value={manualBlockIp}
                onChange={(e) => setManualBlockIp(e.target.value)}
                className="md:col-span-3 border border-gray-300 bg-white rounded-md px-3 py-1.5 text-xs font-mono outline-none focus:border-rose-600"
              />
              <input
                type="text"
                placeholder="Alasan blokir (opsional)..."
                value={manualBlockReason}
                onChange={(e) => setManualBlockReason(e.target.value)}
                className="md:col-span-5 border border-gray-300 bg-white rounded-md px-3 py-1.5 text-xs outline-none focus:border-rose-600"
              />
              <select
                aria-label="Durasi Blokir IP"
                value={manualBlockDuration}
                onChange={(e) => setManualBlockDuration(e.target.value)}
                className="md:col-span-2 border border-gray-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none focus:border-rose-600 cursor-pointer"
              >
                <option value="PERMANENT">Permanen</option>
                <option value="1">1 Jam</option>
                <option value="24">24 Jam</option>
                <option value="168">7 Hari</option>
              </select>
              <button
                type="submit"
                disabled={blockingIpLoading}
                className="md:col-span-2 px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-md transition cursor-pointer disabled:opacity-50"
              >
                {blockingIpLoading ? "Memblokir..." : "+ Blokir IP"}
              </button>
            </form>

            {/* Tabel IP Terblokir */}
            <div className="scroll-fade-x cv-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-gray-500 border-b border-gray-200 font-medium">
                  <tr>
                    <th className="p-2.5">Alamat IP</th>
                    <th className="p-2.5">Sumber</th>
                    <th className="p-2.5">Pemicu & Alasan</th>
                    <th className="p-2.5 text-center">Hit Diblokir</th>
                    <th className="p-2.5">Berlaku Hingga</th>
                    <th className="p-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {blockedIps.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-5 text-center text-gray-400">
                        Belum ada IP yang masuk daftar hitam WAF. Anda dapat memblokir IP secara manual di atas atau langsung dari modal Inspeksi Payload Log.
                      </td>
                    </tr>
                  ) : (
                    blockedIps.map((item) => (
                      <tr key={item.id} className="hover:bg-rose-50/30 transition">
                        <td className="p-2.5 font-mono font-bold text-rose-700 whitespace-nowrap">
                          {item.ipAddress}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              item.source === "AUTO_BAN"
                                ? "bg-amber-100 text-amber-800 border-amber-300"
                                : "bg-rose-100 text-rose-800 border-rose-300"
                            }`}
                          >
                            {item.source === "AUTO_BAN" ? "AUTO-BAN" : "MANUAL"}
                          </span>
                        </td>
                        <td className="p-2.5 text-gray-700">
                          <div className="font-medium text-gray-900">{item.reason}</div>
                          <div className="text-[10px] text-gray-400 font-mono">
                            {item.actionType || "MANUAL_ADMIN_BLOCK"}
                            {item.blockedBy?.username ? ` • oleh @${item.blockedBy.username}` : ""}
                          </div>
                        </td>
                        <td className="p-2.5 text-center font-mono font-semibold text-gray-700">
                          {item.hitCount}x
                        </td>
                        <td className="p-2.5 text-[11px] text-gray-600 whitespace-nowrap">
                          {item.expiresAt ? formatTime(item.expiresAt) : (
                            <span className="font-semibold text-rose-700">Permanen</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setUnblockTarget({ id: item.id, ipAddress: item.ipAddress })
                            }
                            disabled={blockingIpLoading}
                            className="px-2.5 py-1 text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-md transition cursor-pointer disabled:opacity-50"
                          >
                            Buka Blokir
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Panel Simulator Pengujian WAF (Demo Skripsi / Sidang TA) */}
          <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-md space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span> Simulator Pengujian Pertahanan WAF</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px]">
                    Mode Pengujian / Evaluasi TA
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Uji respon dan pencatatan WAF secara langsung terhadap skenario serangan keamanan umum.
                </p>
              </div>
              <span className="text-[11px] text-slate-400">Klik tombol untuk memicu simulasi:</span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSimulateAttack("SQLI")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-rose-700 border border-rose-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji Injeksi SQL (UNION SELECT)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("XSS")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-amber-700 border border-amber-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji XSS Payload (&lt;script&gt;)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("PATH_TRAVERSAL")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-purple-700 border border-purple-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji Path Traversal (../../etc/passwd)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("RATE_LIMIT")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-orange-700 border border-orange-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji Rate Limit (Flood 15 Req)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("MAGIC_BYTES")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji Magic Bytes (Polyglot Fake JPG)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("SSRF")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-red-700 border border-red-200 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji SSRF (Cloud Metadata IP)
              </button>
              <button
                type="button"
                onClick={() => handleSimulateAttack("UNAUTHORIZED_ADMIN")}
                disabled={loading || isPending}
                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 text-rose-800 border border-rose-300 rounded-md transition shadow-sm cursor-pointer"
              >
                 Uji Akses Admin Ilegal (UNAUTHORIZED_ADMIN_ACCESS)
              </button>
            </div>
          </div>

          {/* Kontrol Filter & Pencarian Log WAF */}
          <div className="bg-white rounded-md border border-gray-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  placeholder="Cari IP, aksi, endpoint, atau pesan..."
                  value={wafSearch}
                  onChange={(e) => setWafSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      fetchWafLogs(wafSeverityFilter, wafSearch);
                    }
                  }}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#143628] w-full sm:w-64"
                />

                <select
                  value={wafSeverityFilter}
                  onChange={(e) => {
                    setWafSeverityFilter(e.target.value);
                    fetchWafLogs(e.target.value, wafSearch);
                  }}
                  className="border border-gray-300 rounded-md px-2.5 py-1.5 text-xs outline-none bg-white text-gray-700 focus:border-[#143628] cursor-pointer"
                >
                  <option value="ALL">Semua Severity</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="ALERT">ALERT</option>
                  <option value="WARN">WARN</option>
                  <option value="INFO">INFO</option>
                </select>

                <button
                  type="button"
                  onClick={() => fetchWafLogs(wafSeverityFilter, wafSearch)}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition cursor-pointer"
                >
                  Cari / Refresh
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction("CLEAR_LOGS")}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-xl transition bg-white cursor-pointer"
                >
                  Bersihkan Log (&gt;7 Hari)
                </button>
              </div>
            </div>

            {/* Tabel Log WAF */}
            <div className="scroll-fade-x cv-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-gray-500 border-b border-gray-200 font-medium">
                  <tr>
                    <th className="p-3 w-36">Waktu Kejadian (WIB)</th>
                    <th className="p-3 w-24">Severity</th>
                    <th className="p-3 w-48">Aksi / Tipe Serangan</th>
                    <th className="p-3 w-40">Client IP / Method</th>
                    <th className="p-3">Deskripsi Ancaman & Target</th>
                    <th className="p-3 text-right w-24">Inspeksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {wafLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-gray-400">
                        Belum ada aktivitas WAF yang tercatat atau cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    wafLogs.map((log) => {
                      const cleanLogIp = normalizeIpAddress(log.ipAddress);
                      const isIpBlocked = Boolean(cleanLogIp && blockedIpSet.has(cleanLogIp));
                      const hasInspectableData =
                        Boolean(log.ipAddress) ||
                        Boolean(log.endpoint) ||
                        Boolean(log.metadata && Object.keys(log.metadata as object).length > 0);
                      return (
                      <tr key={log.id} className="hover:bg-slate-50 transition">
                        <td className="p-3 text-gray-500 font-mono text-[11px] whitespace-nowrap">
                          {formatTime(log.createdAt)}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] border ${getSeverityBadge(
                              log.severity
                            )}`}
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="p-3 font-mono font-medium text-gray-900 text-[11px]">
                          {log.action}
                        </td>
                        <td className="p-3 text-gray-600 font-mono text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{log.ipAddress || "127.0.0.1"}</span>
                            {isIpBlocked && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-bold">
                                DIBLOKIR
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-gray-400">{log.method || "HTTP"}</div>
                        </td>
                        <td className="p-3 text-gray-700">
                          <div className="font-medium text-gray-900">{log.message}</div>
                          {log.endpoint && (
                            <div className="text-[11px] text-gray-400 font-mono truncate max-w-md">
                              Endpoint: {log.endpoint}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {hasInspectableData ? (
                            <button
                              type="button"
                              onClick={() => setSelectedMetaLog(log)}
                              className="text-[#143628] hover:text-[#0e271d] font-semibold text-[11px] underline cursor-pointer"
                            >
                              Detail Payload
                            </button>
                          ) : (
                            <span className="text-gray-300 text-[11px]">-</span>
                          )}
                        </td>
                      </tr>
                    );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 4: LOG AKTIVITAS SERVER & KESEHATAN SISTEM
         ======================================================== */}
      {activeTab === "SERVER" && (
        <div className="space-y-4">
          {/* Status Server & Diagnostic Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Status Runtime Server</span>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#84cc16]"></span>
                <span className="text-sm font-bold text-gray-900">
                  {metrics.server.environment.toUpperCase()}
                </span>
              </div>
              <span className="text-[11px] text-gray-400">
                Uptime: {formatUptime(metrics.server.uptimeSeconds)} ({metrics.server.platform})
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Basis Data PostgreSQL</span>
              <div className="flex items-center justify-between mt-1">
                <span className="text-sm font-bold text-[#143628]">
                  {metrics.database.status}
                </span>
                <span className="text-xs font-mono bg-lime-50 text-[#143628] px-2 py-0.5 rounded border border-lime-200 font-bold">
                  {metrics.database.latencyMs} ms
                </span>
              </div>
              <span className="text-[11px] text-gray-400">{metrics.database.provider}</span>
            </div>

            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Rate Limiter & Cache</span>
              <p className="text-xs font-bold text-gray-800 mt-1">
                {metrics.rateLimiter.backend}
              </p>
              <span className="text-[11px] text-[#143628] font-semibold">
                Status: {metrics.rateLimiter.status}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-md border border-gray-200">
              <span className="text-xs font-medium text-gray-500 block">Konsumsi Memori Node</span>
              <p className="text-sm font-bold text-gray-900 mt-1">
                {metrics.server.memory.heapUsedMB} MB / {metrics.server.memory.heapTotalMB} MB
              </p>
              <span className="text-[11px] text-gray-400">
                RSS: {metrics.server.memory.rssMB} MB ({metrics.server.nodeVersion})
              </span>
            </div>
          </div>

          {/* Quick Actions Operasional Server */}
          <div className="bg-white rounded-md border border-gray-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-gray-900">Operasional & Pemeliharaan Server</h3>
                <p className="text-[11px] text-gray-500">
                  Jalankan tugas pembersihan berkala latar belakang (Cron) atau periksa log audit administratif.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualCron}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-medium bg-[#143628] hover:bg-[#0e271d] text-white rounded-md transition shadow-sm cursor-pointer"
                >
                   Jalankan Cron Cleanup Manual
                </button>
                <button
                  type="button"
                  onClick={() => fetchServerLogsAndMetrics()}
                  disabled={loading}
                  className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition cursor-pointer"
                >
                   Refresh Metrik
                </button>
              </div>
            </div>

            {/* Filter Log Server */}
            <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
              <input
                type="text"
                placeholder="Cari log server (aksi, pesan, endpoint)..."
                value={serverSearch}
                onChange={(e) => setServerSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    fetchServerLogsAndMetrics(serverSearch);
                  }
                }}
                className="border border-gray-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#143628] w-full max-w-sm"
              />
              <button
                type="button"
                onClick={() => fetchServerLogsAndMetrics(serverSearch)}
                disabled={loading}
                className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition cursor-pointer"
              >
                Cari
              </button>
            </div>

            {/* Tabel Log Server & Audit */}
            <div className="scroll-fade-x cv-auto overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead className="text-gray-500 border-b border-gray-200 font-medium">
                  <tr>
                    <th className="p-3 w-36">Waktu (WIB)</th>
                    <th className="p-3 w-20">Kategori</th>
                    <th className="p-3 w-24">Severity</th>
                    <th className="p-3 w-48">Aksi Sistem</th>
                    <th className="p-3">Pesan Log & Rincian</th>
                    <th className="p-3 text-right w-24">Inspeksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {serverLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-gray-400">
                        Belum ada aktivitas server tercatat.
                      </td>
                    </tr>
                  ) : (
                    serverLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 transition">
                        <td className="p-3 text-gray-500 font-mono text-[11px] whitespace-nowrap">
                          {formatTime(log.createdAt)}
                        </td>
                        <td className="p-3 font-semibold text-gray-700 text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              log.type === "WAF"
                                ? "bg-rose-50 text-rose-700"
                                : log.type === "AUTH"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {log.type}
                          </span>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] border ${getSeverityBadge(
                              log.severity
                            )}`}
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="p-3 font-mono font-medium text-gray-900 text-[11px]">
                          {log.action}
                        </td>
                        <td className="p-3 text-gray-700">
                          <div className="font-medium text-gray-900">{log.message}</div>
                          {log.endpoint && (
                            <div className="text-[11px] text-gray-400 font-mono truncate max-w-md">
                              Endpoint: {log.endpoint}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {log.metadata && Object.keys(log.metadata as object).length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSelectedMetaLog(log)}
                              className="text-[#143628] hover:text-[#0e271d] font-semibold text-[11px] underline cursor-pointer"
                            >
                              Metadata
                            </button>
                          ) : (
                            <span className="text-gray-300 text-[11px]">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Metadata Log / Payload Inspector (Native <dialog> + Tombol Blokir IP) */}
      <dialog
        ref={metaDialogRef}
        aria-labelledby={metaDialogTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onCancel={(e) => {
          e.preventDefault();
          setSelectedMetaLog(null);
        }}
        onPointerDown={(e) => {
          const dialog = metaDialogRef.current;
          if (!dialog) return;
          const r = dialog.getBoundingClientRect();
          metaDialogBackdropPressRef.current =
            e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        }}
        onPointerUp={(e) => {
          const dialog = metaDialogRef.current;
          if (!dialog || !metaDialogBackdropPressRef.current) return;
          metaDialogBackdropPressRef.current = false;
          const r = dialog.getBoundingClientRect();
          const isOutside =
            e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
          if (isOutside) {
            setSelectedMetaLog(null);
          }
        }}
        className="m-auto bg-white rounded-lg border border-gray-200 max-w-xl w-[calc(100%-2rem)] p-0 shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-[1px] fixed inset-0"
      >
        {selectedMetaLog && (() => {
          const cleanModalIp = normalizeIpAddress(selectedMetaLog.ipAddress);
          const canBlockModalIp = Boolean(
            cleanModalIp && isValidIpAddress(cleanModalIp) && !isLoopbackIp(cleanModalIp)
          );
          const isModalIpBlocked = Boolean(cleanModalIp && blockedIpSet.has(cleanModalIp));

          return (
          <div className="p-4 space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <div>
                <h1
                  id={metaDialogTitleId}
                  className="text-sm font-bold text-gray-900 flex items-center gap-2"
                >
                  <span>Inspeksi Rincian Payload Log</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] border ${getSeverityBadge(
                      selectedMetaLog.severity
                    )}`}
                  >
                    {selectedMetaLog.severity}
                  </span>
                </h1>
                <p className="text-[11px] text-gray-500 font-mono mt-0.5">
                  ID: {selectedMetaLog.id} | Aksi: {selectedMetaLog.action}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup Inspeksi Payload"
                onClick={() => setSelectedMetaLog(null)}
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="font-semibold text-gray-700">Pesan:</span>
                <p className="text-gray-900 mt-0.5">{selectedMetaLog.message}</p>
              </div>

              {selectedMetaLog.endpoint && (
                <div>
                  <span className="font-semibold text-gray-700">Target Endpoint / Path:</span>
                  <p className="text-gray-800 font-mono text-[11px] bg-gray-50 p-1.5 rounded mt-0.5">
                    {selectedMetaLog.method || "HTTP"} {selectedMetaLog.endpoint}
                  </p>
                </div>
              )}

              {selectedMetaLog.ipAddress && (
                <div>
                  <span className="font-semibold text-gray-700">Alamat IP Client:</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-gray-800 font-mono text-[11px]">
                      {selectedMetaLog.ipAddress}
                    </p>
                    {isModalIpBlocked && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-300 text-[10px] font-bold">
                        SUDAH DIBLOKIR WAF
                      </span>
                    )}
                  </div>
                </div>
              )}

              {selectedMetaLog.userAgent && (
                <div>
                  <span className="font-semibold text-gray-700">User Agent:</span>
                  <p className="text-gray-600 font-mono text-[10px] bg-gray-50 p-1.5 rounded mt-0.5 break-all">
                    {selectedMetaLog.userAgent}
                  </p>
                </div>
              )}

              <div>
                <span className="font-semibold text-gray-700">Raw Metadata / Sanitized Payload:</span>
                <pre className="bg-slate-900 text-lime-400 p-3 rounded text-[11px] font-mono overflow-x-auto max-h-56 mt-1">
                  {JSON.stringify(selectedMetaLog.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              {canBlockModalIp && (
                isModalIpBlocked ? (
                  <button
                    type="button"
                    disabled={blockingIpLoading}
                    onClick={() => handleUnblockIp({ ipAddress: cleanModalIp })}
                    className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-semibold text-xs rounded-md transition cursor-pointer disabled:opacity-50"
                  >
                    {blockingIpLoading ? "Memproses..." : `Cabut Blokir (${cleanModalIp})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={blockingIpLoading}
                    onClick={() =>
                      handleBlockIp(
                        cleanModalIp,
                        `Diblokir dari Inspeksi Log WAF: ${selectedMetaLog.action} (${selectedMetaLog.endpoint || "-"})`,
                        selectedMetaLog.action,
                        null
                      )
                    }
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-md transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {blockingIpLoading ? "Memblokir..." : `Blokir IP Ini (${cleanModalIp})`}
                  </button>
                )
              )}
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedMetaLog(null)}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium text-xs rounded-md transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
          );
        })()}
      </dialog>

      {/* Dialog Konfirmasi Cabut Blokir IP WAF */}
      <ConfirmDialog
        isOpen={!!unblockTarget}
        title="Cabut Blokir Alamat IP?"
        description={`Alamat IP "${unblockTarget?.ipAddress}" akan dihapus dari daftar hitam WAF dan dapat kembali mengakses platform.`}
        confirmText="Buka Blokir IP"
        cancelText="Batal"
        isLoading={blockingIpLoading}
        onConfirm={() => {
          if (unblockTarget) handleUnblockIp(unblockTarget);
        }}
        onCancel={() => setUnblockTarget(null)}
      />

      {/* Dialog Konfirmasi Hapus User */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Hapus Akun Pengguna?"
        description={`Akun "${deleteTarget?.name}" beserta seluruh data terkait akan dihapus secara permanen dari sistem.`}
        confirmText="Hapus Akun"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteTarget) handleDeleteUser(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Modal Tambah / Edit Harga Acuan Pemerintah (Native <dialog>) */}
      <ModalDialog
        isOpen={isAddingBenchmark}
        onClose={() => {
          setIsAddingBenchmark(false);
          resetBenchmarkForm();
        }}
        titleId={benchmarkModalTitleId}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div>
                <h1 id={benchmarkModalTitleId} className="font-bold text-gray-900 text-sm">
                  {editingBenchmark ? "Edit Harga Acuan Pemerintah" : "Tambah Harga Acuan Pemerintah"}
                </h1>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Input data acuan resmi BPS / Bapanas / Kemendag sebagai batas harga wajar
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal harga acuan"
                onClick={() => {
                  setIsAddingBenchmark(false);
                  resetBenchmarkForm();
                }}
                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveBenchmark} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Komoditas Bahan Pangan
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Cabai Rawit Merah, Bawang Merah, Beras Medium"
                  value={benchCommodity}
                  onChange={(e) => setBenchCommodity(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Kategori</label>
                  <select
                    value={benchCategory}
                    onChange={(e) => setBenchCategory(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
                  >
                    <option value="SEMBAKO">Sembako</option>
                    <option value="SAYURAN">Sayuran</option>
                    <option value="BUMBU">Bumbu</option>
                    <option value="BUAH">Buah</option>
                    <option value="DAGING_UNGGAS">Daging & Unggas</option>
                    <option value="LAINNYA">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Satuan</label>
                  <select
                    value={benchUnit}
                    onChange={(e) => setBenchUnit(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
                  >
                    <option value="kg">kg (Kilogram)</option>
                    <option value="ikat">ikat</option>
                    <option value="karung">karung</option>
                    <option value="ton">ton</option>
                    <option value="liter">liter</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Lembaga Sumber Data
                  </label>
                  <select
                    value={benchSource}
                    onChange={(e) => setBenchSource(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
                  >
                    <option value="BAPANAS">Badan Pangan Nasional (Bapanas)</option>
                    <option value="BPS">BPS (Badan Pusat Statistik)</option>
                    <option value="KEMENDAG">Kemendag (Kementerian Perdagangan)</option>
                    <option value="DINAS_KETAHANAN_PANGAN">Dinas Ketahanan Pangan Pemda</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Wilayah Cakupan
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Nasional / Jawa Barat / DKI"
                    value={benchRegion}
                    onChange={(e) => setBenchRegion(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-lime-50/60 p-2.5 rounded-lg border border-lime-200">
                  <label className="block text-xs font-bold text-[#143628] mb-1">
                    Harga Acuan Petani (Rp/{benchUnit})
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    placeholder="cth: 28000"
                    value={benchPriceFarmer}
                    onChange={(e) => setBenchPriceFarmer(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-bold"
                  />
                  <span className="text-[10px] text-gray-500 mt-0.5 block">Batas beli wajar dari petani</span>
                </div>

                <div className="bg-blue-50/60 p-2.5 rounded-lg border border-blue-200">
                  <label className="block text-xs font-bold text-blue-900 mb-1">
                    Harga Acuan Restoran / HET (Rp/{benchUnit})
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    placeholder="cth: 45000"
                    value={benchPriceConsumer}
                    onChange={(e) => setBenchPriceConsumer(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-bold"
                  />
                  <span className="text-[10px] text-gray-500 mt-0.5 block">Batas eceran tertinggi konsumen</span>
                </div>
              </div>

              {Number(benchPriceFarmer) > 0 && Number(benchPriceConsumer) > 0 && (
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs flex justify-between items-center">
                  <span className="text-gray-600 font-medium">Margin Acuan Petani ke Resto:</span>
                  <span className="font-bold text-[#143628]">
                    Rp {(Number(benchPriceConsumer) - Number(benchPriceFarmer)).toLocaleString("id-ID")}{" "}
                    (+{Math.round(((Number(benchPriceConsumer) - Number(benchPriceFarmer)) / Number(benchPriceFarmer)) * 100)}%)
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Catatan Regulasi / Survei <span className="text-gray-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder="cth: Perbadan No. 5 Tahun 2024 / Survei SP2KP BPS Pekan Ke-4"
                  value={benchNotes}
                  onChange={(e) => setBenchNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingBenchmark(false);
                    resetBenchmarkForm();
                  }}
                  className="flex-1 py-2 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 text-xs font-bold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {loading ? "Menyimpan..." : editingBenchmark ? "Simpan Perubahan" : "Tambahkan Harga Acuan"}
                </button>
              </div>
            </form>
        </div>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus Harga Acuan */}
      <ConfirmDialog
        isOpen={!!deleteBenchmarkTarget}
        title="Hapus Data Harga Acuan?"
        description={`Harga acuan pemerintah untuk "${deleteBenchmarkTarget?.commodityName}" (Sumber: ${deleteBenchmarkTarget?.source}) akan dihapus dari sistem.`}
        confirmText="Hapus Acuan"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteBenchmarkTarget) handleDeleteBenchmark(deleteBenchmarkTarget.id);
        }}
        onCancel={() => setDeleteBenchmarkTarget(null)}
      />

      {/* Dialog Konfirmasi Aksi Sistem Admin */}
      <ConfirmDialog
        isOpen={confirmAction !== null}
        title={
          confirmAction === "CLEAR_LOGS"
            ? "Bersihkan Log Sistem Lama?"
            : "Muat Acuan Standar BPS & Bapanas?"
        }
        description={
          confirmAction === "CLEAR_LOGS"
            ? "Semua log WAF dan server yang berumur lebih dari 7 hari akan dihapus secara permanen."
            : "Daftar komoditas acuan resmi standar BPS & Bapanas Nasional akan dimuat ke dalam sistem."
        }
        confirmText={confirmAction === "CLEAR_LOGS" ? "Bersihkan Log" : "Muat Sekarang"}
        cancelText="Batal"
        isDanger={confirmAction === "CLEAR_LOGS"}
        isLoading={loading}
        onConfirm={() => {
          if (confirmAction === "CLEAR_LOGS") {
            handleClearOldLogs();
          } else if (confirmAction === "SEED_BENCHMARK") {
            handleSeedStandard();
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

