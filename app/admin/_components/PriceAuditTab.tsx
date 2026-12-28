"use client";

import { useState } from "react";
import {
  getPriceAuditLogsAction,
  toggleBlockUserForManipulationAction,
} from "../actions";
import type { SerializedPriceAuditLog, ToastMessage } from "../_types";

interface PriceAuditTabProps {
  initialAuditLogs: SerializedPriceAuditLog[];
  onNotify: (msg: ToastMessage) => void;
}

const ACTION_LABELS: Record<string, string> = {
  INITIAL_PRICE: "Harga Awal",
  PRICE_UPDATE: "Ubah Harga",
  HUB_VERIFY_PRICE: "Verifikasi Hub",
  CLEARANCE_ENABLED: "Diskon Tutup Aktif",
  CLEARANCE_DISABLED: "Diskon Tutup Nonaktif",
  ADMIN_REVIEW_APPROVED: "Catatan Admin",
  ADMIN_REVIEW_REJECTED: "Peringatan Admin",
};

const ENTITY_LABELS: Record<string, string> = {
  PRODUCT_FARMER: "Panen Petani",
  PRODUCT_HUB: "Etalase Hub",
  RESTAURANT_MENU: "Menu Restoran",
};

export default function PriceAuditTab({
  initialAuditLogs,
  onNotify,
}: PriceAuditTabProps) {
  const [logs, setLogs] = useState<SerializedPriceAuditLog[]>(initialAuditLogs);
  const [entityFilter, setEntityFilter] = useState<string>("ALL");
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(false);
  const [clearanceOnly, setClearanceOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  const [blockTarget, setBlockTarget] = useState<{
    userId: string;
    name: string;
    username: string;
    role: string;
    entityName: string;
  } | null>(null);
  const [blockReason, setBlockReason] = useState<string>("");
  const [actingUserId, setActingUserId] = useState<string | null>(null);

  const flaggedCount = logs.filter((l) => l.reviewStatus === "PENDING_REVIEW").length;
  const blockedActorsCount = new Set(
    logs.filter((l) => l.actor.isBlocked).map((l) => l.actor.id)
  ).size;

  const handleRefreshLogs = async (
    nextEntity = entityFilter,
    nextFlagged = flaggedOnly,
    nextClearance = clearanceOnly,
    nextSearch = search
  ) => {
    setLoading(true);
    const res = await getPriceAuditLogsAction({
      entityType: nextEntity,
      flaggedOnly: nextFlagged,
      clearanceOnly: nextClearance,
      search: nextSearch || undefined,
      limit: 80,
    });
    setLoading(false);
    if (res.success && res.logs) {
      setLogs(res.logs as SerializedPriceAuditLog[]);
    }
  };

  const handleConfirmBlock = async () => {
    if (!blockTarget) return;
    setActingUserId(blockTarget.userId);
    const res = await toggleBlockUserForManipulationAction(
      blockTarget.userId,
      true,
      blockReason || `Indikasi manipulasi harga pada "${blockTarget.entityName}"`
    );
    setActingUserId(null);
    onNotify({ text: res.message, success: res.success });
    if (res.success) {
      setLogs((prev) =>
        prev.map((log) =>
          log.actor.id === blockTarget.userId
            ? {
                ...log,
                actor: {
                  ...log.actor,
                  isBlocked: true,
                  blockedReason:
                    blockReason ||
                    `Indikasi manipulasi harga pada "${blockTarget.entityName}"`,
                },
              }
            : log
        )
      );
      setBlockTarget(null);
      setBlockReason("");
    }
  };

  const handleUnblock = async (userId: string) => {
    setActingUserId(userId);
    const res = await toggleBlockUserForManipulationAction(userId, false);
    setActingUserId(null);
    onNotify({ text: res.message, success: res.success });
    if (res.success) {
      setLogs((prev) =>
        prev.map((log) =>
          log.actor.id === userId
            ? {
                ...log,
                actor: { ...log.actor, isBlocked: false, blockedReason: null },
              }
            : log
        )
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Ringkasan Ringkas Post-Audit */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-white rounded-xl border border-stone-200 p-3.5">
          <span className="text-stone-500 font-medium">Total Log Audit Ditampilkan</span>
          <p className="text-xl font-extrabold text-stone-900 mt-0.5">{logs.length}</p>
          <span className="text-[11px] text-stone-500">
            Perubahan harga langsung aktif oleh masing-masing role (tanpa antrean persetujuan)
          </span>
        </div>
        <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-3.5">
          <span className="text-amber-900 font-semibold">Deviasi di Atas Batas Acuan</span>
          <p className="text-xl font-extrabold text-amber-800 mt-0.5">{flaggedCount}</p>
          <span className="text-[11px] text-amber-800/80">
            Wajib justifikasi &amp; otomatis ditandai untuk pengawasan pasca-tayang
          </span>
        </div>
        <div className="bg-rose-50/70 rounded-xl border border-rose-200 p-3.5">
          <span className="text-rose-900 font-semibold">Akun Diblokir (Manipulasi)</span>
          <p className="text-xl font-extrabold text-rose-700 mt-0.5">{blockedActorsCount}</p>
          <span className="text-[11px] text-rose-800/80">
            Admin berhak memblokir langsung akun yang terbukti memanipulasi harga
          </span>
        </div>
      </div>

      {/* Panel Konfirmasi Blokir Akun */}
      {blockTarget && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-bold text-rose-900 text-sm">
                 Blokir Akun &amp; Tutup Toko Pelaku Manipulasi Harga
              </h3>
              <p className="text-rose-800 mt-0.5">
                Target: <strong>{blockTarget.name}</strong> (@{blockTarget.username} •{" "}
                {blockTarget.role}) terkait komoditas/menu{" "}
                <strong>&quot;{blockTarget.entityName}&quot;</strong>. Seluruh produk/menu di etalase toko pelaku akan langsung ditutup otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBlockTarget(null);
                setBlockReason("");
              }}
              className="text-rose-700 hover:text-rose-900 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
          <input
            type="text"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Alasan pemblokiran (cth: Mark-up harga tidak wajar berulang tanpa bukti nota valid)"
            className="w-full border border-rose-300 bg-white rounded-lg px-3 py-2 text-xs outline-none focus:border-rose-600"
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => {
                setBlockTarget(null);
                setBlockReason("");
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={actingUserId === blockTarget.userId}
              onClick={handleConfirmBlock}
              className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {actingUserId === blockTarget.userId ? "Memblokir..." : "Konfirmasi Blokir Akun & Toko"}
            </button>
          </div>
        </div>
      )}

      {/* Tabel Jejak Audit Harga Permanen (Append-Only) */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-stone-900">
               Jejak Audit Harga Permanen &amp; Penindakan Manipulasi
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Setiap penjual &amp; pembeli bebas bernegosiasi langsung tanpa tengkulak. Kenaikan harga wajar saat demand tinggi &amp; supply sedikit (hingga +30%) diakomodasi otomatis. Penindakan blokir oleh Admin dibatasi dan tidak dapat dilakukan pada akun yang sedang bertransaksi/negosiasi aktif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                handleRefreshLogs(e.target.value, flaggedOnly, clearanceOnly, search);
              }}
              className="border border-stone-300 rounded-lg px-2.5 py-1.5 bg-white outline-none focus:border-[#143628]"
            >
              <option value="ALL">Semua Entitas</option>
              <option value="PRODUCT_FARMER">Panen Petani</option>
              <option value="PRODUCT_HUB">Etalase Hub</option>
              <option value="RESTAURANT_MENU">Menu Restoran</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-rose-200 rounded-lg bg-rose-50/60 cursor-pointer">
              <input
                type="checkbox"
                checked={flaggedOnly}
                onChange={(e) => {
                  setFlaggedOnly(e.target.checked);
                  handleRefreshLogs(entityFilter, e.target.checked, clearanceOnly, search);
                }}
                className="accent-rose-600"
              />
              <span className="font-medium text-rose-900">Deviasi Tinggi</span>
            </label>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-amber-200 rounded-lg bg-amber-50/60 cursor-pointer">
              <input
                type="checkbox"
                checked={clearanceOnly}
                onChange={(e) => {
                  setClearanceOnly(e.target.checked);
                  handleRefreshLogs(entityFilter, flaggedOnly, e.target.checked, search);
                }}
                className="accent-[#143628]"
              />
              <span className="font-medium text-amber-900">Diskon Tutup</span>
            </label>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRefreshLogs();
              }}
              placeholder="Cari produk/pelaku..."
              className="border border-stone-300 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#143628] w-40"
            />
            <button
              type="button"
              onClick={() => handleRefreshLogs()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-[#143628] text-white font-semibold hover:bg-[#0e271d] cursor-pointer disabled:opacity-50"
            >
              {loading ? "Memuat..." : "Filter"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                <th className="py-2 pr-3">Waktu</th>
                <th className="py-2 px-3">Pelaku</th>
                <th className="py-2 px-3">Komoditas / Menu</th>
                <th className="py-2 px-3">Aksi</th>
                <th className="py-2 px-3">Perubahan Harga</th>
                <th className="py-2 px-3">Acuan &amp; Deviasi</th>
                <th className="py-2 px-3">Alasan / Bukti</th>
                <th className="py-2 pl-3 text-right">Penindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-stone-400">
                    Belum ada catatan jejak audit harga.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className={`hover:bg-stone-50/70 ${
                      log.actor.isBlocked ? "bg-rose-50/30" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap text-stone-500">
                      {new Date(log.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                        <span>{log.actor.name}</span>
                        {log.actor.isBlocked && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-bold">
                            DIBLOKIR
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-stone-500">
                        @{log.actor.username} • {log.actorRole}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-stone-900">{log.entityName}</div>
                      <span className="text-[10px] text-stone-500">
                        {ENTITY_LABELS[log.entityType] || log.entityType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.isClearance
                            ? "bg-amber-100 text-amber-900"
                            : log.reviewStatus === "PENDING_REVIEW"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-stone-900">
                        {log.oldPrice !== null
                          ? `Rp ${log.oldPrice.toLocaleString("id-ID")} → `
                          : ""}
                        Rp {log.newPrice.toLocaleString("id-ID")}
                      </div>
                      {log.originPrice !== null && (
                        <div className="text-[10px] text-emerald-700">
                           Modal asal: Rp {log.originPrice.toLocaleString("id-ID")}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {log.benchmarkPrice !== null ? (
                        <div>
                          <div className="text-stone-700">
                            {log.benchmarkSource || "BPS"}: Rp{" "}
                            {log.benchmarkPrice.toLocaleString("id-ID")}
                          </div>
                          {log.deviationPercent !== null && (
                            <span
                              className={`text-[10px] font-bold ${
                                log.reviewStatus === "PENDING_REVIEW"
                                  ? "text-rose-600"
                                  : log.deviationPercent < 0
                                  ? "text-amber-700"
                                  : "text-emerald-700"
                              }`}
                            >
                              {log.deviationPercent > 0 ? "+" : ""}
                              {log.deviationPercent}%
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <p className="text-stone-700 line-clamp-2">{log.reason || "—"}</p>
                      {log.proofUrl && (
                        <a
                          href={log.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block mt-0.5 text-[10px] font-semibold text-blue-700 hover:underline"
                        >
                          📎 Lihat Bukti Nota
                        </a>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {log.actorRole !== "ADMIN" &&
                        (log.actor.isBlocked ? (
                          <button
                            type="button"
                            disabled={actingUserId === log.actor.id}
                            onClick={() => handleUnblock(log.actor.id)}
                            className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            Cabut Blokir
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={actingUserId === log.actor.id}
                            onClick={() =>
                              setBlockTarget({
                                userId: log.actor.id,
                                name: log.actor.name,
                                username: log.actor.username,
                                role: log.actorRole,
                                entityName: log.entityName,
                              })
                            }
                            className="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                             Blokir Akun &amp; Toko
                          </button>
                        ))}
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
