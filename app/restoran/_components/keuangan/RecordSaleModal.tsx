"use client";

import React, { useId, useMemo, useState } from "react";
import type { RestaurantMenuItem } from "@/lib/restaurant-finance";
import { recordMenuSaleAction } from "../../menu-actions";
import type { NotifyPayload } from "../../_keuangan/types";
import KeuanganModalDialog from "./KeuanganModalDialog";

interface RecordSaleModalProps {
  isOpen: boolean;
  initialMenu: RestaurantMenuItem | null;
  menus: RestaurantMenuItem[];
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

interface RecordSaleFormProps {
  baseId: string;
  initialMenu: RestaurantMenuItem | null;
  menus: RestaurantMenuItem[];
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

function RecordSaleForm({
  baseId,
  initialMenu,
  menus,
  onClose,
  onNotify,
  onSuccess,
}: RecordSaleFormProps) {
  const defaultTarget = initialMenu || menus[0] || null;
  const [saleMenuId, setSaleMenuId] = useState(defaultTarget?.id || "");
  const [salePortions, setSalePortions] = useState("1");
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saleNotes, setSaleNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedSaleMenu = useMemo(
    () => menus.find((m) => m.id === saleMenuId) || defaultTarget,
    [menus, saleMenuId, defaultTarget]
  );

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleMenuId) return;
    setSubmitting(true);

    const res = await recordMenuSaleAction({
      menuId: saleMenuId,
      portionsSold: Number(salePortions) || 0,
      soldAt: saleDate,
      notes: saleNotes,
    });

    setSubmitting(false);
    if (res.success) {
      onNotify({ type: "success", text: res.message });
      onClose();
      onSuccess();
    } else {
      onNotify({ type: "error", text: res.message });
    }
  };

  return (
    <form method="POST" onSubmit={handleRecordSale} className="space-y-3">
      <div>
        <label
          htmlFor={`${baseId}-sale-menu`}
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Pilih Menu Restoran
        </label>
        <select
          id={`${baseId}-sale-menu`}
          required
          value={saleMenuId}
          onChange={(e) => setSaleMenuId(e.target.value)}
          className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
        >
          {menus.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — Rp {m.sellingPrice.toLocaleString("id-ID")}/porsi
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${baseId}-sale-portions`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Jumlah Porsi Terjual
          </label>
          <input
            id={`${baseId}-sale-portions`}
            type="number"
            required
            min="1"
            max="100000"
            value={salePortions}
            onChange={(e) => setSalePortions(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-sale-date`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Tanggal Penjualan
          </label>
          <input
            id={`${baseId}-sale-date`}
            type="date"
            required
            value={saleDate}
            onChange={(e) => setSaleDate(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          />
        </div>
      </div>

      {selectedSaleMenu && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs flex justify-between items-center">
          <span className="text-slate-700">Total Pendapatan Masuk:</span>
          <span className="font-extrabold text-emerald-700 text-sm">
            + Rp{" "}
            {(
              (selectedSaleMenu.sellingPrice || 0) * Math.max(0, Number(salePortions) || 0)
            ).toLocaleString("id-ID")}
          </span>
        </div>
      )}

      <div>
        <label
          htmlFor={`${baseId}-sale-notes`}
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Catatan <span className="text-slate-500 font-normal">(Opsional)</span>
        </label>
        <input
          id={`${baseId}-sale-notes`}
          type="text"
          placeholder="cth: Penjualan makan siang / GoFood / makan di tempat"
          value={saleNotes}
          onChange={(e) => setSaleNotes(e.target.value)}
          className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
        />
      </div>

      <div className="flex gap-2 pt-2 border-t border-slate-200">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
        >
          {submitting ? "Menyimpan..." : "Simpan Penjualan"}
        </button>
      </div>
    </form>
  );
}

export default function RecordSaleModal({
  isOpen,
  initialMenu,
  menus,
  onClose,
  onNotify,
  onSuccess,
}: RecordSaleModalProps) {
  const baseId = useId();
  const titleId = `${baseId}-sale-modal-title`;

  return (
    <KeuanganModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId={titleId}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-slate-200 pb-3">
          <h2 id={titleId} className="font-bold text-slate-900 text-sm">
            Catat Penjualan Menu (Pemasukan)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
            aria-label="Tutup dialog"
          >
            ✕
          </button>
        </div>

        {isOpen && (
          <RecordSaleForm
            baseId={baseId}
            initialMenu={initialMenu}
            menus={menus}
            onClose={onClose}
            onNotify={onNotify}
            onSuccess={onSuccess}
          />
        )}
      </div>
    </KeuanganModalDialog>
  );
}
