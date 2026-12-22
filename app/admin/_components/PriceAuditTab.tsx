"use client";

import { useState } from "react";
import {
  getPriceAuditLogsAction,
  reviewFlaggedProductPriceAction,
} from "../actions";
import type {
  FlaggedProductItem,
  SerializedPriceAuditLog,
  ToastMessage,
} from "../_types";

interface PriceAuditTabProps {
  initialAuditLogs: SerializedPriceAuditLog[];
  initialFlaggedProducts: FlaggedProductItem[];
  onNotify: (msg: ToastMessage) => void;
}

const ACTION_LABELS: Record<string, string> = {
  INITIAL_PRICE: "Harga Awal",
  PRICE_UPDATE: "Ubah Harga",
  HUB_VERIFY_PRICE: "Verifikasi Hub",
  CLEARANCE_ENABLED: "Aktifkan Diskon Tutup",
  CLEARANCE_DISABLED: "Matikan Diskon Tutup",
  ADMIN_REVIEW_APPROVED: "Disetujui Admin",
  ADMIN_REVIEW_REJECTED: "Ditolak Admin",
};

const ENTITY_LABELS: Record<string, string> = {
  PRODUCT_FARMER: "Panen Petani",
  PRODUCT_HUB: "Etalase Hub",
  RESTAURANT_MENU: "Menu Restoran",
};

export default function PriceAuditTab({
  initialAuditLogs,
  initialFlaggedProducts,
  onNotify,
}: PriceAuditTabProps) {
  const [logs, setLogs] = useState<SerializedPriceAuditLog[]>(initialAuditLogs);
  const [flagged, setFlagged] = useState<FlaggedProductItem[]>(initialFlaggedProducts);
  const [entityFilter, setEntityFilter] = useState<string>("ALL");
  const [clearanceOnly, setClearanceOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  const handleRefreshLogs = async (
    nextEntity = entityFilter,
    nextClearance = clearanceOnly,
    nextSearch = search
  ) => {
    setLoading(true);
    const res = await getPriceAuditLogsAction({
      entityType: nextEntity,
      clearanceOnly: nextClearance,
      search: nextSearch || undefined,
      limit: 80,
    });
    setLoading(false);
    if (res.success && res.logs) {
      setLogs(res.logs as SerializedPriceAuditLog[]);
    }
  };

  const handleReviewDecision = async (
    productId: string,
    decision: "APPROVED" | "REJECTED"
  ) => {
    setReviewingId(productId);
    const res = await reviewFlaggedProductPriceAction(
      productId,
      decision,
      adminNotes[productId] || undefined
    );
    setReviewingId(null);

    onNotify({ text: res.message, success: res.success });
    if (res.success) {
      setFlagged((prev) => prev.filter((item) => item.id !== productId));
      handleRefreshLogs();
    }
  };

  return (
    <div className="space-y-6">
      {/* Bagian 1: Antrean Verifikasi Deviasi Harga (Tolerance Band Soft-Block) */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Antrean Verifikasi Deviasi Harga (Melebihi Batas Toleransi BPS/Bapanas)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Produk tetap tayang agar komoditas segar tidak rusak, namun menunggu persetujuan justifikasi &amp; bukti nota dari Admin.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            {flagged.length} Menunggu Review
          </span>
        </div>

        {flagged.length === 0 ? (
          <div className="text-center py-6 text-xs text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            Tidak ada produk dengan deviasi harga yang menunggu verifikasi saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {flagged.map((item) => {
              const activePrice = item.isVerified
                ? (item.priceHub ?? item.priceFarmer)
                : item.priceFarmer;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-gray-900 text-white text-[10px] font-bold mb-1">
                        {item.sellerRole === "HUB" ? "ETALASE HUB" : "PANEN PETANI"}
                      </span>
                      <h3 className="font-bold text-gray-900 text-sm">{item.name}</h3>
                      <p className="text-[11px] text-gray-600">
                        Penjual: <strong>{item.sellerName}</strong> • Stok: {item.stock} {item.unit}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-rose-700">
                        Rp {activePrice.toLocaleString("id-ID")}/{item.unit}
                      </p>
                      {item.priceDeviationPercent !== null && (
                        <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                          Deviasi +{item.priceDeviationPercent}%
                        </span>
                      )}
                    </div>
                  </div>

                  {item.isVerified && (
                    <div className="text-[11px] bg-white rounded-md px-2.5 py-1.5 border border-gray-200 flex justify-between">
                      <span className="text-gray-500">🔒 Modal Asal Petani Terkunci:</span>
                      <strong className="text-gray-900">
                        Rp {(item.originPriceFarmer ?? item.priceFarmer).toLocaleString("id-ID")}
                      </strong>
                    </div>
                  )}

                  <div className="bg-white rounded-md p-2.5 border border-amber-200">
                    <span className="block text-[10px] font-bold text-amber-900 uppercase">
                      Catatan Justifikasi Penjual:
                    </span>
                    <p className="text-gray-800 mt-0.5">
                      {item.priceJustification || "Tidak ada catatan."}
                    </p>
                    {item.priceProofUrl && (
                      <a
                        href={item.priceProofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-1.5 text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        📎 Lihat Bukti Nota / Ongkir
                      </a>
                    )}
                  </div>

                  <input
                    type="text"
                    value={adminNotes[item.id] || ""}
                    onChange={(e) =>
                      setAdminNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Catatan review admin (opsional)..."
                    className="w-full border border-gray-300 bg-white rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#143628]"
                  />

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={reviewingId === item.id}
                      onClick={() => handleReviewDecision(item.id, "APPROVED")}
                      className="flex-1 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      ✓ Setujui Harga
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === item.id}
                      onClick={() => handleReviewDecision(item.id, "REJECTED")}
                      className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      ✕ Tolak &amp; Peringatkan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bagian 2: Jejak Audit Harga Permanen (Immutable / Append-Only) */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              🔒 Jejak Audit Perubahan Harga Permanen (Append-Only)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Setiap perubahan harga oleh Petani, Hub, dan Restoran tercatat permanen beserta snapshot acuan BPS &amp; alasan. Tidak dapat dihapus pengguna.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                handleRefreshLogs(e.target.value, clearanceOnly, search);
              }}
              className="border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white outline-none focus:border-[#143628]"
            >
              <option value="ALL">Semua Entitas</option>
              <option value="PRODUCT_FARMER">Panen Petani</option>
              <option value="PRODUCT_HUB">Etalase Hub</option>
              <option value="RESTAURANT_MENU">Menu Restoran</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-gray-300 rounded-lg bg-amber-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={clearanceOnly}
                onChange={(e) => {
                  setClearanceOnly(e.target.checked);
                  handleRefreshLogs(entityFilter, e.target.checked, search);
                }}
                className="accent-[#143628]"
              />
              <span className="font-medium text-amber-900">Hanya Diskon Tutup</span>
            </label>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRefreshLogs();
              }}
              placeholder="Cari produk/pelaku..."
              className="border border-gray-300 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#143628] w-44"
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
              <tr className="border-b border-gray-200 text-gray-500 uppercase text-[10px]">
                <th className="py-2 pr-3">Waktu</th>
                <th className="py-2 px-3">Pelaku</th>
                <th className="py-2 px-3">Komoditas / Menu</th>
                <th className="py-2 px-3">Aksi</th>
                <th className="py-2 px-3">Perubahan Harga</th>
                <th className="py-2 px-3">Acuan &amp; Deviasi</th>
                <th className="py-2 pl-3">Alasan / Justifikasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    Belum ada catatan jejak audit harga.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50/70">
                    <td className="py-2.5 pr-3 whitespace-nowrap text-gray-500">
                      {new Date(log.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-900">{log.actor.name}</div>
                      <div className="text-[10px] text-gray-500">
                        @{log.actor.username} • {log.actorRole}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-900">{log.entityName}</div>
                      <span className="text-[10px] text-gray-500">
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
                            : log.reviewStatus === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-gray-900">
                        {log.oldPrice !== null
                          ? `Rp ${log.oldPrice.toLocaleString("id-ID")} → `
                          : ""}
                        Rp {log.newPrice.toLocaleString("id-ID")}
                      </div>
                      {log.originPrice !== null && (
                        <div className="text-[10px] text-emerald-700">
                          🔒 Modal asal: Rp {log.originPrice.toLocaleString("id-ID")}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {log.benchmarkPrice !== null ? (
                        <div>
                          <div className="text-gray-700">
                            {log.benchmarkSource || "BPS"}: Rp{" "}
                            {log.benchmarkPrice.toLocaleString("id-ID")}
                          </div>
                          {log.deviationPercent !== null && (
                            <span
                              className={`text-[10px] font-bold ${
                                log.deviationPercent > 20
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
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 max-w-xs">
                      <p className="text-gray-700 line-clamp-2">{log.reason || "—"}</p>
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
