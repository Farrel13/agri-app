"use client";

import { useEffect, useMemo, useState } from "react";
import { LogSeverity } from "@prisma/client";
import { isValidIpAddress, normalizeIpAddress } from "@/lib/waf-ip";
import { runViewTransition } from "@/lib/view-transition";
import { getLogsAction, getServerMetricsAction } from "./actions";
import type {
  AdminClientProps,
  AdminTab,
  SerializedBenchmarkPrice,
  SerializedBlockedIp,
  SerializedSystemLog,
  ServerMetricsData,
  ToastMessage,
  UserItem,
} from "./_types";
import AdminStatsOverview from "./_components/AdminStatsOverview";
import UsersTab from "./_components/UsersTab";
import OrdersTab from "./_components/OrdersTab";
import BenchmarkTab from "./_components/benchmark/BenchmarkTab";
import PriceAuditTab from "./_components/PriceAuditTab";
import WafTab from "./_components/waf/WafTab";
import LogPayloadDialog from "./_components/waf/LogPayloadDialog";
import ServerTab from "./_components/server/ServerTab";

// Re-export tipe agar impor eksternal dari AdminClient tetap kompatibel
export type {
  SerializedSystemLog,
  ServerMetricsData,
  SerializedBlockedIp,
  SerializedBenchmarkPrice,
};

export default function AdminClient({
  users,
  orders,
  stats,
  initialWafLogs,
  initialServerLogs,
  initialMetrics,
  initialBenchmarkPrices = [],
  initialBlockedIps = [],
  initialPriceAuditLogs = [],
  initialTab,
}: AdminClientProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab || "USERS");
  const [msg, setMsg] = useState<ToastMessage | null>(null);

  // State lintas-tab (untuk badge jumlah pada tab & modal bersama)
  const [userList, setUserList] = useState<UserItem[]>(users);
  const [benchmarkList, setBenchmarkList] =
    useState<SerializedBenchmarkPrice[]>(initialBenchmarkPrices);
  const [wafLogs, setWafLogs] = useState<SerializedSystemLog[]>(initialWafLogs);
  const [wafSeverityFilter, setWafSeverityFilter] = useState<string>("ALL");
  const [wafSearch, setWafSearch] = useState<string>("");
  const [wafLoading, setWafLoading] = useState(false);

  const [blockedIps, setBlockedIps] = useState<SerializedBlockedIp[]>(initialBlockedIps);
  const [blockingIpLoading, setBlockingIpLoading] = useState(false);

  const [serverLogs, setServerLogs] = useState<SerializedSystemLog[]>(initialServerLogs);
  const [serverSearch, setServerSearch] = useState<string>("");
  const [serverLoading, setServerLoading] = useState(false);
  const [metrics, setMetrics] = useState<ServerMetricsData>(initialMetrics);

  const [selectedMetaLog, setSelectedMetaLog] = useState<SerializedSystemLog | null>(null);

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

  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(timer);
  }, [msg]);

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
    } catch {
      // Abaikan kegagalan jaringan sementara
    }
  };

  // Refresh WAF Logs
  const fetchWafLogs = async (severity = wafSeverityFilter, search = wafSearch) => {
    setWafLoading(true);
    const [res] = await Promise.all([
      getLogsAction({
        type: "WAF",
        severity: severity === "ALL" ? undefined : (severity as LogSeverity),
        search: search || undefined,
        limit: 50,
      }),
      fetchBlockedIps(),
    ]);
    setWafLoading(false);
    if (res.success && res.logs) {
      setWafLogs(res.logs as SerializedSystemLog[]);
    }
  };

  // Refresh Server Logs & Metrics
  const fetchServerLogsAndMetrics = async (search = serverSearch) => {
    setServerLoading(true);
    const [logsRes, metricsRes] = await Promise.all([
      getLogsAction({
        type: "ALL",
        search: search || undefined,
        limit: 50,
      }),
      getServerMetricsAction(),
    ]);
    setServerLoading(false);

    if (logsRes.success && logsRes.logs) {
      setServerLogs(logsRes.logs as SerializedSystemLog[]);
    }
    if (metricsRes.success && metricsRes.metrics) {
      setMetrics(metricsRes.metrics);
    }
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
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      {/* Header Dashboard */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E5E2DA] pb-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
            Admin Dashboard &amp; Keamanan
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Manajemen pengguna, audit pesanan, pengawasan firewall (WAF), dan diagnostik kesehatan server.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA]">
            WAF &amp; Server Aktif
          </span>
        </div>
      </div>

      {/* Toast Notifikasi */}
      {msg && (
        <div
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] animate-in fade-in duration-150 ${
            msg.success ? "bg-[#143628] text-white" : "bg-rose-600 text-white"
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
      <AdminStatsOverview stats={stats} />

      {/* Navigasi Tab */}
      <div className="scroll-fade-x flex gap-2 border-b border-[#E5E2DA] overflow-x-auto">
        <button
          type="button"
          onClick={() => runViewTransition(() => setActiveTab("USERS"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === "USERS"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          Manajemen Pengguna ({userList.length})
        </button>
        <button
          type="button"
          onClick={() => runViewTransition(() => setActiveTab("ORDERS"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === "ORDERS"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          Pengawasan Transaksi ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => runViewTransition(() => setActiveTab("BENCHMARK"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "BENCHMARK"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          <span>Harga Acuan Pemerintah (BPS/Bapanas)</span>
          <span className="px-1.5 py-0.2 rounded-md bg-[#EBF1EC] text-[#143628] text-[10px] font-bold">
            {benchmarkList.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => runViewTransition(() => setActiveTab("PRICE_AUDIT"))}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "PRICE_AUDIT"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          <span>Audit &amp; Mitigasi Harga</span>
          {initialPriceAuditLogs.some((l) => l.reviewStatus === "PENDING_REVIEW") && (
            <span className="px-1.5 py-0.2 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
              {initialPriceAuditLogs.filter((l) => l.reviewStatus === "PENDING_REVIEW").length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            runViewTransition(() => setActiveTab("WAF"));
            fetchWafLogs();
          }}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "WAF"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          <span>Log Aktivitas WAF</span>
          <span className="px-1.5 py-0.2 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
            {metrics.stats.totalWafLogs}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            runViewTransition(() => setActiveTab("SERVER"));
            fetchServerLogsAndMetrics();
          }}
          className={`py-2.5 px-4 font-medium text-xs border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "SERVER"
              ? "border-[#143628] text-[#143628] font-bold"
              : "border-transparent text-stone-500 hover:text-stone-800"
          }`}
        >
          <span>Log Aktivitas Server &amp; Sistem</span>
          <span className="px-1.5 py-0.2 rounded-md bg-[#F1EFE9] text-stone-700 text-[10px] font-semibold">
            {metrics.stats.totalServerLogs}
          </span>
        </button>
      </div>

      {/* Konten Tab Aktif */}
      {activeTab === "USERS" && (
        <UsersTab
          userList={userList}
          onUsersChange={setUserList}
          onNotify={setMsg}
        />
      )}

      {activeTab === "ORDERS" && <OrdersTab orders={orders} />}

      {activeTab === "BENCHMARK" && (
        <BenchmarkTab
          benchmarkList={benchmarkList}
          onBenchmarkListChange={setBenchmarkList}
          onNotify={setMsg}
        />
      )}

      {activeTab === "PRICE_AUDIT" && (
        <PriceAuditTab
          initialAuditLogs={initialPriceAuditLogs}
          onNotify={setMsg}
        />
      )}

      {activeTab === "WAF" && (
        <WafTab
          wafLogs={wafLogs}
          onWafLogsChange={setWafLogs}
          wafSeverityFilter={wafSeverityFilter}
          onWafSeverityFilterChange={setWafSeverityFilter}
          wafSearch={wafSearch}
          onWafSearchChange={setWafSearch}
          metrics={metrics}
          blockedIps={blockedIps}
          blockedIpSet={blockedIpSet}
          loading={wafLoading}
          blockingIpLoading={blockingIpLoading}
          onRefreshWafLogs={fetchWafLogs}
          onRefreshBlockedIps={fetchBlockedIps}
          onRefreshServerLogs={fetchServerLogsAndMetrics}
          onBlockIp={handleBlockIp}
          onUnblockIp={handleUnblockIp}
          onSelectLog={setSelectedMetaLog}
          onNotify={setMsg}
        />
      )}

      {activeTab === "SERVER" && (
        <ServerTab
          serverLogs={serverLogs}
          serverSearch={serverSearch}
          onServerSearchChange={setServerSearch}
          metrics={metrics}
          loading={serverLoading}
          onRefresh={fetchServerLogsAndMetrics}
          onSelectLog={setSelectedMetaLog}
          onNotify={setMsg}
        />
      )}

      {/* Modal Inspeksi Payload Log (dipakai bersama oleh Tab WAF & Server) */}
      <LogPayloadDialog
        log={selectedMetaLog}
        blockedIpSet={blockedIpSet}
        blockingIpLoading={blockingIpLoading}
        onClose={() => setSelectedMetaLog(null)}
        onBlockIp={handleBlockIp}
        onUnblockIp={handleUnblockIp}
      />
    </div>
  );
}
