"use client";

import type {
  MenuPricingModeType,
  RestaurantBalanceSummary,
} from "@/lib/restaurant-finance";
import type {
  FilteredFinancialSummary,
  KeuanganTimeFilter,
} from "../../_keuangan/types";

interface KeuanganSummaryCardsProps {
  timeFilter: KeuanganTimeFilter;
  onTimeFilterChange: (filter: KeuanganTimeFilter) => void;
  hasMenus: boolean;
  filteredFinancial: FilteredFinancialSummary;
  effectiveBalance: RestaurantBalanceSummary;
  onOpenCreateMenu: (defaultMode: MenuPricingModeType) => void;
  onOpenSaleModal: () => void;
  onOpenSelfConsumeModal: () => void;
  onOpenAddExpense: () => void;
}

export default function KeuanganSummaryCards({
  timeFilter,
  onTimeFilterChange,
  hasMenus,
  filteredFinancial,
  effectiveBalance,
  onOpenCreateMenu,
  onOpenSaleModal,
  onOpenSelfConsumeModal,
  onOpenAddExpense,
}: KeuanganSummaryCardsProps) {
  return (
    <>
      {/* Header Bar: Filter Periode & Tombol Aksi */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-600 mr-1">Periode:</span>
          {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => onTimeFilterChange(filter)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                timeFilter === filter
                  ? "bg-[#143628] text-white shadow-2xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {filter === "SEMUA" ? "Semua Waktu" : filter === "BULAN_INI" ? "Bulan Ini" : "Hari Ini"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
          <button
            type="button"
            onClick={() => onOpenCreateMenu("BELUM_BIASA")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
          >
            <span>+</span> Tambah Menu &amp; Hitungannya
          </button>

          {hasMenus && (
            <>
              <button
                type="button"
                onClick={onOpenSaleModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#143628] border border-emerald-300 text-xs font-bold rounded-lg transition cursor-pointer"
              >
                <span>+</span> Catat Penjualan Menu
              </button>
              <button
                type="button"
                onClick={onOpenSelfConsumeModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-lg transition cursor-pointer"
              >
                Konsumsi Sendiri (Saldo)
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition cursor-pointer"
          >
            <span>+</span> Catat Pengeluaran Dapur
          </button>
        </div>
      </div>

      {/* 3 Kartu Ringkasan Keuangan (Sama dengan Petani & Hub) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* 1. Total Pendapatan & Saldo Tersedia */}
        <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-700 shadow-2xs relative overflow-hidden">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              1. Pendapatan &amp; Saldo
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
              ↑ Saldo Tersedia
            </span>
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-2">
            Rp{" "}
            {(timeFilter === "SEMUA"
              ? effectiveBalance.availableBalance
              : Math.max(
                  0,
                  filteredFinancial.totalRevenue -
                    filteredFinancial.totalSelfConsumptionAmount -
                    filteredFinancial.totalExternalMenuOrderAmount
                )
            ).toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
            <span>
              Omzet Penjualan ({filteredFinancial.totalSoldPortions} porsi):{" "}
              <strong className="text-emerald-800">
                Rp {filteredFinancial.totalRevenue.toLocaleString("id-ID")}
              </strong>
            </span>
            {effectiveBalance.totalBalanceUsed > 0 && (
              <span>
                Terpakai Beli/Konsumsi:{" "}
                <strong className="text-amber-800">
                  -Rp{" "}
                  {(timeFilter === "SEMUA"
                    ? effectiveBalance.totalBalanceUsed
                    : filteredFinancial.totalSelfConsumptionAmount +
                      filteredFinancial.totalExternalMenuOrderAmount
                  ).toLocaleString("id-ID")}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* 2. Beban Laba Rugi (HPP Terjual + Operasional Dapur — Anti Double-Counting) */}
        <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-slate-500 shadow-2xs relative overflow-hidden">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              2. Beban Laba Rugi
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
              COGS + Ops
            </span>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            Rp {filteredFinancial.totalExpense.toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
            <span>
              HPP Porsi Terjual ({filteredFinancial.totalSoldPortions} porsi):{" "}
              <strong className="text-slate-800">
                Rp {filteredFinancial.totalCogsSold.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Operasional Dapur:{" "}
              <strong className="text-slate-800">
                Rp {filteredFinancial.totalManualExpense.toLocaleString("id-ID")}
              </strong>
            </span>
            <span className="text-[11px] text-slate-500">
              Belanja stok Hub &amp; porsi belum laku dicatat sebagai Aset Persediaan di bawah.
            </span>
          </div>
        </div>

        {/* 3. Untung Bersih (Laba Restoran) - State-aware + Target BEP */}
        <div
          className={`finance-card p-5 rounded-xl border-2 shadow-xs relative overflow-hidden ${
            filteredFinancial.netProfit >= 0
              ? "bg-emerald-50/40 border-[#143628]"
              : "bg-rose-50/50 border-rose-700"
          }`}
        >
          <div className="flex justify-between items-start gap-2">
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                filteredFinancial.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
              }`}
            >
              3. Laba Bersih Restoran
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                filteredFinancial.netProfit >= 0
                  ? "bg-emerald-100 text-[#143628] border-emerald-300"
                  : "bg-rose-100 text-rose-800 border-rose-300"
              }`}
            >
              {filteredFinancial.netProfit >= 0 ? "Margin" : "Defisit"}{" "}
              {filteredFinancial.profitMarginPercent}%
            </span>
          </div>
          <p
            className={`text-2xl font-black mt-2 ${
              filteredFinancial.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
            }`}
          >
            Rp {filteredFinancial.netProfit.toLocaleString("id-ID")}
          </p>
          <div className="text-[11px] mt-1.5 space-y-0.5 border-t border-slate-200/70 pt-1.5">
            <div className="flex justify-between text-slate-700">
              <span>Laba Kotor (Omzet − HPP):</span>
              <strong className="text-emerald-800">
                Rp {filteredFinancial.grossProfit.toLocaleString("id-ID")} ({filteredFinancial.grossMarginPercent}%)
              </strong>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Dikurangi Operasional Dapur:</span>
              <span>− Rp {filteredFinancial.totalManualExpense.toLocaleString("id-ID")}</span>
            </div>
            {filteredFinancial.bepRemainingPortions > 0 ? (
              <p className="text-[11px] font-semibold text-amber-800 pt-0.5">
                Target BEP: Butuh jual ±{filteredFinancial.bepRemainingPortions} porsi lagi untuk menutup biaya operasional.
              </p>
            ) : (
              <p className="text-[11px] font-medium text-slate-600 pt-0.5">
                Biaya HPP terjual &amp; operasional dapur periode ini sudah tertutup.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Ringkasan Aset Persediaan & Arus Kas Belanja (Terpisah dari Laba Rugi agar tidak double-counting) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
        <div className="bg-white rounded-lg border border-slate-200 p-3">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 block">
            Aset Stok Bahan Mentah
          </span>
          <p className="text-base font-extrabold text-[#143628] mt-0.5">
            Rp {filteredFinancial.remainingIngredientValue.toLocaleString("id-ID")}
          </p>
          <span className="text-[11px] text-slate-500">
            Nilai bahan baku tersisa di gudang dapur
          </span>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-3">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 block">
            Aset Stok Menu Belum Terjual
          </span>
          <p className="text-base font-extrabold text-blue-800 mt-0.5">
            Rp {filteredFinancial.unsoldMenuStockValue.toLocaleString("id-ID")}
          </p>
          <span className="text-[11px] text-slate-500">
            Modal HPP porsi menu yang masih tersedia
          </span>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-3">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 block">
            Arus Kas Belanja Bahan Hub
          </span>
          <p className="text-base font-extrabold text-slate-800 mt-0.5">
            Rp {filteredFinancial.totalHubOrderExpense.toLocaleString("id-ID")}
          </p>
          <span className="text-[11px] text-slate-500">
            Pengadaan stok ({filteredFinancial.orders.length} order) — bukan beban dobel
          </span>
        </div>
      </div>

      {/* Kartu Saldo Pendapatan Penjualan Menu & Konsumsi Sendiri */}
      <div className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Saldo Pendapatan Penjualan Menu
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-emerald-100 border border-white/20">
              Bisa untuk Konsumsi Sendiri &amp; Bayar Pesanan
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white">
            Rp {effectiveBalance.availableBalance.toLocaleString("id-ID")}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
            <span>
              Total Penjualan:{" "}
              <strong className="text-emerald-200">
                +Rp {effectiveBalance.totalMenuSalesRevenue.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Konsumsi Sendiri:{" "}
              <strong className="text-amber-200">
                -Rp {effectiveBalance.totalSelfConsumption.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Bayar Pesanan Bahan/Menu:{" "}
              <strong className="text-amber-200">
                -Rp{" "}
                {(
                  effectiveBalance.totalHubOrderPaidByBalance +
                  effectiveBalance.totalExternalMenuOrderPaidByBalance
                ).toLocaleString("id-ID")}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasMenus && (
            <button
              type="button"
              onClick={onOpenSelfConsumeModal}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-[#143628] text-xs font-bold shadow-xs transition cursor-pointer"
            >
              Konsumsi Sendiri dari Saldo
            </button>
          )}
        </div>
      </div>
    </>
  );
}
