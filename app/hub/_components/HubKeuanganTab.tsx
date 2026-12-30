"use client";

import { useState, useMemo } from "react";
import type { HubExpenseItem, HubProduct, HubSalesItem, HubTimeFilter } from "../_types";
import { computeFilteredFinancialData, formatExpenseCategory } from "../_utils";

interface HubKeuanganTabProps {
  salesEvents: HubSalesItem[];
  expenses: HubExpenseItem[];
  storeProducts?: HubProduct[];
  onAddExpense: () => void;
  onDeleteExpense: (exp: HubExpenseItem) => void;
}

export default function HubKeuanganTab({
  salesEvents,
  expenses,
  storeProducts = [],
  onAddExpense,
  onDeleteExpense,
}: HubKeuanganTabProps) {
  const [timeFilter, setTimeFilter] = useState<HubTimeFilter>("SEMUA");

  const filteredFinancialData = useMemo(
    () => computeFilteredFinancialData(salesEvents, expenses, timeFilter, storeProducts),
    [salesEvents, expenses, timeFilter, storeProducts]
  );

  return (
    <section className="space-y-6">
      {/* Toolbar periode & biaya dalam satu wadah horizontal */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 rounded-xl border border-[#E5E2DA] shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-stone-500 mr-1">Periode:</span>
          {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setTimeFilter(filter)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                timeFilter === filter
                  ? "bg-[#143628] text-white shadow-2xs"
                  : "bg-[#F1EFE9] text-stone-700 hover:bg-stone-200"
              }`}
            >
              {filter === "SEMUA" ? "Semua Waktu" : filter === "BULAN_INI" ? "Bulan Ini" : "Hari Ini"}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onAddExpense}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
        >
          <span className="font-bold">+</span> Catat Biaya Operasional Toko
        </button>
      </div>

      {/* 3 Kartu Metrik Keuangan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* OMZET PENJUALAN LUNAS */}
        <div className="finance-card bg-white p-5 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-semibold text-stone-600">
              Omzet Penjualan Lunas
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] shrink-0">
              ↑ Pemasukan
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[#143628] mt-2">
            Rp {filteredFinancialData.totalRevenue.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-stone-500 mt-1">
            Dari {filteredFinancialData.sales.length} item pesanan terbayar/diproses
          </p>
          {filteredFinancialData.pendingRevenue > 0 && (
            <p className="text-[11px] font-semibold text-[#9A6A1B] mt-1">
              + Rp {filteredFinancialData.pendingRevenue.toLocaleString("id-ID")} menunggu pembayaran ({filteredFinancialData.pendingSales.length} item)
            </p>
          )}
        </div>

        {/* HPP PETANI & BIAYA OPERASIONAL */}
        <div className="finance-card bg-white p-5 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-semibold text-stone-600">
              HPP Petani &amp; Operasional
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F1EFE9] text-stone-700 border border-[#E5E2DA] shrink-0">
              ↓ Biaya
            </span>
          </div>
          <p className="text-2xl font-extrabold text-stone-900 mt-2">
            Rp {filteredFinancialData.totalExpense.toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-stone-500 mt-1.5 flex flex-col gap-0.5">
            <span>
              Beli dari Petani (HPP):{" "}
              <strong className="text-stone-800">
                Rp {filteredFinancialData.totalFarmerCost.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Operasional Toko:{" "}
              <strong className="text-stone-800">
                Rp {filteredFinancialData.totalManualExpense.toLocaleString("id-ID")}
              </strong>
            </span>
          </div>
        </div>

        {/* UNTUNG BERSIH (MARGIN TOKO) */}
        <div
          className={`finance-card p-5 rounded-xl border shadow-2xs ${
            filteredFinancialData.netProfit >= 0
              ? "bg-[#EBF1EC] border-[#C5D7CA]"
              : "bg-rose-50/70 border-rose-200"
          }`}
        >
          <div className="flex justify-between items-start gap-2">
            <span
              className={`text-xs font-semibold ${
                filteredFinancialData.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
              }`}
            >
              Laba Bersih Toko Hub
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                filteredFinancialData.netProfit >= 0
                  ? "bg-white text-[#143628] border-[#C5D7CA]"
                  : "bg-white text-rose-800 border-rose-200"
              }`}
            >
              {filteredFinancialData.netProfit >= 0 ? "Margin" : "Defisit"}{" "}
              {filteredFinancialData.profitMarginPercent}%
            </span>
          </div>
          <p
            className={`text-2xl font-extrabold mt-2 ${
              filteredFinancialData.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
            }`}
          >
            Rp {filteredFinancialData.netProfit.toLocaleString("id-ID")}
          </p>
          <div className="text-[11px] text-stone-700 mt-1.5 space-y-0.5 border-t border-[#C5D7CA]/70 pt-1.5">
            <div className="flex justify-between">
              <span>Laba Kotor (Omzet − HPP):</span>
              <strong className="text-[#143628]">
                Rp {filteredFinancialData.grossProfit.toLocaleString("id-ID")} ({filteredFinancialData.grossMarginPercent}%)
              </strong>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Dikurangi Operasional:</span>
              <span>− Rp {filteredFinancialData.totalManualExpense.toLocaleString("id-ID")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Ringkasan Aset Stok Etalase & Kesiapan Gudang */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500 block">
            Nilai Aset Stok Etalase
          </span>
          <p className="text-lg font-extrabold text-[#143628] mt-1">
            Rp {filteredFinancialData.inventoryAssetValue.toLocaleString("id-ID")}
          </p>
          <span className="text-[11px] text-stone-500">
            Nilai barang siap jual di etalase Hub
          </span>
        </div>
        <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500 block">
            Piutang Menunggu Bayar
          </span>
          <p className="text-lg font-extrabold text-[#9A6A1B] mt-1">
            Rp {filteredFinancialData.pendingRevenue.toLocaleString("id-ID")}
          </p>
          <span className="text-[11px] text-stone-500">
            {filteredFinancialData.pendingSales.length} item pesanan belum dilunasi restoran
          </span>
        </div>
        <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500 block">
            Peringatan Stok Menipis
          </span>
          <p
            className={`text-lg font-extrabold mt-1 ${
              filteredFinancialData.lowStockCount > 0 ? "text-rose-700" : "text-[#143628]"
            }`}
          >
            {filteredFinancialData.lowStockCount} Komoditas
          </p>
          <span className="text-[11px] text-stone-500">
            {filteredFinancialData.lowStockCount > 0
              ? "Stok ≤ 5 unit — segera restock dari petani"
              : "Semua komoditas aktif dalam kondisi aman"}
          </span>
        </div>
      </div>

      {/* Rincian Arus Kas Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tabel Penjualan Bahan (Pemasukan) */}
        <div className="bg-white rounded-xl border border-stone-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <span className="text-emerald-700 font-bold">↑</span> Rincian Penjualan Bahan ke Restoran
            </h3>
            <span className="text-xs text-stone-600 font-medium">
              {filteredFinancialData.sales.length} item
            </span>
          </div>

          {filteredFinancialData.sales.length === 0 ? (
            <div className="text-center py-8 text-stone-600 text-xs">
              Belum ada transaksi penjualan pada periode ini.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancialData.sales.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-md border border-stone-100 bg-stone-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900">
                      {item.productName}{" "}
                      <span className="text-stone-600 font-normal">
                        ({item.quantity} {item.unit})
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      {new Date(item.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      • Pemesan: <strong className="text-stone-800">{item.buyerName}</strong>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      Beli Rp {item.farmerCostPerUnit.toLocaleString("id-ID")} → Jual Rp{" "}
                      {item.pricePerUnit.toLocaleString("id-ID")}/{item.unit}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-bold text-emerald-700">
                      + Rp {item.revenue.toLocaleString("id-ID")}
                    </div>
                    <div className="text-[10px] text-stone-600">
                      Margin: Rp {item.netMargin.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Catatan Biaya Operasional Toko (Pengeluaran Mandiri) */}
        <div className="bg-white rounded-xl border border-stone-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <span className="text-stone-600 font-bold">↓</span> Riwayat Pembelian Panen &amp; Biaya Operasional
            </h3>
            <span className="text-xs text-stone-600 font-medium">
              {filteredFinancialData.manualExpenses.length} catatan
            </span>
          </div>

          {filteredFinancialData.manualExpenses.length === 0 ? (
            <div className="text-center py-8 text-stone-600 text-xs">
              Belum ada catatan biaya operasional toko. Klik{" "}
              <button
                type="button"
                onClick={onAddExpense}
                className="text-[#143628] font-bold underline cursor-pointer hover:text-[#0e271d]"
              >
                + Catat Biaya Operasional
              </button>{" "}
              untuk mencatat bensin armada atau plastik packing.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancialData.manualExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-2.5 rounded-md border border-stone-100 bg-stone-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                      <span>{exp.title}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-stone-200 text-stone-700">
                        {formatExpenseCategory(exp.category)}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      {new Date(exp.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {exp.notes ? ` • ${exp.notes}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-bold text-stone-900 text-right">
                      - Rp {exp.amount.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp)}
                      className="text-stone-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus biaya operasional ini"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
