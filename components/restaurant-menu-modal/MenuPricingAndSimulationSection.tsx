"use client";

import AiPricingAdvisorBox from "@/components/AiPricingAdvisorBox";
import type { RestaurantMenuItem } from "@/lib/restaurant-finance";

interface MenuPricingAndSimulationSectionProps {
  baseId: string;
  menuName: string;
  menuCategory: string;
  yieldUnit: "porsi" | "pcs" | "potong";
  editingMenu: RestaurantMenuItem | null;
  sellingPrice: string;
  onSellingPriceChange: (val: string) => void;
  menuStock: string;
  onMenuStockChange: (val: string) => void;
  initialSoldCount: string;
  onInitialSoldCountChange: (val: string) => void;
  targetMarginPercent: string;
  onApplyRecommendedPrice: () => void;
  selectedIngredientsForAi: Array<{
    name: string;
    quantityUsed: number;
    unit: string;
    unitCost: number;
    totalCost: number;
  }>;
  selectedIngredientTotalCost: number;
  modalPreview: {
    costPerPortion: number;
    recommendedSellingPrice: number;
    expenseInput: number;
    portionsInput: number;
    soldInput: number;
    bepPortions: number;
    actualRevenue: number;
    actualNetFromExpense: number;
    projectedRevenue: number;
    projectedNetFromExpense: number;
    projectedRoiPercent: number;
  };
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

export default function MenuPricingAndSimulationSection({
  baseId,
  menuName,
  menuCategory,
  yieldUnit,
  editingMenu,
  sellingPrice,
  onSellingPriceChange,
  menuStock,
  onMenuStockChange,
  initialSoldCount,
  onInitialSoldCountChange,
  targetMarginPercent,
  onApplyRecommendedPrice,
  selectedIngredientsForAi,
  selectedIngredientTotalCost,
  modalPreview,
  onNotify,
}: MenuPricingAndSimulationSectionProps) {
  return (
    <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 space-y-3">
      <div className="text-xs font-bold text-[#143628]">
        2. Harga Jual per{" "}
        {yieldUnit === "pcs"
          ? "Pcs"
          : yieldUnit === "potong"
          ? "Potong"
          : "Menu / Porsi"}{" "}
        &amp; Rekomendasi AI
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${baseId}-selling-price`}
            className="block text-xs font-medium text-stone-700 mb-1"
          >
            Harga Jual per {yieldUnit} (Rp / {yieldUnit}){" "}
            <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-selling-price`}
            type="number"
            min="1"
            required
            placeholder="cth: 18000"
            value={sellingPrice}
            onChange={(e) => onSellingPriceChange(e.target.value)}
            className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-semibold"
          />
          {modalPreview.costPerPortion > 0 && (
            <div className="text-[11px] text-stone-600 mt-1 flex flex-wrap items-center gap-1.5">
              <span>
                HPP/{yieldUnit} ≈{" "}
                <strong>
                  Rp {modalPreview.costPerPortion.toLocaleString("id-ID")}
                </strong>
                . Saran (+{targetMarginPercent}%):{" "}
                <strong>
                  Rp{" "}
                  {modalPreview.recommendedSellingPrice.toLocaleString("id-ID")}
                </strong>
              </span>
              <button
                type="button"
                onClick={onApplyRecommendedPrice}
                className="px-1.5 py-0.5 rounded bg-[#143628] text-white text-[10px] font-semibold cursor-pointer"
              >
                Pakai
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div>
            <label
              htmlFor={`${baseId}-menu-stock`}
              className="block text-xs font-medium text-stone-700 mb-1"
            >
              Stok di Etalase ({yieldUnit})
            </label>
            <input
              id={`${baseId}-menu-stock`}
              type="number"
              min="0"
              max="1000000"
              value={menuStock}
              onChange={(e) => onMenuStockChange(e.target.value)}
              className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>
          {!editingMenu ? (
            <div>
              <label
                htmlFor={`${baseId}-initial-sold`}
                className="block text-xs font-medium text-stone-700 mb-1"
              >
                Sudah Terjual Berapa {yieldUnit}?
              </label>
              <input
                id={`${baseId}-initial-sold`}
                type="number"
                min="0"
                value={initialSoldCount}
                onChange={(e) => onInitialSoldCountChange(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
              />
            </div>
          ) : (
            <div className="flex flex-col justify-center bg-white/80 rounded-lg p-2 border border-emerald-200">
              <span className="text-[11px] text-stone-600">
                Terjual Saat Ini
              </span>
              <span className="text-sm font-bold text-stone-900">
                {editingMenu.soldCount} {yieldUnit}
              </span>
            </div>
          )}
        </div>
      </div>

      <AiPricingAdvisorBox
        menuName={menuName}
        category={menuCategory}
        yieldUnit={yieldUnit}
        portionProduced={modalPreview.portionsInput}
        ingredients={selectedIngredientsForAi}
        extraCost={Math.max(
          0,
          modalPreview.expenseInput - selectedIngredientTotalCost
        )}
        totalBatchHpp={modalPreview.expenseInput}
        hppPerUnit={modalPreview.costPerPortion}
        onSelectPrice={(price, labelInfo) => {
          onSellingPriceChange(String(price));
          if (labelInfo) {
            onNotify?.({
              type: "success",
              text: `Harga jual diisi Rp ${price.toLocaleString("id-ID")} dari rekomendasi AI (${labelInfo}).`,
            });
          }
        }}
      />

      <div className="bg-white rounded-lg border border-emerald-200 p-3 space-y-1.5 text-xs">
        <div className="font-bold text-[#143628] text-[11px] uppercase tracking-wide">
          Simulasi Pengeluaran → Pendapatan Menu Ini
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <span className="text-stone-600 block text-[11px]">
              Total Pengeluaran Menu
            </span>
            <span className="font-bold text-stone-900">
              Rp {modalPreview.expenseInput.toLocaleString("id-ID")}
            </span>
          </div>
          <div>
            <span className="text-stone-600 block text-[11px]">
              Titik Balik Modal (BEP)
            </span>
            <span className="font-bold text-stone-900">
              {modalPreview.bepPortions > 0
                ? `${modalPreview.bepPortions} ${yieldUnit} terjual`
                : "—"}
            </span>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="bg-stone-50 rounded-md p-2">
            <span className="text-[10px] text-stone-600 block">
              Total Pendapatan ({modalPreview.soldInput} {yieldUnit} terjual)
            </span>
            <span className="font-extrabold text-emerald-700 text-sm">
              Rp {modalPreview.actualRevenue.toLocaleString("id-ID")}
            </span>
            <span
              className={`block text-[11px] font-semibold ${
                modalPreview.actualNetFromExpense >= 0
                  ? "text-[#143628]"
                  : "text-rose-700"
              }`}
            >
              Dari pengeluaran:{" "}
              {modalPreview.actualNetFromExpense >= 0 ? "+" : ""}Rp{" "}
              {modalPreview.actualNetFromExpense.toLocaleString("id-ID")}
            </span>
          </div>

          <div className="bg-emerald-50/70 rounded-md p-2">
            <span className="text-[10px] text-stone-600 block">
              Jika Semua {modalPreview.portionsInput} {yieldUnit} Laku Terjual
            </span>
            <span className="font-extrabold text-emerald-700 text-sm">
              Rp {modalPreview.projectedRevenue.toLocaleString("id-ID")}
            </span>
            <span
              className={`block text-[11px] font-semibold ${
                modalPreview.projectedNetFromExpense >= 0
                  ? "text-[#143628]"
                  : "text-rose-700"
              }`}
            >
              Potensi bersih:{" "}
              {modalPreview.projectedNetFromExpense >= 0 ? "+" : ""}Rp{" "}
              {modalPreview.projectedNetFromExpense.toLocaleString("id-ID")} (
              {modalPreview.projectedRoiPercent}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
