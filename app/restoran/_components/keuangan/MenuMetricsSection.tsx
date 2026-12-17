"use client";

import { useId } from "react";
import {
  calculateMenuMetrics,
  MENU_CATEGORY_LABELS,
  type MenuPricingModeType,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";
import type { AllMenusTotals } from "../../_keuangan/types";

interface MenuMetricsSectionProps {
  menus: RestaurantMenuItem[];
  allMenusTotals: AllMenusTotals;
  onOpenCreateMenu: (defaultMode: MenuPricingModeType) => void;
  onOpenSaleModal: (menu: RestaurantMenuItem) => void;
  onOpenSelfConsumeModal: (menu: RestaurantMenuItem) => void;
  onEditMenu: (menu: RestaurantMenuItem) => void;
  onDeleteMenu: (menu: RestaurantMenuItem) => void;
}

export default function MenuMetricsSection({
  menus,
  allMenusTotals,
  onOpenCreateMenu,
  onOpenSaleModal,
  onOpenSelfConsumeModal,
  onEditMenu,
  onDeleteMenu,
}: MenuMetricsSectionProps) {
  const baseId = useId();

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2
            id={`${baseId}-menu-table-heading`}
            className="text-sm sm:text-base font-bold text-slate-900 flex flex-wrap items-center gap-2"
          >
            <span> Hitungan Keuangan per Menu Restoran / Warung Makan</span>
            <span className="text-[10px] bg-emerald-50 text-[#143628] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
              Pengeluaran → Pendapatan
            </span>
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenCreateMenu("BIASA_HITUNG")}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 transition cursor-pointer"
          >
            + Mode Biasa Hitung Harga
          </button>
          <button
            type="button"
            onClick={() => onOpenCreateMenu("BELUM_BIASA")}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#0e271d] transition cursor-pointer"
          >
            + Mode Dari Pengeluaran
          </button>
        </div>
      </div>

      {/* Banner Ringkasan Laba Kotor Menu & Nilai Stok Persediaan */}
      {menus.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <div>
            <span className="text-[11px] font-semibold text-slate-600 block">
              Total Modal Produksi Menu
            </span>
            <span className="text-base font-extrabold text-slate-900">
              Rp {allMenusTotals.totalMenuExpense.toLocaleString("id-ID")}
            </span>
            <span className="text-[10px] text-slate-500 block">
              Aset stok belum terjual: Rp {allMenusTotals.totalUnsoldStockValue.toLocaleString("id-ID")}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-slate-600 block">
              Omzet Terjual ({allMenusTotals.totalSoldPortions} porsi)
            </span>
            <span className="text-base font-extrabold text-emerald-700">
              Rp {allMenusTotals.totalActualRevenue.toLocaleString("id-ID")}
            </span>
            <span className="text-[10px] text-slate-500 block">
              HPP porsi terjual: Rp {allMenusTotals.totalSoldCogs.toLocaleString("id-ID")}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-slate-600 block">
              Laba Kotor Porsi Terjual
            </span>
            <span
              className={`text-base font-extrabold ${
                allMenusTotals.totalGrossProfit >= 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {allMenusTotals.totalGrossProfit >= 0 ? "+" : ""}Rp{" "}
              {allMenusTotals.totalGrossProfit.toLocaleString("id-ID")}
            </span>
            <span className="text-[10px] text-slate-600 block">
              Margin kotor {allMenusTotals.totalGrossMarginPercent}% per porsi terjual
            </span>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-slate-600 block">
              Estimasi Jika Semua Porsi Laku
            </span>
            <span className="text-base font-bold text-slate-800">
              Rp {allMenusTotals.totalProjectedRevenue.toLocaleString("id-ID")}
            </span>
            <span className="text-[10px] text-slate-600 block">
              Potensi laba: {allMenusTotals.totalProjectedNet >= 0 ? "+" : ""}Rp{" "}
              {allMenusTotals.totalProjectedNet.toLocaleString("id-ID")}
            </span>
          </div>
        </div>
      )}

      {/* Tabel Rincian per Menu */}
      {menus.length === 0 ? (
        <div className="text-center py-10 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
          <p className="text-sm font-bold text-slate-900">
            Belum ada menu restoran atau warung makan yang dicatat
          </p>
          <p className="text-xs text-slate-600 max-w-xl mx-auto">
            Tambahkan menu seperti <em>Nasi Goreng, Ayam Geprek, Soto Ayam, atau Es Teh</em>. Pilih
            apakah Anda sudah biasa menghitung harga jual ke pembeli, atau belum pernah — sistem akan
            otomatis menghitung dari pengeluaran per menu menjadi pendapatan.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onOpenCreateMenu("BELUM_BIASA")}
              className="px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg transition cursor-pointer"
            >
              + Tambah Menu Pertama
            </button>
          </div>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={`${baseId}-menu-table-heading`}
          className="overflow-x-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-[#143628]"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th scope="col" className="p-3 font-semibold">
                  Menu &amp; Cara Hitung
                </th>
                <th scope="col" className="p-3 font-semibold text-right">
                  Pengeluaran per Menu
                </th>
                <th scope="col" className="p-3 font-semibold text-right">
                  Harga Jual per Menu
                </th>
                <th scope="col" className="p-3 font-semibold text-center">
                  Porsi Terjual
                </th>
                <th scope="col" className="p-3 font-semibold text-right">
                  Total Pengeluaran → Pendapatan
                </th>
                <th scope="col" className="p-3 font-semibold text-center">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {menus.map((menu) => {
                const calc = calculateMenuMetrics({
                  expenseAmount: menu.expenseAmount,
                  sellingPrice: menu.sellingPrice,
                  portionProduced: menu.portionProduced,
                  soldCount: menu.soldCount,
                });

                return (
                  <tr key={menu.id} className="hover:bg-slate-50/70 transition">
                    <th scope="row" className="p-3 font-normal text-left align-top">
                      <div className="font-bold text-slate-900 text-sm">{menu.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {MENU_CATEGORY_LABELS[menu.category] || menu.category}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            menu.pricingMode === "BIASA_HITUNG"
                              ? "bg-sky-50 text-sky-900 border-sky-200"
                              : "bg-amber-50 text-amber-900 border-amber-200"
                          }`}
                        >
                          {menu.pricingMode === "BIASA_HITUNG"
                            ? "Biasa Hitung Harga Jual"
                            : "Dari Pengeluaran & Harga Jual"}
                        </span>
                      </div>
                      {menu.notes && (
                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-1">{menu.notes}</p>
                      )}
                    </th>

                    <td className="p-3 text-right align-top">
                      <div className="font-bold text-slate-900">
                        Rp {menu.expenseAmount.toLocaleString("id-ID")}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {menu.portionProduced} {menu.yieldUnit || "porsi"} (≈ Rp{" "}
                        {calc.costPerPortion.toLocaleString("id-ID")}/{menu.yieldUnit || "porsi"})
                      </div>
                    </td>

                    <td className="p-3 text-right align-top">
                      <div className="font-bold text-slate-900">
                        Rp {menu.sellingPrice.toLocaleString("id-ID")} / {menu.yieldUnit || "porsi"}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Balik modal: {calc.bepPortions} {menu.yieldUnit || "porsi"}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-medium">
                        Margin/{menu.yieldUnit || "porsi"}: Rp {calc.profitPerPortion.toLocaleString("id-ID")} (
                        {calc.unitMarginPercent}%)
                      </div>
                    </td>

                    <td className="p-3 text-center align-top">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {menu.soldCount} {menu.yieldUnit || "porsi"}
                      </div>
                      <div
                        className={`text-[10px] font-bold mt-0.5 ${
                          menu.stock <= 0 ? "text-rose-700" : "text-slate-600"
                        }`}
                      >
                        {menu.stock <= 0 ? `Habis (${menu.stock})` : `Stok: ${menu.stock}`}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-1 mt-1">
                        <button
                          type="button"
                          onClick={() => onOpenSaleModal(menu)}
                          className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-[#143628] text-[10px] font-bold border border-emerald-300 transition cursor-pointer"
                        >
                          + Catat Terjual
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSelfConsumeModal(menu)}
                          className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-300 transition cursor-pointer"
                          title="Konsumsi sendiri dari saldo pendapatan penjualan menu"
                        >
                          Konsumsi Sendiri
                        </button>
                      </div>
                    </td>

                    <td className="p-3 text-right align-top">
                      <div className="font-extrabold text-emerald-700 text-sm">
                        Rp {calc.actualRevenue.toLocaleString("id-ID")}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Dari Rp {menu.expenseAmount.toLocaleString("id-ID")} → Rp{" "}
                        {calc.actualRevenue.toLocaleString("id-ID")}
                      </div>
                      <div
                        className={`text-[11px] font-bold mt-0.5 ${
                          calc.actualNetFromExpense >= 0 ? "text-[#143628]" : "text-rose-700"
                        }`}
                      >
                        {calc.actualNetFromExpense >= 0 ? "Untung +" : "Selisih "}Rp{" "}
                        {calc.actualNetFromExpense.toLocaleString("id-ID")} (
                        {calc.revenueMultiplier}x)
                      </div>
                      {menu.soldCount === 0 && menu.portionProduced > 1 && (
                        <div className="text-[10px] text-slate-600 mt-0.5">
                          Proyeksi {menu.portionProduced} porsi: Rp{" "}
                          {calc.projectedRevenue.toLocaleString("id-ID")}
                        </div>
                      )}
                    </td>

                    <td className="p-3 text-center align-top">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditMenu(menu)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMenu(menu)}
                          className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-bold text-slate-900">
              <tr>
                <td className="p-3">Total Semua Menu ({menus.length} menu)</td>
                <td className="p-3 text-right text-slate-900">
                  Rp {allMenusTotals.totalMenuExpense.toLocaleString("id-ID")}
                </td>
                <td className="p-3 text-right text-slate-500 font-medium">—</td>
                <td className="p-3 text-center">{allMenusTotals.totalSoldPortions} porsi</td>
                <td className="p-3 text-right">
                  <div className="text-emerald-700">
                    Rp {allMenusTotals.totalActualRevenue.toLocaleString("id-ID")}
                  </div>
                  <div
                    className={`text-[11px] ${
                      allMenusTotals.totalActualNet >= 0 ? "text-[#143628]" : "text-rose-700"
                    }`}
                  >
                    Bersih: {allMenusTotals.totalActualNet >= 0 ? "+" : ""}Rp{" "}
                    {allMenusTotals.totalActualNet.toLocaleString("id-ID")}
                  </div>
                </td>
                <td className="p-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
