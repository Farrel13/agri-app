"use client";

import React, { useId } from "react";
import ModalDialog from "@/components/ModalDialog";
import ProfitGuardAlert from "@/components/ProfitGuardAlert";
import type {
  MenuPricingModeType,
  RestaurantIngredientItem,
  RestaurantMenuItem,
} from "@/lib/restaurant-finance";
import { useRestaurantMenuForm } from "./restaurant-menu-modal/useRestaurantMenuForm";
import MenuBasicInfoSection from "./restaurant-menu-modal/MenuBasicInfoSection";
import MenuIngredientsSection from "./restaurant-menu-modal/MenuIngredientsSection";
import MenuExpenseSection from "./restaurant-menu-modal/MenuExpenseSection";
import MenuPricingAndSimulationSection from "./restaurant-menu-modal/MenuPricingAndSimulationSection";
import MenuClearanceAndAlertSection from "./restaurant-menu-modal/MenuClearanceAndAlertSection";

export interface RestaurantMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMenu?: RestaurantMenuItem | null;
  defaultPricingMode?: MenuPricingModeType;
  preselectedIngredient?: RestaurantIngredientItem | null;
  ingredients: RestaurantIngredientItem[];
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
  onSuccess?: (message: string) => void;
}

export default function RestaurantMenuModal({
  isOpen,
  onClose,
  editingMenu = null,
  defaultPricingMode = "BELUM_BIASA",
  preselectedIngredient = null,
  ingredients,
  onNotify,
  onSuccess,
}: RestaurantMenuModalProps) {
  const baseId = useId();
  const form = useRestaurantMenuForm({
    isOpen,
    onClose,
    editingMenu,
    defaultPricingMode,
    preselectedIngredient,
    ingredients,
    onNotify,
    onSuccess,
  });

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId={`${baseId}-menu-modal-title`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-slate-200 pb-3">
          <h2
            id={`${baseId}-menu-modal-title`}
            className="font-bold text-slate-900 text-sm sm:text-base"
          >
            {editingMenu
              ? `Edit Menu & Hitungan: ${editingMenu.name}`
              : "Tambah Menu Restoran / Warung Makan"}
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

        {!editingMenu && form.availableIngredients.length === 0 && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3 text-xs space-y-1"
          >
            <p className="font-bold">⚠️ Bahan untuk menu tidak ada!</p>
            <p className="text-[11px] leading-relaxed">
              Belum ada stok bahan pokok yang sampai/tersedia di restoran Anda.
              Selesaikan pesanan bahan baku dari Hub atau tambah stok bahan
              manual pada panel <strong>Stok Bahan Pokok</strong> terlebih
              dahulu sebelum membuat menu.
            </p>
          </div>
        )}

        {form.modalAlert && (
          <div
            role="alert"
            className="bg-rose-600 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
          >
            <span>{form.modalAlert}</span>
            <button
              type="button"
              onClick={() => form.setModalAlert(null)}
              className="text-white/80 hover:text-white font-bold cursor-pointer"
              aria-label="Tutup peringatan"
            >
              ✕
            </button>
          </div>
        )}

        <form method="POST" onSubmit={form.handleSubmitMenu} className="space-y-4">
          <MenuBasicInfoSection
            baseId={baseId}
            pricingMode={form.pricingMode}
            onPricingModeChange={form.setPricingMode}
            menuName={form.menuName}
            onMenuNameChange={form.setMenuName}
            menuCategory={form.menuCategory}
            onMenuCategoryChange={form.setMenuCategory}
            yieldUnit={form.yieldUnit}
            onYieldUnitChange={form.setYieldUnit}
            costPerPortion={form.modalPreview.costPerPortion}
          />

          <MenuIngredientsSection
            isEditing={Boolean(editingMenu)}
            ingredients={ingredients}
            availableIngredients={form.availableIngredients}
            selectedIngredients={form.selectedIngredients}
            selectedCount={form.selectedIngredientsDetail.length}
            selectedTotalCost={form.selectedIngredientTotalCost}
            onAddRow={form.handleAddIngredientRow}
            onChangeRow={form.handleChangeIngredientRow}
            onRemoveRow={form.handleRemoveIngredientRow}
          />

          <MenuExpenseSection
            baseId={baseId}
            pricingMode={form.pricingMode}
            yieldUnit={form.yieldUnit}
            unitCostInput={form.unitCostInput}
            onUnitCostChange={form.handleUnitCostChange}
            portionProduced={form.portionProduced}
            onPortionProducedChange={form.handlePortionProducedChange}
            expenseAmount={form.expenseAmount}
            onTotalExpenseChange={form.handleTotalExpenseChange}
            targetMarginPercent={form.targetMarginPercent}
            onTargetMarginChange={form.setTargetMarginPercent}
            onApplyRecommendedPrice={form.handleApplyRecommendedPrice}
            showExpenseBreakdown={form.showExpenseBreakdown}
            onToggleExpenseBreakdown={() =>
              form.setShowExpenseBreakdown((v) => !v)
            }
            mainIngredientCost={form.mainIngredientCost}
            onMainIngredientCostChange={form.setMainIngredientCost}
            spiceCost={form.spiceCost}
            onSpiceCostChange={form.setSpiceCost}
            gasOilCost={form.gasOilCost}
            onGasOilCostChange={form.setGasOilCost}
            packagingCost={form.packagingCost}
            onPackagingCostChange={form.setPackagingCost}
            laborOtherCost={form.laborOtherCost}
            onLaborOtherCostChange={form.setLaborOtherCost}
            breakdownSum={form.breakdownSum}
            onApplyBreakdown={form.handleApplyBreakdown}
          />

          <MenuPricingAndSimulationSection
            baseId={baseId}
            menuName={form.menuName}
            menuCategory={form.menuCategory}
            yieldUnit={form.yieldUnit}
            editingMenu={editingMenu}
            sellingPrice={form.sellingPrice}
            onSellingPriceChange={form.setSellingPrice}
            menuStock={form.menuStock}
            onMenuStockChange={form.setMenuStock}
            initialSoldCount={form.initialSoldCount}
            onInitialSoldCountChange={form.setInitialSoldCount}
            targetMarginPercent={form.targetMarginPercent}
            onApplyRecommendedPrice={() => form.handleApplyRecommendedPrice()}
            selectedIngredientsForAi={form.selectedIngredientsDetail.map(
              (item) => ({
                name: item.name,
                quantityUsed: item.quantityUsed,
                unit: item.unit,
                unitCost: item.unitCost,
                totalCost: item.totalCost,
              })
            )}
            selectedIngredientTotalCost={form.selectedIngredientTotalCost}
            modalPreview={form.modalPreview}
            onNotify={onNotify}
          />

          <MenuClearanceAndAlertSection
            editingMenu={editingMenu}
            isClearance={form.isClearance}
            onClearanceChange={form.setIsClearance}
            clearanceNote={form.clearanceNote}
            onClearanceNoteChange={form.setClearanceNote}
            exceedsHppThreshold={form.hppGuardPreview.exceeds25Pct}
            hppMarkupPct={form.hppGuardPreview.hppMarkupPct}
            effectiveThresholdPct={form.hppGuardPreview.effectiveThresholdPct}
            priceJustification={form.priceJustification}
            onPriceJustificationChange={form.setPriceJustification}
            priceProofUrl={form.priceProofUrl}
            proofUploading={form.proofUploading}
            onProofFileChange={form.handleProofFileChange}
          />

          <div>
            <label
              htmlFor={`${baseId}-menu-notes`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Catatan / Deskripsi Menu{" "}
              <span className="text-slate-500 font-normal">(Opsional)</span>
            </label>
            <input
              id={`${baseId}-menu-notes`}
              type="text"
              placeholder="cth: Pakai bahan kol & tomat dari Sentra Hub Cisarua"
              value={form.menuNotes}
              onChange={(e) => form.setMenuNotes(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          {form.profitGuardAlert && (
            <ProfitGuardAlert
              evaluation={form.profitGuardAlert}
              loading={form.submitting}
              onUseRecommendedAndSubmit={() => {
                const rec = form.profitGuardAlert!.recommendedPrice;
                form.setSellingPrice(String(rec));
                form.executeSubmitMenu(rec);
              }}
              onApplyRecommendedOnly={() => {
                form.setSellingPrice(
                  String(form.profitGuardAlert!.recommendedPrice)
                );
                form.setProfitGuardAlert(null);
              }}
              onKeepCurrentAndSubmit={() => form.executeSubmitMenu()}
              onDismiss={() => form.setProfitGuardAlert(null)}
            />
          )}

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
              disabled={form.submitting}
              className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {form.submitting
                ? "Menyimpan..."
                : editingMenu
                ? "Simpan Perubahan Menu"
                : "Simpan Menu & Hitungannya"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
