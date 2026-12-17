"use client";

import React, { useId, useMemo, useState } from "react";
import type { RestaurantMenuItem } from "@/lib/restaurant-finance";
import { recordSelfConsumptionAction } from "../../menu-actions";
import type { NotifyPayload } from "../../_keuangan/types";
import KeuanganModalDialog from "./KeuanganModalDialog";

interface SelfConsumptionModalProps {
  isOpen: boolean;
  initialMenu: RestaurantMenuItem | null;
  menus: RestaurantMenuItem[];
  availableBalance: number;
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

interface SelfConsumptionFormProps {
  baseId: string;
  initialMenu: RestaurantMenuItem | null;
  menus: RestaurantMenuItem[];
  availableBalance: number;
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

function SelfConsumptionForm({
  baseId,
  initialMenu,
  menus,
  availableBalance,
  onClose,
  onNotify,
  onSuccess,
}: SelfConsumptionFormProps) {
  const defaultTarget = initialMenu || menus.find((m) => m.stock > 0) || menus[0] || null;
  const [selfConsumeMenuId, setSelfConsumeMenuId] = useState(defaultTarget?.id || "");
  const [selfConsumePortions, setSelfConsumePortions] = useState("1");
  const [selfConsumeDate, setSelfConsumeDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selfConsumeNotes, setSelfConsumeNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedSelfConsumeMenu = useMemo(
    () => menus.find((m) => m.id === selfConsumeMenuId) || menus[0] || null,
    [menus, selfConsumeMenuId]
  );

  const selfConsumePortionNum = Math.max(0, Math.floor(Number(selfConsumePortions) || 0));
  const selfConsumeCost =
    (selectedSelfConsumeMenu?.sellingPrice || 0) * selfConsumePortionNum;
  const selfConsumeInsufficientBalance = selfConsumeCost > availableBalance;
  const selfConsumeInsufficientStock =
    Boolean(selectedSelfConsumeMenu) &&
    selfConsumePortionNum > (selectedSelfConsumeMenu?.stock ?? 0);

  const handleRecordSelfConsumption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfConsumeMenuId) return;
    setSubmitting(true);

    const res = await recordSelfConsumptionAction({
      menuId: selfConsumeMenuId,
      portions: Number(selfConsumePortions) || 0,
      consumedAt: selfConsumeDate,
      notes: selfConsumeNotes,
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
    <form method="POST" onSubmit={handleRecordSelfConsumption} className="space-y-3">
      <div>
        <label
          htmlFor={`${baseId}-self-consume-menu`}
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Pilih Menu untuk Dikonsumsi Sendiri
        </label>
        <select
          id={`${baseId}-self-consume-menu`}
          required
          value={selfConsumeMenuId}
          onChange={(e) => setSelfConsumeMenuId(e.target.value)}
          className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
        >
          {menus.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — Rp {m.sellingPrice.toLocaleString("id-ID")}/porsi (Stok: {m.stock})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${baseId}-self-consume-portions`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Jumlah Porsi
          </label>
          <input
            id={`${baseId}-self-consume-portions`}
            type="number"
            required
            min="1"
            max={Math.max(1, selectedSelfConsumeMenu?.stock ?? 100000)}
            value={selfConsumePortions}
            onChange={(e) => setSelfConsumePortions(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-self-consume-date`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Tanggal Konsumsi
          </label>
          <input
            id={`${baseId}-self-consume-date`}
            type="date"
            required
            value={selfConsumeDate}
            onChange={(e) => setSelfConsumeDate(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          />
        </div>
      </div>

      {selectedSelfConsumeMenu && (
        <div
          className={`rounded-lg p-2.5 text-xs space-y-1 border ${
            selfConsumeInsufficientBalance || selfConsumeInsufficientStock
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div className="flex justify-between items-center">
            <span>Total Potong Saldo Pendapatan:</span>
            <span className="font-extrabold text-sm">
              - Rp {selfConsumeCost.toLocaleString("id-ID")}
            </span>
          </div>
          {selfConsumeInsufficientStock ? (
            <p className="text-[11px] font-semibold">
              Stok menu tersisa {selectedSelfConsumeMenu.stock} porsi (tidak mencukupi).
            </p>
          ) : selfConsumeInsufficientBalance ? (
            <p className="text-[11px] font-semibold">
              Saldo pendapatan belum mencukupi (tersedia Rp{" "}
              {availableBalance.toLocaleString("id-ID")}). Catat penjualan menu terlebih dahulu.
            </p>
          ) : (
            <p className="text-[11px]">
              Sisa Saldo Setelah Konsumsi:{" "}
              <strong>
                Rp {(availableBalance - selfConsumeCost).toLocaleString("id-ID")}
              </strong>
            </p>
          )}
        </div>
      )}

      <div>
        <label
          htmlFor={`${baseId}-self-consume-notes`}
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Catatan <span className="text-slate-500 font-normal">(Opsional)</span>
        </label>
        <input
          id={`${baseId}-self-consume-notes`}
          type="text"
          placeholder="cth: Makan siang pemilik / makan malam staf dapur"
          value={selfConsumeNotes}
          onChange={(e) => setSelfConsumeNotes(e.target.value)}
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
          disabled={
            submitting ||
            selfConsumePortionNum <= 0 ||
            selfConsumeInsufficientBalance ||
            selfConsumeInsufficientStock
          }
          className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
        >
          {submitting ? "Menyimpan..." : "Potong Saldo & Konsumsi"}
        </button>
      </div>
    </form>
  );
}

export default function SelfConsumptionModal({
  isOpen,
  initialMenu,
  menus,
  availableBalance,
  onClose,
  onNotify,
  onSuccess,
}: SelfConsumptionModalProps) {
  const baseId = useId();
  const titleId = `${baseId}-self-consume-modal-title`;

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
            Konsumsi Sendiri (Saldo Pendapatan Menu)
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

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-[#143628]">Saldo Pendapatan Tersedia:</span>
          <span className="font-extrabold text-sm text-[#143628]">
            Rp {availableBalance.toLocaleString("id-ID")}
          </span>
        </div>

        {isOpen && (
          <SelfConsumptionForm
            baseId={baseId}
            initialMenu={initialMenu}
            menus={menus}
            availableBalance={availableBalance}
            onClose={onClose}
            onNotify={onNotify}
            onSuccess={onSuccess}
          />
        )}
      </div>
    </KeuanganModalDialog>
  );
}
