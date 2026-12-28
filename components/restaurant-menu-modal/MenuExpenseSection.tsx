"use client";

import type { MenuPricingModeType } from "@/lib/restaurant-finance";

interface MenuExpenseSectionProps {
  baseId: string;
  pricingMode: MenuPricingModeType;
  yieldUnit: "porsi" | "pcs" | "potong";
  unitCostInput: string;
  onUnitCostChange: (val: string) => void;
  portionProduced: string;
  onPortionProducedChange: (val: string) => void;
  expenseAmount: string;
  onTotalExpenseChange: (val: string) => void;
  targetMarginPercent: string;
  onTargetMarginChange: (val: string) => void;
  onApplyRecommendedPrice: (marginOverride?: number) => void;
  showExpenseBreakdown: boolean;
  onToggleExpenseBreakdown: () => void;
  mainIngredientCost: string;
  onMainIngredientCostChange: (val: string) => void;
  spiceCost: string;
  onSpiceCostChange: (val: string) => void;
  gasOilCost: string;
  onGasOilCostChange: (val: string) => void;
  packagingCost: string;
  onPackagingCostChange: (val: string) => void;
  laborOtherCost: string;
  onLaborOtherCostChange: (val: string) => void;
  breakdownSum: number;
  onApplyBreakdown: () => void;
}

export default function MenuExpenseSection({
  baseId,
  pricingMode,
  yieldUnit,
  unitCostInput,
  onUnitCostChange,
  portionProduced,
  onPortionProducedChange,
  expenseAmount,
  onTotalExpenseChange,
  targetMarginPercent,
  onTargetMarginChange,
  onApplyRecommendedPrice,
  showExpenseBreakdown,
  onToggleExpenseBreakdown,
  mainIngredientCost,
  onMainIngredientCostChange,
  spiceCost,
  onSpiceCostChange,
  gasOilCost,
  onGasOilCostChange,
  packagingCost,
  onPackagingCostChange,
  laborOtherCost,
  onLaborOtherCostChange,
  breakdownSum,
  onApplyBreakdown,
}: MenuExpenseSectionProps) {
  if (pricingMode === "BIASA_HITUNG") {
    return (
      <div className="bg-sky-50/50 border border-sky-200 rounded-xl p-3.5 space-y-3">
        <div className="text-xs font-bold text-sky-900">
          1. Hitungan Modal &amp; Pengeluaran Menu (Mode Biasa Menghitung)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor={`${baseId}-unit-cost`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Modal per {yieldUnit} (Rp)
            </label>
            <input
              id={`${baseId}-unit-cost`}
              type="number"
              min="0"
              placeholder="cth: 10000"
              value={unitCostInput}
              onChange={(e) => onUnitCostChange(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-portions-biasa`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Jumlah {yieldUnit} (Batch)
            </label>
            <input
              id={`${baseId}-portions-biasa`}
              type="number"
              min="1"
              required
              value={portionProduced}
              onChange={(e) => onPortionProducedChange(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-total-exp-biasa`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Total Pengeluaran Menu (Rp){" "}
              <span className="text-rose-700">*</span>
            </label>
            <input
              id={`${baseId}-total-exp-biasa`}
              type="number"
              min="0"
              required
              placeholder="cth: 200000"
              value={expenseAmount}
              onChange={(e) => onTotalExpenseChange(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-sky-200/70">
          <label
            htmlFor={`${baseId}-target-margin`}
            className="text-[11px] font-semibold text-sky-900"
          >
            Bantu Hitung Harga Jual (+Margin %):
          </label>
          <input
            id={`${baseId}-target-margin`}
            type="number"
            min="0"
            max="1000"
            value={targetMarginPercent}
            onChange={(e) => onTargetMarginChange(e.target.value)}
            className="w-16 border border-sky-300 rounded-md px-2 py-1 text-xs bg-white"
          />
          {[20, 30, 50, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => onApplyRecommendedPrice(pct)}
              className="px-2 py-1 rounded bg-white border border-slate-300 hover:bg-sky-100 text-[11px] font-semibold text-slate-800 cursor-pointer"
            >
              +{pct}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => onApplyRecommendedPrice()}
            className="px-2.5 py-1 rounded bg-[#143628] hover:bg-[#0e271d] text-white text-[11px] font-semibold cursor-pointer"
          >
            Hitung Harga Jual
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5 space-y-3">
      <div className="flex justify-between items-center gap-2">
        <span className="text-xs font-bold text-amber-900">
          1. Pengeluaran &amp; Hasil Batch Menu Ini
        </span>
        <button
          type="button"
          onClick={onToggleExpenseBreakdown}
          className="text-[11px] font-bold text-[#143628] underline cursor-pointer"
        >
          {showExpenseBreakdown
            ? "Tutup Rincian Tambahan"
            : "Tambah Rincian Biaya Lain"}
        </button>
      </div>

      {showExpenseBreakdown && (
        <div className="bg-white border border-amber-200 rounded-lg p-3 space-y-2.5">
          <p className="text-[11px] text-slate-600">
            Masukkan rincian biaya tambahan di luar bahan baku stok (opsional):
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <label
                htmlFor={`${baseId}-ing-main`}
                className="block text-[10px] font-medium text-slate-600 mb-0.5"
              >
                Bahan Utama
              </label>
              <input
                id={`${baseId}-ing-main`}
                type="number"
                min="0"
                placeholder="0"
                value={mainIngredientCost}
                onChange={(e) => onMainIngredientCostChange(e.target.value)}
                className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-ing-spice`}
                className="block text-[10px] font-medium text-slate-600 mb-0.5"
              >
                Bumbu &amp; Pelengkap
              </label>
              <input
                id={`${baseId}-ing-spice`}
                type="number"
                min="0"
                placeholder="0"
                value={spiceCost}
                onChange={(e) => onSpiceCostChange(e.target.value)}
                className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-ing-gas`}
                className="block text-[10px] font-medium text-slate-600 mb-0.5"
              >
                Minyak &amp; Gas Masak
              </label>
              <input
                id={`${baseId}-ing-gas`}
                type="number"
                min="0"
                placeholder="0"
                value={gasOilCost}
                onChange={(e) => onGasOilCostChange(e.target.value)}
                className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-ing-pack`}
                className="block text-[10px] font-medium text-slate-600 mb-0.5"
              >
                Kemasan / Bungkus
              </label>
              <input
                id={`${baseId}-ing-pack`}
                type="number"
                min="0"
                placeholder="0"
                value={packagingCost}
                onChange={(e) => onPackagingCostChange(e.target.value)}
                className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-ing-other`}
                className="block text-[10px] font-medium text-slate-600 mb-0.5"
              >
                Tenaga / Lainnya
              </label>
              <input
                id={`${baseId}-ing-other`}
                type="number"
                min="0"
                placeholder="0"
                value={laborOtherCost}
                onChange={(e) => onLaborOtherCostChange(e.target.value)}
                className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-700">
              Total Rincian: Rp {breakdownSum.toLocaleString("id-ID")}
            </span>
            <button
              type="button"
              onClick={onApplyBreakdown}
              className="px-2.5 py-1 rounded bg-[#143628] text-white text-[11px] font-semibold cursor-pointer"
            >
              Pakai Total Ini
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${baseId}-total-exp-belum`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Total HPP / Pengeluaran Batch (Rp){" "}
            <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-total-exp-belum`}
            type="number"
            min="0"
            required
            placeholder="cth: 150000"
            value={expenseAmount}
            onChange={(e) => onTotalExpenseChange(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-portions-belum`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Estimasi Jadi Berapa {yieldUnit}?
          </label>
          <input
            id={`${baseId}-portions-belum`}
            type="number"
            min="1"
            required
            value={portionProduced}
            onChange={(e) => onPortionProducedChange(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          />
        </div>
      </div>
    </div>
  );
}
