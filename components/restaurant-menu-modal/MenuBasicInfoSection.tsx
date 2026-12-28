"use client";

import type { MenuPricingModeType } from "@/lib/restaurant-finance";

interface MenuBasicInfoSectionProps {
  baseId: string;
  pricingMode: MenuPricingModeType;
  onPricingModeChange: (mode: MenuPricingModeType) => void;
  menuName: string;
  onMenuNameChange: (val: string) => void;
  menuCategory: string;
  onMenuCategoryChange: (val: string) => void;
  yieldUnit: "porsi" | "pcs" | "potong";
  onYieldUnitChange: (unit: "porsi" | "pcs" | "potong") => void;
  costPerPortion: number;
}

export default function MenuBasicInfoSection({
  baseId,
  pricingMode,
  onPricingModeChange,
  menuName,
  onMenuNameChange,
  menuCategory,
  onMenuCategoryChange,
  yieldUnit,
  onYieldUnitChange,
  costPerPortion,
}: MenuBasicInfoSectionProps) {
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-xs font-bold text-slate-800 mb-1">
          Kebiasaan Menghitung Harga Jual di Tempat Makan Anda:
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label
            htmlFor={`${baseId}-mode-biasa`}
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
              pricingMode === "BIASA_HITUNG"
                ? "bg-sky-50 border-sky-600 ring-1 ring-sky-200"
                : "bg-white border-slate-200 hover:bg-slate-50"
            }`}
          >
            <input
              id={`${baseId}-mode-biasa`}
              type="radio"
              name="pricingMode"
              value="BIASA_HITUNG"
              checked={pricingMode === "BIASA_HITUNG"}
              onChange={() => onPricingModeChange("BIASA_HITUNG")}
              className="mt-0.5 accent-[#143628]"
            />
            <div className="text-xs">
              <span className="font-bold text-slate-900 block">
                Biasa Menghitung Harga Jual
              </span>
              <span className="text-[11px] text-slate-600">
                Hitung modal per {yieldUnit} &amp; target margin untuk
                menetapkan harga jual.
              </span>
            </div>
          </label>

          <label
            htmlFor={`${baseId}-mode-belum`}
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
              pricingMode === "BELUM_BIASA"
                ? "bg-amber-50 border-amber-600 ring-1 ring-amber-200"
                : "bg-white border-slate-200 hover:bg-slate-50"
            }`}
          >
            <input
              id={`${baseId}-mode-belum`}
              type="radio"
              name="pricingMode"
              value="BELUM_BIASA"
              checked={pricingMode === "BELUM_BIASA"}
              onChange={() => onPricingModeChange("BELUM_BIASA")}
              className="mt-0.5 accent-[#143628]"
            />
            <div className="text-xs">
              <span className="font-bold text-slate-900 block">
                Tidak Biasa / Belum Pernah
              </span>
              <span className="text-[11px] text-slate-600">
                Hitung langsung dari bahan &amp; pengeluaran per menu jadi
                pendapatan.
              </span>
            </div>
          </label>
        </div>
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${baseId}-menu-name`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Nama Menu <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-menu-name`}
            type="text"
            required
            placeholder="cth: Nasi Goreng Spesial / Ayam Potong"
            value={menuName}
            onChange={(e) => onMenuNameChange(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-menu-cat`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Kategori Menu
          </label>
          <select
            id={`${baseId}-menu-cat`}
            value={menuCategory}
            onChange={(e) => onMenuCategoryChange(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          >
            <option value="MAKANAN">Makanan Berat</option>
            <option value="MINUMAN">Minuman</option>
            <option value="CAMILAN">Camilan / Snack</option>
            <option value="PAKET">Paket Hemat</option>
            <option value="LAINNYA">Lainnya</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label
            htmlFor={`${baseId}-yield-unit`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Satuan Hitungan Jual
          </label>
          <select
            id={`${baseId}-yield-unit`}
            value={yieldUnit}
            onChange={(e) =>
              onYieldUnitChange(
                e.target.value === "pcs" || e.target.value === "potong"
                  ? e.target.value
                  : "porsi"
              )
            }
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-semibold"
          >
            <option value="porsi">Per Porsi (porsi)</option>
            <option value="pcs">Per Pcs (pcs)</option>
            <option value="potong">Per Potong (potong)</option>
          </select>
        </div>
        <div className="sm:col-span-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          HPP &amp; saran harga AI akan dihitung per{" "}
          <strong className="text-slate-900">{yieldUnit}</strong> (HPP saat ini:{" "}
          <strong className="text-[#143628]">
            Rp {costPerPortion.toLocaleString("id-ID")}/{yieldUnit}
          </strong>
          ).
        </div>
      </div>
    </>
  );
}
