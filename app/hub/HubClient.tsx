"use client";

import { useState, useEffect } from "react";
import { removeStoreProductAction } from "./actions";
import { deleteExpenseAction } from "@/app/actions/expense";
import ConfirmDialog from "@/components/ConfirmDialog";
import type {
  HubClientProps,
  HubExpenseItem,
  HubProduct,
  HubTab,
  ToastMessage,
} from "./_types";
import HubVerifikasiTab from "./_components/HubVerifikasiTab";
import HubEtalaseTab from "./_components/HubEtalaseTab";
import HubKeuanganTab from "./_components/HubKeuanganTab";
import VerifyProductModal from "./_components/VerifyProductModal";
import EditStoreProductModal from "./_components/EditStoreProductModal";
import AddExpenseModal from "./_components/AddExpenseModal";
import { computeFilteredFinancialData } from "./_utils";

export type { HubSalesItem, HubExpenseItem, BenchmarkItem } from "./_types";

export default function HubClient({
  unverifiedProducts,
  myStoreProducts,
  salesEvents,
  expenses,
  benchmarkPrices = [],
  hubUser,
}: HubClientProps) {
  const [activeTab, setActiveTab] = useState<HubTab>("VERIFIKASI");
  const [verifyingProduct, setVerifyingProduct] = useState<HubProduct | null>(null);
  const [removeTarget, setRemoveTarget] = useState<HubProduct | null>(null);
  const [editingProduct, setEditingProduct] = useState<HubProduct | null>(null);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<HubExpenseItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<ToastMessage | null>(null);

  const hubFinancialAll = computeFilteredFinancialData(salesEvents, expenses, "SEMUA", myStoreProducts);
  const availableHubBalance = Math.max(0, hubFinancialAll.netProfit);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const handleRemoveStore = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await removeStoreProductAction(productId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
    } catch (err) {
      console.error("Gagal menurunkan produk:", err);
      setMessage({ type: "error", text: "Terjadi gangguan saat menurunkan produk dari etalase." });
    } finally {
      setLoading(false);
      setRemoveTarget(null);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await deleteExpenseAction(id);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
    } catch (err) {
      console.error("Gagal menghapus pengeluaran:", err);
      setMessage({ type: "error", text: "Gagal menghapus pengeluaran toko." });
    } finally {
      setLoading(false);
      setDeleteExpenseTarget(null);
    }
  };

  const tabClass = (tab: HubTab) =>
    `flex-1 md:flex-initial whitespace-nowrap shrink-0 text-center px-3 py-1.5 rounded-lg transition cursor-pointer ${
      activeTab === tab
        ? "bg-white text-[#143628] font-bold shadow-2xs"
        : "text-stone-600 hover:text-stone-900"
    }`;

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-5 font-sans">
      {/* Header Dashboard Hub & Navigasi Seksi */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E5E2DA] pb-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
            Toko {hubUser.name} <span className="font-sans text-sm font-normal text-stone-500">(Hub Pedagang)</span>
          </h1>
          <p className="text-stone-500 text-xs sm:text-sm mt-1">
            Verifikasi komoditas petani, kelola etalase bahan untuk restoran, dan pantau margin laba bersih toko.
          </p>
        </div>

        {/* Tab Navigasi Halaman */}
        <div className="w-full md:w-auto max-w-full overflow-x-auto flex bg-[#F1EFE9] p-1 rounded-xl border border-[#E5E2DA] text-xs font-semibold shrink-0">
          <button type="button" onClick={() => setActiveTab("VERIFIKASI")} className={tabClass("VERIFIKASI")}>
            Antrean Masuk ({unverifiedProducts.length})
          </button>
          <button type="button" onClick={() => setActiveTab("ETALASE")} className={tabClass("ETALASE")}>
            Etalase Toko ({myStoreProducts.length})
          </button>
          <button type="button" onClick={() => setActiveTab("KEUANGAN")} className={tabClass("KEUANGAN")}>
            Laporan Keuangan
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] animate-in fade-in duration-150 ${
            message.type === "success"
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="opacity-80 hover:opacity-100 p-1 text-xs font-bold cursor-pointer"
            title="Tutup"
          >
            ✕
          </button>
        </div>
      )}

      {activeTab === "VERIFIKASI" && (
        <HubVerifikasiTab
          unverifiedProducts={unverifiedProducts}
          benchmarkPrices={benchmarkPrices}
          onVerify={setVerifyingProduct}
        />
      )}

      {activeTab === "ETALASE" && (
        <HubEtalaseTab
          myStoreProducts={myStoreProducts}
          onEdit={setEditingProduct}
          onRemove={setRemoveTarget}
        />
      )}

      {activeTab === "KEUANGAN" && (
        <HubKeuanganTab
          salesEvents={salesEvents}
          expenses={expenses}
          storeProducts={myStoreProducts}
          onAddExpense={() => setIsAddingExpense(true)}
          onDeleteExpense={setDeleteExpenseTarget}
        />
      )}

      <AddExpenseModal
        isOpen={isAddingExpense}
        onClose={() => setIsAddingExpense(false)}
        onToast={setMessage}
      />

      <ConfirmDialog
        isOpen={!!deleteExpenseTarget}
        title="Hapus Catatan Pengeluaran Toko?"
        description={`Biaya operasional "${deleteExpenseTarget?.title}" sebesar Rp ${deleteExpenseTarget?.amount.toLocaleString(
          "id-ID"
        )} akan dihapus dari catatan keuangan.`}
        confirmText="Hapus Biaya"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteExpenseTarget) handleDeleteExpense(deleteExpenseTarget.id);
        }}
        onCancel={() => setDeleteExpenseTarget(null)}
      />

      <VerifyProductModal
        product={verifyingProduct}
        benchmarkPrices={benchmarkPrices}
        availableBalance={availableHubBalance}
        onClose={() => setVerifyingProduct(null)}
        onToast={setMessage}
      />

      <ConfirmDialog
        isOpen={!!removeTarget}
        title="Turunkan dari Etalase Toko?"
        description={`Komoditas "${removeTarget?.name}" akan diturunkan dari etalase toko Anda. Data panen asli petani tetap aman.`}
        confirmText="Turunkan"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (removeTarget) handleRemoveStore(removeTarget.id);
        }}
        onCancel={() => setRemoveTarget(null)}
      />

      <EditStoreProductModal
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        onToast={setMessage}
      />
    </div>
  );
}
