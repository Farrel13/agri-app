"use client";

import type { RestaurantIngredientItem } from "@/lib/restaurant-finance";

export interface SelectedIngredientRow {
  ingredientId: string;
  quantityUsed: string;
}

interface MenuIngredientsSectionProps {
  isEditing: boolean;
  ingredients: RestaurantIngredientItem[];
  availableIngredients: RestaurantIngredientItem[];
  selectedIngredients: SelectedIngredientRow[];
  selectedCount: number;
  selectedTotalCost: number;
  onAddRow: () => void;
  onChangeRow: (idx: number, patch: Partial<SelectedIngredientRow>) => void;
  onRemoveRow: (idx: number) => void;
}

export default function MenuIngredientsSection({
  isEditing,
  ingredients,
  availableIngredients,
  selectedIngredients,
  selectedCount,
  selectedTotalCost,
  onAddRow,
  onChangeRow,
  onRemoveRow,
}: MenuIngredientsSectionProps) {
  if (isEditing) {
    return (
      <div className="bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-[11px] text-stone-600">
        Untuk menambah pemakaian bahan stok dapur pada menu yang sudah ada,
        gunakan tombol <strong>Pakai ke Menu</strong> pada panel Stok Bahan
        Pokok.
      </div>
    );
  }

  return (
    <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-stone-900">
            Bahan Pokok dari Stok Restoran{" "}
            <span className="text-rose-700">*</span>
          </div>
          <p className="text-[11px] text-stone-600">
            Pilih bahan yang sudah sampai di restoran. Stok berkurang otomatis
            &amp; menjadi acuan HPP.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddRow}
          disabled={availableIngredients.length === 0}
          className="px-2.5 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] disabled:bg-stone-300 text-white text-[11px] font-semibold transition cursor-pointer shrink-0"
        >
          + Pakai Bahan Stok
        </button>
      </div>

      {availableIngredients.length === 0 ? (
        <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-dashed border-rose-300 rounded-lg px-3 py-2">
          Bahan untuk menu tidak ada. Selesaikan pesanan Hub atau tambah stok
          bahan manual terlebih dahulu.
        </p>
      ) : selectedIngredients.length === 0 ? (
        <p className="text-[11px] text-stone-600 bg-white border border-dashed border-stone-300 rounded-lg px-3 py-2">
          Klik <strong>+ Pakai Bahan Stok</strong> untuk memilih bahan baku yang
          dipakai membuat menu ini (wajib minimal 1 bahan).
        </p>
      ) : (
        <div className="space-y-2">
          {selectedIngredients.map((row, idx) => {
            const ing = ingredients.find((i) => i.id === row.ingredientId);
            const qty = Math.max(0, Number(row.quantityUsed) || 0);
            const lineCost = ing ? Math.round(qty * ing.costPerUnit) : 0;
            const isOver = ing ? qty > ing.remainingQty : false;

            return (
              <div
                key={`${row.ingredientId}-${idx}`}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white border border-stone-200 rounded-lg p-2"
              >
                <div className="sm:col-span-6">
                  <select
                    aria-label={`Pilih bahan ${idx + 1}`}
                    value={row.ingredientId}
                    onChange={(e) =>
                      onChangeRow(idx, { ingredientId: e.target.value })
                    }
                    className="w-full border border-stone-300 rounded-md p-1.5 text-xs bg-white"
                  >
                    {availableIngredients.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name} — sisa {opt.remainingQty} {opt.unit} (Rp{" "}
                        {opt.costPerUnit.toLocaleString("id-ID")}/{opt.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    aria-label={`Jumlah bahan ${idx + 1}`}
                    value={row.quantityUsed}
                    onChange={(e) =>
                      onChangeRow(idx, { quantityUsed: e.target.value })
                    }
                    className={`w-full border rounded-md p-1.5 text-xs ${
                      isOver
                        ? "border-rose-500 bg-rose-50"
                        : "border-stone-300 bg-white"
                    }`}
                  />
                  <span className="text-[11px] font-medium text-stone-600 shrink-0">
                    {ing?.unit || ""}
                  </span>
                </div>

                <div className="sm:col-span-2 text-right">
                  <span className="text-xs font-bold text-stone-900">
                    Rp {lineCost.toLocaleString("id-ID")}
                  </span>
                  {isOver && (
                    <span className="block text-[10px] font-semibold text-rose-700">
                      Melebihi sisa ({ing?.remainingQty})
                    </span>
                  )}
                </div>

                <div className="sm:col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() => onRemoveRow(idx)}
                    className="px-2 py-1 rounded text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    aria-label="Hapus baris bahan"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap justify-between items-center text-xs pt-1 px-1">
            <span className="text-stone-600">
              Total HPP Bahan Baku Terpilih ({selectedCount} bahan):
            </span>
            <span className="font-extrabold text-[#143628]">
              Rp {selectedTotalCost.toLocaleString("id-ID")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
