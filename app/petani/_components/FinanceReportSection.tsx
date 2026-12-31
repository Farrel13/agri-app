"use client";

import { useState, useMemo } from "react";
import type {
  BenchmarkItem,
  ExpenseItem,
  IncomeEventItem,
  Product,
  TimeFilter,
} from "../_types";
import { filterFinanceByPeriod, getExpenseCategoryLabel } from "../_utils";

interface FinanceReportSectionProps {
  products: Product[];
  expenses: ExpenseItem[];
  incomeEvents: IncomeEventItem[];
  benchmarkPrices: BenchmarkItem[];
  onOpenAddExpense: () => void;
  onDeleteExpense: (expense: ExpenseItem) => void;
}

export default function FinanceReportSection({
  products,
  expenses,
  incomeEvents,
  benchmarkPrices,
  onOpenAddExpense,
  onDeleteExpense,
}: FinanceReportSectionProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("SEMUA");

  const filteredData = useMemo(
    () => filterFinanceByPeriod(incomeEvents, expenses, timeFilter, products),
    [incomeEvents, expenses, timeFilter, products]
  );

  return (
    <div className="space-y-6">
      {/* Header Bar: Filter Waktu & Tombol Catat Pengeluaran */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 rounded-xl border border-[#E5E2DA] shadow-2xs">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-stone-500 mr-1">Periode:</span>
          {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
            <button
              key={filter}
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
          onClick={onOpenAddExpense}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
        >
          <span>+</span> Catat Pengeluaran Baru
        </button>
      </div>

      {/* 3 Kartu Ringkasan Keuangan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Pendapatan */}
        <div className="finance-card bg-white p-5 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-semibold text-stone-600">
              Total Pendapatan
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] shrink-0">
              ↑ Pemasukan
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[#143628] mt-2">
            Rp {filteredData.totalRevenue.toLocaleString("id-ID")}
          </p>
          <p className="text-xs text-stone-500 mt-1">
            Dari {filteredData.incomes.length} transaksi penjualan hasil panen
          </p>
        </div>

        {/* Total Pengeluaran (HPP Terjual + Operasional Tambahan — Anti Double-Counting) */}
        <div className="finance-card bg-white p-5 rounded-xl border border-[#E5E2DA] shadow-2xs">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-semibold text-stone-600">
              Beban &amp; HPP Terjual
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F1EFE9] text-stone-700 border border-[#E5E2DA] shrink-0">
              ↓ Biaya
            </span>
          </div>
          <p className="text-2xl font-extrabold text-stone-900 mt-2">
            Rp {filteredData.totalExpense.toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-stone-500 mt-1.5 flex flex-col gap-0.5">
            <span>
              HPP Panen Terjual :{" "}
              <strong className="text-stone-800">
                Rp {filteredData.totalAutoCost.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Biaya Operasional Tambahan :{" "}
              <strong className="text-stone-800">
                Rp {filteredData.totalManualExpense.toLocaleString("id-ID")}
              </strong>
            </span>
            {filteredData.overlappedHppExpense > 0 && (
              <span className="text-[11px] text-[#143628] font-medium">
                ✓ Rp {filteredData.overlappedHppExpense.toLocaleString("id-ID")} biaya bertautan produk sudah tercakup di HPP (tidak dihitung 2x)
              </span>
            )}
          </div>
        </div>

        {/* Keuntungan Bersih */}
        <div
          className={`finance-card p-5 rounded-xl border shadow-2xs ${
            filteredData.netProfit >= 0
              ? "bg-[#EBF1EC] border-[#C5D7CA]"
              : "bg-rose-50/70 border-rose-200"
          }`}
        >
          <div className="flex justify-between items-start gap-2">
            <span
              className={`text-xs font-semibold ${
                filteredData.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
              }`}
            >
              Laba Bersih Terealisasi
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                filteredData.netProfit >= 0
                  ? "bg-white text-[#143628] border-[#C5D7CA]"
                  : "bg-white text-rose-800 border-rose-200"
              }`}
            >
              {filteredData.netProfit >= 0 ? "Margin" : "Defisit"}{" "}
              {filteredData.profitMarginPercent}%
            </span>
          </div>
          <p
            className={`text-2xl font-extrabold mt-2 ${
              filteredData.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
            }`}
          >
            Rp {filteredData.netProfit.toLocaleString("id-ID")}
          </p>
          <div className="text-[11px] text-stone-700 mt-1.5 space-y-0.5 border-t border-[#C5D7CA]/70 pt-1.5">
            <div className="flex justify-between">
              <span>Laba Kotor (Omzet − HPP):</span>
              <strong className="text-[#143628]">
                Rp {filteredData.grossProfit.toLocaleString("id-ID")} ({filteredData.grossMarginPercent}%)
              </strong>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Dikurangi Operasional:</span>
              <span>− Rp {filteredData.totalManualExpense.toLocaleString("id-ID")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Panel Aset Stok Panen Tersisa & Progress Titik Impas (BEP) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs space-y-2">
          <div className="flex justify-between items-center gap-2">
            <span className="text-xs font-bold text-stone-800">
              Progress Balik Modal (Titik Impas / BEP)
            </span>
            <span className="text-xs font-extrabold text-[#143628]">
              {filteredData.bepProgressPercent}%
            </span>
          </div>
          <div className="w-full h-2 bg-[#F1EFE9] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#143628] rounded-full transition-all"
              style={{ width: `${filteredData.bepProgressPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-stone-600">
            {filteredData.remainingToBep > 0 ? (
              <>
                Modal tertanam Rp {filteredData.totalInvestedCapital.toLocaleString("id-ID")} • butuh omzet{" "}
                <strong className="text-[#9A6A1B]">
                  Rp {filteredData.remainingToBep.toLocaleString("id-ID")}
                </strong>{" "}
                lagi untuk balik modal.
              </>
            ) : (
              <span className="text-[#143628] font-semibold">
                Modal produksi &amp; operasional sudah tertutup (BEP tercapai).
              </span>
            )}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-bold text-stone-800">
            Potensi Omzet dari Stok Panen Tersisa (Aset)
          </span>
          <p className="text-xl font-extrabold text-[#143628] mt-1">
            Rp {filteredData.remainingStockValue.toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-stone-600 mt-1">
            Termasuk stok titipan aktif di etalase Hub senilai{" "}
            <strong className="text-stone-800">
              Rp {filteredData.verifiedUnsoldValue.toLocaleString("id-ID")}
            </strong>{" "}
            (belum terjual ke restoran — bukan kerugian).
          </p>
        </div>
      </div>

      {/* Tabel Analisis Laba Kebutuhan Tanaman per Komoditas */}
      <div className="bg-white rounded-xl border border-[#E5E2DA] p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-[#E5E2DA]/80 pb-2.5">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Analisis Biaya Tanaman &amp; Keuntungan Bersih per Panen
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Perbandingan biaya modal kebutuhan tanaman (bibit, pupuk, upah) terhadap omzet dan
              pendapatan bersih yang Anda terima dari Toko Hub.
            </p>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="text-center py-6 text-stone-600 text-xs">
            Belum ada komoditas panen yang didaftarkan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-700 border-b border-stone-200">
                <tr>
                  <th className="p-2.5 font-semibold">Komoditas Panen</th>
                  <th className="p-2.5 font-semibold text-center">Stok / Terjual</th>
                  <th className="p-2.5 font-semibold text-right">Modal Kebutuhan</th>
                  <th className="p-2.5 font-semibold text-right">Harga Jual / Omzet</th>
                  <th className="p-2.5 font-semibold text-right">Pendapatan Bersih</th>
                  <th className="p-2.5 font-semibold text-center">Status & Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((p) => {
                  const costPerUnit = p.costFarmer || 0;
                  const soldQty = p.soldQuantity || 0;
                  const earned = p.totalEarned || 0;
                  const totalCostOfSold = soldQty * costPerUnit;
                  const netCropProfit = earned - totalCostOfSold;
                  const marginPct = earned > 0 ? Math.round((netCropProfit / earned) * 100) : 0;
                  const bench = benchmarkPrices.find(
                    (b) => b.commodityName.toLowerCase() === p.name.toLowerCase()
                  );

                  return (
                    <tr key={p.id} className="hover:bg-stone-50/70 transition">
                      <td className="p-2.5">
                        <div className="font-bold text-stone-900">{p.name}</div>
                        {p.isVerified && p.verifiedBy && (
                          <span className="text-[10px] text-[#143628] bg-[#EBF1EC] px-1.5 py-0.5 rounded border border-[#C5D7CA] inline-block mt-0.5 mr-1 font-semibold">
                            Dibeli {p.verifiedBy.name || "Toko Hub"}
                          </span>
                        )}
                        {bench && (
                          <span className="text-[10px] text-sky-900 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 inline-block mt-0.5">
                            Acuan {bench.source}: Rp {bench.priceFarmer.toLocaleString("id-ID")}/
                            {bench.unit}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        {p.isVerified ? (
                          <>
                            <div className="font-semibold text-[#143628]">
                              {soldQty} {p.unit} terjual
                            </div>
                            <span className="text-[10px] text-stone-600">
                              Stok Etalase Hub: {p.stock} {p.unit}
                            </span>
                          </>
                        ) : (
                          <>
                            <div className="font-semibold text-stone-800">
                              {soldQty} / {p.stock + soldQty} {p.unit}
                            </div>
                            <span className="text-[10px] text-stone-600">
                              Sisa: {p.stock} {p.unit}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="p-2.5 text-right">
                        <div className="font-semibold text-stone-800">
                          Rp {costPerUnit.toLocaleString("id-ID")} / {p.unit}
                        </div>
                        {soldQty > 0 && (
                          <div className="text-[10px] text-stone-600">
                            Modal Terjual: Rp {totalCostOfSold.toLocaleString("id-ID")}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-right">
                        <div className="font-bold text-stone-900">
                          Rp {p.priceFarmer.toLocaleString("id-ID")} / {p.unit}
                        </div>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Omzet: Rp {earned.toLocaleString("id-ID")}
                        </div>
                      </td>
                      <td className="p-2.5 text-right">
                        {soldQty > 0 ? (
                          <div>
                            <span
                              className={`font-black text-sm ${
                                netCropProfit >= 0 ? "text-[#143628]" : "text-rose-700"
                              }`}
                            >
                              Rp {netCropProfit.toLocaleString("id-ID")}
                            </span>
                            <div className="text-[10px] text-stone-600">
                              {netCropProfit >= 0 ? "Untung Bersih" : "Rugi Bersih"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-stone-600 italic">
                            Belum ada pembelian
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        {soldQty > 0 ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              netCropProfit > 0
                                ? "bg-emerald-100 text-[#143628] border border-emerald-300"
                                : netCropProfit === 0
                                ? "bg-stone-100 text-stone-700 border border-stone-300"
                                : "bg-rose-100 text-rose-800 border border-rose-300"
                            }`}
                          >
                            {netCropProfit > 0
                              ? `Untung (+${marginPct}%)`
                              : netCropProfit === 0
                              ? "Balik Modal (0%)"
                              : `Rugi (${marginPct}%)`}
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-amber-50 text-amber-800 border border-amber-200">
                            Menunggu Pembelian Hub
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Rincian Arus Kas: Tabel Pemasukan & Tabel Pengeluaran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tabel Pemasukan dari Panen Terjual */}
        <div className="bg-white rounded-xl border border-stone-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <span className="text-emerald-700 font-bold">↑</span> Riwayat Penjualan Panen
            </h3>
            <span className="text-xs text-stone-600 font-medium">
              {filteredData.incomes.length} item
            </span>
          </div>

          {filteredData.incomes.length === 0 ? (
            <div className="text-center py-8 text-stone-600 text-xs">
              Belum ada transaksi penjualan pada periode ini.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredData.incomes.map((inc) => (
                <div
                  key={inc.id}
                  className="p-2.5 rounded-md border border-stone-100 bg-stone-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900">
                      {inc.productName}{" "}
                      <span className="text-stone-600 font-normal">
                        ({inc.quantity} {inc.unit})
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      {new Date(inc.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      • {inc.orderNumber} • @ Rp {inc.pricePerUnit.toLocaleString("id-ID")}/{inc.unit}
                    </div>
                    {inc.costAuto > 0 && (
                      <div className="text-[11px] text-stone-600">
                        Modal: Rp {inc.costAuto.toLocaleString("id-ID")} (Rp{" "}
                        {inc.costPerUnit.toLocaleString("id-ID")}/{inc.unit})
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-bold text-emerald-700">
                      + Rp {inc.revenue.toLocaleString("id-ID")}
                    </div>
                    <div className="text-[10px] text-stone-600">
                      Untung: Rp {inc.net.toLocaleString("id-ID")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Catatan Pengeluaran Biaya */}
        <div className="bg-white rounded-xl border border-stone-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <span className="text-stone-600 font-bold">↓</span> Catatan Pengeluaran Tani
            </h3>
            <span className="text-xs text-stone-600 font-medium">
              {filteredData.manualExpenses.length} catatan
            </span>
          </div>

          {filteredData.manualExpenses.length === 0 ? (
            <div className="text-center py-8 text-stone-600 text-xs">
              Belum ada catatan pengeluaran mandiri. Klik{" "}
              <button
                onClick={onOpenAddExpense}
                className="text-[#143628] font-bold underline cursor-pointer"
              >
                + Catat Pengeluaran
              </button>{" "}
              untuk menambah bon pupuk/bibit.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredData.manualExpenses.map((exp) => {
                const isCoveredByHpp = Boolean(
                  exp.productId && filteredData.productIdsWithHpp.has(exp.productId)
                );
                return (
                <div
                  key={exp.id}
                  className="p-2.5 rounded-md border border-stone-100 bg-stone-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900 flex flex-wrap items-center gap-1.5">
                      <span>{exp.title}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-stone-200 text-stone-700">
                        {getExpenseCategoryLabel(exp.category)}
                      </span>
                      {isCoveredByHpp && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          title="Biaya ini ditautkan ke panen yang sudah memiliki HPP sehingga tidak dipotong dua kali"
                        >
                          Tercakup di HPP
                        </span>
                      )}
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
                    <div
                      className={`font-bold text-right ${
                        isCoveredByHpp ? "text-stone-400 line-through" : "text-stone-900"
                      }`}
                    >
                      - Rp {exp.amount.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp)}
                      className="text-stone-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus pengeluaran ini"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
