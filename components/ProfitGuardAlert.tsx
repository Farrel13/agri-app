"use client";

import type { ProfitGuardResult } from "@/lib/profit-guard";

interface ProfitGuardAlertProps {
  evaluation: ProfitGuardResult;
  loading?: boolean;
  onUseRecommendedAndSubmit: () => void;
  onApplyRecommendedOnly: () => void;
  onKeepCurrentAndSubmit: () => void;
  onDismiss: () => void;
}

export default function ProfitGuardAlert({
  evaluation,
  loading = false,
  onUseRecommendedAndSubmit,
  onApplyRecommendedOnly,
  onKeepCurrentAndSubmit,
  onDismiss,
}: ProfitGuardAlertProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 text-xs space-y-2.5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-amber-950 text-xs sm:text-sm">
            Peringatan Laba Bersih: Harga Jual Terlalu Rendah
          </p>
          <p className="text-[11px] text-amber-900 mt-0.5 leading-relaxed">
            {evaluation.reason}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup peringatan harga"
          className="text-amber-700 hover:text-amber-950 p-1 font-bold cursor-pointer shrink-0"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="rounded-lg bg-white/80 border border-rose-200 p-2.5 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-rose-700 block">
            Harga Anda Saat Ini
          </span>
          <p className="text-sm font-extrabold text-rose-700">
            Rp {evaluation.sellingPrice.toLocaleString("id-ID")} / {evaluation.unitLabel}
          </p>
          <p className="text-[11px] text-slate-600">
            Laba Kotor:{" "}
            <strong>
              {evaluation.grossProfitPerUnit >= 0 ? "+" : ""}Rp{" "}
              {evaluation.grossProfitPerUnit.toLocaleString("id-ID")}
            </strong>
          </p>
          <p className="text-[11px] text-rose-700 font-semibold">
            Est. Laba Bersih:{" "}
            {evaluation.netProfitPerUnit >= 0 ? "+" : ""}Rp{" "}
            {evaluation.netProfitPerUnit.toLocaleString("id-ID")} ({evaluation.netMarginPct}%)
          </p>
        </div>

        <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-2.5 space-y-0.5">
          <span className="text-[10px] font-bold uppercase text-[#143628] block">
            Harga Rekomendasi Menguntungkan
          </span>
          <p className="text-sm font-extrabold text-[#143628]">
            Rp {evaluation.recommendedPrice.toLocaleString("id-ID")} / {evaluation.unitLabel}
          </p>
          <p className="text-[11px] text-slate-700">
            Laba Kotor:{" "}
            <strong className="text-emerald-800">
              +Rp {evaluation.recommendedGrossProfit.toLocaleString("id-ID")}
            </strong>
          </p>
          <p className="text-[11px] text-[#143628] font-bold">
            Est. Laba Bersih: +Rp {evaluation.recommendedNetProfit.toLocaleString("id-ID")} (+
            {evaluation.recommendedNetMarginPct}%)
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={loading}
          onClick={onUseRecommendedAndSubmit}
          className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
        >
          {loading
            ? "Menyimpan..."
            : `Pakai Rp ${evaluation.recommendedPrice.toLocaleString("id-ID")} & Simpan`}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onApplyRecommendedOnly}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-[#143628] border border-emerald-300 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
        >
          Ubah Harga Saja
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onKeepCurrentAndSubmit}
          className="px-2.5 py-1.5 rounded-lg text-amber-900 hover:bg-amber-100 font-medium text-xs transition cursor-pointer disabled:opacity-50"
        >
          Tetap Simpan Harga Lama
        </button>
      </div>
    </div>
  );
}
