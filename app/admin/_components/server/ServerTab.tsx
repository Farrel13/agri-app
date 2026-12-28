"use client";

import { useState } from "react";
import { triggerManualCronCleanupAction } from "../../actions";
import type { SerializedSystemLog, ServerMetricsData, ToastMessage } from "../../_types";
import { formatTime, formatUptime, getSeverityBadge } from "../../_utils";

interface ServerTabProps {
  serverLogs: SerializedSystemLog[];
  serverSearch: string;
  onServerSearchChange: (search: string) => void;
  metrics: ServerMetricsData;
  loading: boolean;
  onRefresh: (search?: string) => Promise<void>;
  onSelectLog: (log: SerializedSystemLog) => void;
  onNotify: (msg: ToastMessage | null) => void;
}

export default function ServerTab({
  serverLogs,
  serverSearch,
  onServerSearchChange,
  metrics,
  loading,
  onRefresh,
  onSelectLog,
  onNotify,
}: ServerTabProps) {
  const [cronLoading, setCronLoading] = useState(false);

  const handleManualCron = async () => {
    setCronLoading(true);
    const res = await triggerManualCronCleanupAction();
    setCronLoading(false);
    if (res.success) {
      onNotify({ text: res.message, success: true });
      await onRefresh();
    } else {
      onNotify({ text: res.message, success: false });
    }
  };

  const isBusy = loading || cronLoading;

  return (
    <div className="space-y-4">
      {/* Status Server & Diagnostic Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <span className="text-xs font-medium text-stone-500 block">Status Runtime Server</span>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="w-2 h-2 rounded-full bg-[#143628]"></span>
            <span className="text-sm font-bold text-stone-900">
              {metrics.server.environment.toUpperCase()}
            </span>
          </div>
          <span className="text-[11px] text-stone-400">
            Uptime: {formatUptime(metrics.server.uptimeSeconds)} ({metrics.server.platform})
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <span className="text-xs font-medium text-stone-500 block">Basis Data PostgreSQL</span>
          <div className="flex items-center justify-between mt-1">
            <span className="text-sm font-bold text-[#143628]">{metrics.database.status}</span>
            <span className="text-xs font-mono bg-[#EBF1EC] text-[#143628] px-2 py-0.5 rounded-md border border-[#C5D7CA] font-bold">
              {metrics.database.latencyMs} ms
            </span>
          </div>
          <span className="text-[11px] text-stone-400">{metrics.database.provider}</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <span className="text-xs font-medium text-stone-500 block">Rate Limiter &amp; Cache</span>
          <p className="text-xs font-bold text-stone-800 mt-1">{metrics.rateLimiter.backend}</p>
          <span className="text-[11px] text-[#143628] font-semibold">
            Status: {metrics.rateLimiter.status}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <span className="text-xs font-medium text-stone-500 block">Konsumsi Memori Node</span>
          <p className="text-sm font-bold text-stone-900 mt-1">
            {metrics.server.memory.heapUsedMB} MB / {metrics.server.memory.heapTotalMB} MB
          </p>
          <span className="text-[11px] text-stone-400">
            RSS: {metrics.server.memory.rssMB} MB ({metrics.server.nodeVersion})
          </span>
        </div>
      </div>

      {/* Quick Actions Operasional Server */}
      <div className="bg-white rounded-md border border-stone-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-stone-900">Operasional & Pemeliharaan Server</h3>
            <p className="text-[11px] text-stone-500">
              Jalankan tugas pembersihan berkala latar belakang (Cron) atau periksa log audit administratif.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualCron}
              disabled={isBusy}
              className="px-3 py-1.5 text-xs font-medium bg-[#143628] hover:bg-[#0e271d] text-white rounded-md transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              Jalankan Cron Cleanup Manual
            </button>
            <button
              type="button"
              onClick={() => onRefresh()}
              disabled={isBusy}
              className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-md transition cursor-pointer disabled:opacity-50"
            >
              Refresh Metrik
            </button>
          </div>
        </div>

        {/* Filter Log Server */}
        <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
          <input
            type="text"
            placeholder="Cari log server (aksi, pesan, endpoint)..."
            value={serverSearch}
            onChange={(e) => onServerSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                onRefresh(serverSearch);
              }
            }}
            className="border border-stone-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#143628] w-full max-w-sm"
          />
          <button
            type="button"
            onClick={() => onRefresh(serverSearch)}
            disabled={isBusy}
            className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-md transition cursor-pointer"
          >
            Cari
          </button>
        </div>

        {/* Tabel Log Server & Audit */}
        <div className="scroll-fade-x cv-auto overflow-x-auto pt-2">
          <table className="w-full text-left text-xs">
            <thead className="text-stone-500 border-b border-stone-200 font-medium">
              <tr>
                <th className="p-3 w-36">Waktu (WIB)</th>
                <th className="p-3 w-20">Kategori</th>
                <th className="p-3 w-24">Severity</th>
                <th className="p-3 w-48">Aksi Sistem</th>
                <th className="p-3">Pesan Log & Rincian</th>
                <th className="p-3 text-right w-24">Inspeksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {serverLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-stone-400">
                    Belum ada aktivitas server tercatat.
                  </td>
                </tr>
              ) : (
                serverLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50 transition">
                    <td className="p-3 text-stone-500 font-mono text-[11px] whitespace-nowrap">
                      {formatTime(log.createdAt)}
                    </td>
                    <td className="p-3 font-semibold text-stone-700 text-[11px]">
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
                    <td className="p-3 font-mono font-medium text-stone-900 text-[11px]">
                      {log.action}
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
                      {log.metadata && Object.keys(log.metadata as object).length > 0 ? (
                        <button
                          type="button"
                          onClick={() => onSelectLog(log)}
                          className="text-[#143628] hover:text-[#0e271d] font-semibold text-[11px] underline cursor-pointer"
                        >
                          Metadata
                        </button>
                      ) : (
                        <span className="text-stone-300 text-[11px]">-</span>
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
  );
}
