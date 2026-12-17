"use client";

import type {
  RestaurantExpenseItem,
  RestaurantMenuSaleItem,
  RestaurantSelfConsumptionItem,
} from "@/lib/restaurant-finance";
import type { FilteredFinancialSummary } from "../../_keuangan/types";

interface CashflowHistorySectionProps {
  filteredFinancial: FilteredFinancialSummary;
  hasMenus: boolean;
  onOpenSaleModal: () => void;
  onOpenAddExpense: () => void;
  onOpenSelfConsumeModal: () => void;
  onDeleteSale: (sale: RestaurantMenuSaleItem) => void;
  onDeleteExpense: (expense: RestaurantExpenseItem) => void;
  onDeleteConsumption: (consumption: RestaurantSelfConsumptionItem) => void;
}

export default function CashflowHistorySection({
  filteredFinancial,
  hasMenus,
  onOpenSaleModal,
  onOpenAddExpense,
  onOpenSelfConsumeModal,
  onDeleteSale,
  onDeleteExpense,
  onDeleteConsumption,
}: CashflowHistorySectionProps) {
  return (
    <>
      {/* ========================================================= */}
      {/* ARUS KAS: RIWAYAT PENJUALAN MENU & PENGELUARAN DAPUR      */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tabel Pemasukan dari Penjualan Menu */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-emerald-700 font-bold">↑</span> Riwayat Penjualan Menu
            </h3>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.sales.length} catatan
            </span>
          </div>

          {filteredFinancial.sales.length === 0 ? (
            <div className="text-center py-8 text-slate-600 text-xs">
              Belum ada penjualan menu yang dicatat pada periode ini.
              {hasMenus && (
                <>
                  {" "}
                  Klik{" "}
                  <button
                    type="button"
                    onClick={onOpenSaleModal}
                    className="text-[#143628] font-bold underline cursor-pointer"
                  >
                    + Catat Penjualan Menu
                  </button>{" "}
                  untuk menambah pemasukan.
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancial.sales.map((sale) => (
                <div
                  key={sale.id}
                  className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900">
                      {sale.menuName}{" "}
                      <span className="text-slate-600 font-normal">({sale.portionsSold} porsi)</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {new Date(sale.soldAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      • Rp {sale.sellingPrice.toLocaleString("id-ID")}/porsi
                      {sale.notes ? ` • ${sale.notes}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-bold text-emerald-700 text-right">
                      + Rp {sale.totalRevenue.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSale(sale)}
                      className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus catatan penjualan ini"
                      aria-label={`Hapus penjualan ${sale.menuName}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Catatan Pengeluaran Operasional Dapur */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-slate-600 font-bold">↓</span> Pengeluaran Operasional Dapur
            </h3>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.manualExpenses.length} catatan
            </span>
          </div>

          {filteredFinancial.manualExpenses.length === 0 ? (
            <div className="text-center py-8 text-slate-600 text-xs">
              Belum ada catatan pengeluaran operasional dapur. Klik{" "}
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="text-[#143628] font-bold underline cursor-pointer"
              >
                + Catat Pengeluaran Dapur
              </button>{" "}
              untuk mencatat gas, listrik, gaji, atau sewa.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancial.manualExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span>{exp.title}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-200 text-slate-700">
                        {exp.category === "BAHAN_DAPUR"
                          ? "Bahan Dapur"
                          : exp.category === "OPERASIONAL"
                          ? "Operasional & Gaji"
                          : exp.category === "LOGISTIK"
                          ? "Gas / Logistik"
                          : "Lainnya"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {new Date(exp.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {exp.notes ? ` • ${exp.notes}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-bold text-slate-900 text-right">
                      - Rp {exp.amount.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp)}
                      className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus pengeluaran ini"
                      aria-label={`Hapus pengeluaran ${exp.title}`}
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

      {/* Riwayat Konsumsi Sendiri (Dipotong dari Saldo Pendapatan Menu) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-amber-700 font-bold">↘</span> Riwayat Konsumsi Sendiri (Saldo Pendapatan)
            </h3>
            <p className="text-[11px] text-slate-500">
              Porsi menu yang dikonsumsi sendiri oleh pemilik/staf restoran — mengurangi stok dan saldo pendapatan penjualan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.periodConsumptions.length} catatan ({filteredFinancial.totalSelfConsumptionPortions} porsi • Rp{" "}
              {filteredFinancial.totalSelfConsumptionAmount.toLocaleString("id-ID")})
            </span>
            {hasMenus && (
              <button
                type="button"
                onClick={onOpenSelfConsumeModal}
                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold cursor-pointer"
              >
                + Catat Konsumsi
              </button>
            )}
          </div>
        </div>

        {filteredFinancial.periodConsumptions.length === 0 ? (
          <div className="text-center py-6 text-slate-600 text-xs">
            Belum ada catatan konsumsi sendiri pada periode ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.periodConsumptions.map((c) => (
              <div
                key={c.id}
                className="p-2.5 rounded-lg border border-amber-100 bg-amber-50/40 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {c.menuName}{" "}
                    <span className="text-slate-600 font-normal">({c.portions} porsi)</span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {new Date(c.consumedAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    • Rp {c.unitPrice.toLocaleString("id-ID")}/porsi
                    {c.notes ? ` • ${c.notes}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="font-bold text-amber-900 text-right">
                    - Rp {c.totalAmount.toLocaleString("id-ID")}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteConsumption(c)}
                    className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                    title="Hapus catatan konsumsi sendiri ini"
                    aria-label={`Hapus konsumsi sendiri ${c.menuName}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Riwayat Pembelian Menu dari Restoran Lain (Otomatis Potong Saldo Pendapatan) */}
      {filteredFinancial.periodBalanceMenuOrders.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span className="text-amber-700 font-bold">↘</span> Pembelian Menu Restoran (Potong Saldo Pendapatan)
              </h3>
              <p className="text-[11px] text-slate-500">
                Pembelian menu dari etalase restoran lain menggunakan saldo pendapatan penjualan menu.
              </p>
            </div>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.periodBalanceMenuOrders.length} pesanan (Rp{" "}
              {filteredFinancial.totalExternalMenuOrderAmount.toLocaleString("id-ID")})
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.periodBalanceMenuOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-2.5 rounded-lg border border-amber-100 bg-amber-50/40 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    #{ord.orderNumber} • {ord.restaurant.name}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {ord.items.map((it) => `${it.menuName} x${it.quantity}`).join(", ")}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {new Date(ord.paidAt || ord.createdAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    {ord.tableOrNote ? ` • ${ord.tableOrNote}` : ""}
                  </div>
                </div>
                <div className="font-bold text-amber-900 shrink-0 text-right">
                  - Rp {ord.totalAmount.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Riwayat Belanja Bahan Baku ke Toko Hub (otomatis dari transaksi Order) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex justify-between items-center border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <span className="text-slate-600 font-bold" aria-hidden="true"></span> Belanja Bahan Baku dari Toko Hub
          </h3>
          <span className="text-xs text-slate-600 font-medium">
            {filteredFinancial.orders.length} pesanan (Rp{" "}
            {filteredFinancial.totalHubOrderExpense.toLocaleString("id-ID")})
          </span>
        </div>

        {filteredFinancial.orders.length === 0 ? (
          <div className="text-center py-6 text-slate-600 text-xs">
            Belum ada pesanan bahan baku lunas ke Toko Hub pada periode ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.orders.map((ord) => (
              <div
                key={ord.id}
                className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    #{ord.orderNumber} • {ord.hubName}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate" title={ord.itemsSummary}>
                    {ord.itemsSummary}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {new Date(ord.createdAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    • Status: {ord.status}
                  </div>
                </div>
                <div className="font-bold text-slate-900 shrink-0 text-right">
                  - Rp {ord.finalAmount.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
