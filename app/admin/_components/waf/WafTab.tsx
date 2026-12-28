"use client";

import { useState, useTransition } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { normalizeIpAddress } from "@/lib/waf-ip";
import { clearOldLogsAction, simulateWafAttackAction } from "../../actions";
import type {
  SerializedBlockedIp,
  SerializedSystemLog,
  ServerMetricsData,
  ToastMessage,
} from "../../_types";
import { formatTime, getSeverityBadge } from "../../_utils";
import WafBlacklistPanel from "./WafBlacklistPanel";
import WafSimulatorPanel from "./WafSimulatorPanel";

interface WafTabProps {
  wafLogs: SerializedSystemLog[];
  onWafLogsChange: React.Dispatch<React.SetStateAction<SerializedSystemLog[]>>;
  wafSeverityFilter: string;
  onWafSeverityFilterChange: (severity: string) => void;
  wafSearch: string;
  onWafSearchChange: (search: string) => void;
  metrics: ServerMetricsData;
  blockedIps: SerializedBlockedIp[];
  blockedIpSet: Set<string>;
  loading: boolean;
  blockingIpLoading: boolean;
  onRefreshWafLogs: (severity?: string, search?: string) => Promise<void>;
  onRefreshBlockedIps: () => Promise<void>;
  onRefreshServerLogs: () => Promise<void>;
  onBlockIp: (
    rawIp: string,
    reason?: string,
    actionType?: string,
    durationHours?: number | null
  ) => Promise<void>;
  onUnblockIp: (target: { id?: string; ipAddress: string }) => Promise<void>;
  onSelectLog: (log: SerializedSystemLog) => void;
  onNotify: (msg: ToastMessage | null) => void;
}

export default function WafTab({
  wafLogs,
  onWafLogsChange,
  wafSeverityFilter,
  onWafSeverityFilterChange,
  wafSearch,
  onWafSearchChange,
  metrics,
  blockedIps,
  blockedIpSet,
  loading,
  blockingIpLoading,
  onRefreshWafLogs,
  onRefreshBlockedIps,
  onRefreshServerLogs,
  onBlockIp,
  onUnblockIp,
  onSelectLog,
  onNotify,
}: WafTabProps) {
  const [isPending, startTransition] = useTransition();
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  const handleSimulateAttack = (attackType: string) => {
    startTransition(async () => {
      setActionLoading(true);
      const res = await simulateWafAttackAction(attackType);
      setActionLoading(false);
      if (res.success) {
        onNotify({ text: res.message, success: true });
        if (res.log) {
          onWafLogsChange((prev) => [res.log as SerializedSystemLog, ...prev]);
        }
      } else {
        onNotify({ text: res.message, success: false });
      }
    });
  };

  const handleClearOldLogs = async () => {
    setActionLoading(true);
    const res = await clearOldLogsAction(7);
    setActionLoading(false);
    setConfirmClearLogs(false);
    if (res.success) {
      onNotify({ text: res.message, success: true });
      await Promise.all([onRefreshWafLogs(), onRefreshServerLogs()]);
    } else {
      onNotify({ text: res.message, success: false });
    }
  };

  const isBusy = loading || actionLoading;

  return (
    <>
      <div className="space-y-4">
        {/* Kartu Status Proteksi WAF */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">
              Total Ancaman WAF Dicegah
            </span>
            <p className="text-xl font-bold text-rose-600 mt-1">{metrics.stats.totalWafLogs}</p>
            <span className="text-[11px] text-stone-400">
              24 jam terakhir: {metrics.stats.recentWafThreats24h} event
            </span>
          </div>
          <div className="bg-rose-50/60 p-4 rounded-xl border border-rose-200 shadow-2xs">
            <span className="text-xs font-semibold text-rose-800 block">IP Diblokir</span>
            <p className="text-xl font-bold text-rose-700 mt-1">{blockedIps.length} IP</p>
            <span className="text-[11px] text-rose-700/80">
              Pre-check aktif di tahap awal Edge WAF
            </span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">
              Status Mesin WAF &amp; Auto-Ban
            </span>
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="w-2 h-2 rounded-full bg-[#143628]"></span>
              <span className="text-xs font-bold text-[#143628]">PRE-CHECK + AUTO-BAN AKTIF</span>
            </div>
            <span className="text-[11px] text-stone-400">
              Header IP Terkunci: x-real-ip / cf-connecting-ip
            </span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">Aturan Auto-Ban Kritis</span>
            <p className="text-xs font-semibold text-stone-800 mt-1">
              ≥ 3x UNAUTHORIZED_ADMIN_ACCESS / CRITICAL (5 mnt)
            </p>
            <span className="text-[11px] text-[#143628] font-semibold">
              Otomatis blokir 24 jam + OWASP Top 10
            </span>
          </div>
        </div>

        {/* Panel Manajemen Daftar Hitam IP */}
        <WafBlacklistPanel
          blockedIps={blockedIps}
          blockingIpLoading={blockingIpLoading}
          onRefresh={onRefreshBlockedIps}
          onBlockIp={onBlockIp}
          onUnblockIp={onUnblockIp}
        />

        {/* Panel Simulator Pengujian WAF */}
        <WafSimulatorPanel
          disabled={isBusy || isPending}
          onSimulateAttack={handleSimulateAttack}
        />

        {/* Kontrol Filter & Pencarian Log WAF */}
        <div className="bg-white rounded-md border border-stone-200 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="Cari IP, aksi, endpoint, atau pesan..."
                value={wafSearch}
                onChange={(e) => onWafSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    onRefreshWafLogs(wafSeverityFilter, wafSearch);
                  }
                }}
                className="border border-stone-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#143628] w-full sm:w-64"
              />

              <select
                aria-label="Filter Severity Log WAF"
                value={wafSeverityFilter}
                onChange={(e) => {
                  onWafSeverityFilterChange(e.target.value);
                  onRefreshWafLogs(e.target.value, wafSearch);
                }}
                className="border border-stone-300 rounded-md px-2.5 py-1.5 text-xs outline-none bg-white text-stone-700 focus:border-[#143628] cursor-pointer"
              >
                <option value="ALL">Semua Severity</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="ALERT">ALERT</option>
                <option value="WARN">WARN</option>
                <option value="INFO">INFO</option>
              </select>

              <button
                type="button"
                onClick={() => onRefreshWafLogs(wafSeverityFilter, wafSearch)}
                disabled={isBusy}
                className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-md transition cursor-pointer"
              >
                Cari / Refresh
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearLogs(true)}
                disabled={isBusy}
                className="px-3 py-1.5 text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-xl transition bg-white cursor-pointer"
              >
                Bersihkan Log (&gt;7 Hari)
              </button>
            </div>
          </div>

          {/* Tabel Log WAF */}
          <div className="scroll-fade-x cv-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-stone-500 border-b border-stone-200 font-medium">
                <tr>
                  <th className="p-3 w-36">Waktu Kejadian (WIB)</th>
                  <th className="p-3 w-24">Severity</th>
                  <th className="p-3 w-48">Aksi / Tipe Serangan</th>
                  <th className="p-3 w-40">Client IP / Method</th>
                  <th className="p-3">Deskripsi Ancaman & Target</th>
                  <th className="p-3 text-right w-24">Inspeksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {wafLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-stone-400">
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
                      <tr key={log.id} className="hover:bg-stone-50 transition">
                        <td className="p-3 text-stone-500 font-mono text-[11px] whitespace-nowrap">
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
                        <td className="p-3 font-mono font-medium text-stone-900 text-[11px]">
                          {log.action}
                        </td>
                        <td className="p-3 text-stone-600 font-mono text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{log.ipAddress || "127.0.0.1"}</span>
                            {isIpBlocked && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-bold">
                                DIBLOKIR
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-400">{log.method || "HTTP"}</div>
                        </td>
                        <td className="p-3 text-stone-700">
                          <div className="font-medium text-stone-900">{log.message}</div>
                          {log.endpoint && (
                            <div className="text-[11px] text-stone-400 font-mono truncate max-w-md">
                              Endpoint: {log.endpoint}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {hasInspectableData ? (
                            <button
                              type="button"
                              onClick={() => onSelectLog(log)}
                              className="text-[#143628] hover:text-[#0e271d] font-semibold text-[11px] underline cursor-pointer"
                            >
                              Detail Payload
                            </button>
                          ) : (
                            <span className="text-stone-300 text-[11px]">-</span>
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

      <ConfirmDialog
        isOpen={confirmClearLogs}
        title="Bersihkan Log Sistem Lama?"
        description="Semua log WAF dan server yang berumur lebih dari 7 hari akan dihapus secara permanen."
        confirmText="Bersihkan Log"
        cancelText="Batal"
        isDanger
        isLoading={actionLoading}
        onConfirm={handleClearOldLogs}
        onCancel={() => setConfirmClearLogs(false)}
      />
    </>
  );
}
