"use client";

import { useState, useEffect } from "react";
import {
  deleteProductFarmerAction,
  markHarvestFinishedAction,
} from "./actions";
import { deleteExpenseAction } from "@/app/actions/expense";
import ConfirmDialog from "@/components/ConfirmDialog";
import HarvestCollectionSection from "./_components/HarvestCollectionSection";
import FinanceReportSection from "./_components/FinanceReportSection";
import AddExpenseModal from "./_components/AddExpenseModal";
import EditHarvestModal from "./_components/EditHarvestModal";
import NegotiationMarketModal from "./_components/NegotiationMarketModal";
import type {
  DeleteTarget,
  ExpenseItem,
  FinishTarget,
  PetaniClientProps,
  PetaniTab,
  Product,
  ToastMessage,
} from "./_types";

export type { ExpenseItem, IncomeEventItem, BenchmarkItem } from "./_types";

export default function PetaniClient({
  products,
  stats,
  expenses,
  incomeEvents,
  benchmarkPrices = [],
}: PetaniClientProps) {
  const [activeTab, setActiveTab] = useState<PetaniTab>("PANEN");
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<ToastMessage | null>(null);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [negotiationProduct, setNegotiationProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [finishTarget, setFinishTarget] = useState<FinishTarget | null>(null);

  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<ExpenseItem | null>(null);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const handleDelete = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await deleteProductFarmerAction(productId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
    } catch (err) {
      console.error("Gagal menghapus panen:", err);
      setMessage({
        type: "error",
        text: "Gagal memproses penghapusan panen. Silakan periksa koneksi Anda.",
      });
    } finally {
      setLoading(false);
      setDeleteTarget(null);
    }
  };

  const handleFinish = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await markHarvestFinishedAction(productId);
      setMessage({ type: res.success ? "success" : "error", text: res.message });
    } catch (err) {
      console.error("Gagal menutup stok panen:", err);
      setMessage({
        type: "error",
        text: "Terjadi gangguan saat menandai panen habis.",
      });
    } finally {
      setLoading(false);
      setFinishTarget(null);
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
      setMessage({
        type: "error",
        text: "Gagal menghapus pengeluaran. Silakan coba lagi.",
      });
    } finally {
      setLoading(false);
      setDeleteExpenseTarget(null);
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-6 font-sans">
      {/* Header & Navigasi Tab */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#E5E2DA] pb-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
            Dashboard Penjualan & Keuangan Petani
          </h1>
          <p className="text-stone-500 text-xs sm:text-sm mt-0.5">
            Kelola panen, pantau pesanan dari Toko Hub, dan periksa arus kas keuntungan bersih Anda.
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="w-full sm:w-auto max-w-full overflow-x-auto flex bg-[#F1EFE9] p-1 rounded-lg border border-[#E5E2DA]">
          <button
            type="button"
            onClick={() => setActiveTab("PANEN")}
            className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
              activeTab === "PANEN"
                ? "bg-white text-[#143628] font-bold shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Koleksi Panen ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("KEUANGAN")}
            className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
              activeTab === "KEUANGAN"
                ? "bg-white text-[#143628] font-bold shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Laporan Keuangan
          </button>
        </div>
      </div>

      {/* Pesan Notifikasi Feedback (Toast Konsisten) */}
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

      {activeTab === "PANEN" && (
        <HarvestCollectionSection
          products={products}
          stats={stats}
          benchmarkPrices={benchmarkPrices}
          showAddForm={showAddForm}
          onToggleAddForm={() => setShowAddForm((prev) => !prev)}
          onCloseAddForm={() => setShowAddForm(false)}
          onMessage={setMessage}
          onEditProduct={setEditingProduct}
          onConfigureNegotiation={setNegotiationProduct}
          onFinishProduct={setFinishTarget}
          onDeleteProduct={setDeleteTarget}
        />
      )}

      {activeTab === "KEUANGAN" && (
        <FinanceReportSection
          products={products}
          expenses={expenses}
          incomeEvents={incomeEvents}
          benchmarkPrices={benchmarkPrices}
          onOpenAddExpense={() => setIsAddingExpense(true)}
          onDeleteExpense={setDeleteExpenseTarget}
        />
      )}

      <AddExpenseModal
        isOpen={isAddingExpense}
        products={products}
        onClose={() => setIsAddingExpense(false)}
        onMessage={setMessage}
      />

      {/* Dialog Konfirmasi Hapus Pengeluaran */}
      <ConfirmDialog
        isOpen={!!deleteExpenseTarget}
        title="Hapus Catatan Pengeluaran?"
        description={`Catatan pengeluaran "${deleteExpenseTarget?.title}" sebesar Rp ${deleteExpenseTarget?.amount.toLocaleString(
          "id-ID"
        )} akan dihapus dari buku kas.`}
        confirmText="Hapus Pengeluaran"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteExpenseTarget) handleDeleteExpense(deleteExpenseTarget.id);
        }}
        onCancel={() => {
          if (!loading) setDeleteExpenseTarget(null);
        }}
      />

      {/* Dialog Konfirmasi Hapus / Arsip Panen */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={deleteTarget?.hasOrders ? "Arsipkan Hasil Panen?" : "Hapus Hasil Panen?"}
        description={
          deleteTarget?.hasOrders
            ? `Komoditas "${deleteTarget?.name}" sudah memiliki riwayat transaksi penjualan. Demi menjaga integritas pembukuan dan omzet, data panen ini akan diarsipkan (stok dikosongkan) dan tidak dihapus permanen.`
            : `Komoditas "${deleteTarget?.name}" belum memiliki transaksi dan akan dihapus secara permanen dari daftar panen Anda.`
        }
        confirmText={deleteTarget?.hasOrders ? "Arsipkan Panen" : "Hapus Permanen"}
        cancelText="Batal"
        isDanger={!deleteTarget?.hasOrders}
        isLoading={loading}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget.id);
        }}
        onCancel={() => {
          if (!loading) setDeleteTarget(null);
        }}
      />

      {/* Dialog Konfirmasi Tandai Panen Selesai / Habis */}
      <ConfirmDialog
        isOpen={!!finishTarget}
        title="Tandai Panen Selesai?"
        description={`Stok komoditas "${finishTarget?.name}" akan diset menjadi 0 dan ditandai habis. Produk ini tidak lagi ditawarkan ke Hub, tetapi riwayat penjualan Anda tetap tercatat.`}
        confirmText="Tutup Stok Panen"
        cancelText="Batal"
        isLoading={loading}
        onConfirm={() => {
          if (finishTarget) handleFinish(finishTarget.id);
        }}
        onCancel={() => {
          if (!loading) setFinishTarget(null);
        }}
      />

      <EditHarvestModal
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        onMessage={setMessage}
      />

      <NegotiationMarketModal
        product={negotiationProduct}
        onClose={() => setNegotiationProduct(null)}
        onMessage={setMessage}
      />
    </div>
  );
}
