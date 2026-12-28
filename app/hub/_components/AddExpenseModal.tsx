"use client";

import { useState } from "react";
import ModalDialog from "@/components/ModalDialog";
import { addExpenseAction } from "@/app/actions/expense";
import type { ToastMessage } from "../_types";

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

export default function AddExpenseModal({
  isOpen,
  onClose,
  onToast,
}: AddExpenseModalProps) {
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("OPERASIONAL");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      onToast(null);

      const res = await addExpenseAction({
        title: expenseTitle,
        amount: Number(expenseAmount),
        category: expenseCategory,
        date: expenseDate,
        notes: expenseNotes,
      });

      if (res.success) {
        onToast({ type: "success", text: res.message });
        onClose();
        setExpenseTitle("");
        setExpenseAmount("");
        setExpenseNotes("");
      } else {
        onToast({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mencatat pengeluaran:", err);
      onToast({
        type: "error",
        text: "Terjadi gangguan saat mencatat biaya operasional toko.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Catat Biaya Operasional Toko"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-stone-200 pb-3">
          <h1 className="font-bold text-stone-900 text-sm">Catat Biaya Operasional Toko</h1>
          <button
            type="button"
            aria-label="Tutup modal biaya operasional"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Keterangan Biaya
            </label>
            <input
              type="text"
              required
              placeholder="cth: Bensin Kurir Armada / Plastik Packing"
              value={expenseTitle}
              onChange={(e) => setExpenseTitle(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Jumlah Biaya (Rp)
              </label>
              <input
                type="number"
                required
                min="100"
                placeholder="cth: 50000"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Kategori</label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white"
              >
                <option value="LOGISTIK">Bensin & Kurir</option>
                <option value="OPERASIONAL">Operasional & Packing</option>
                <option value="LAINNYA">Lain-lain</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Catatan Tambahan <span className="text-stone-400 font-normal">(Opsional)</span>
            </label>
            <input
              type="text"
              placeholder="cth: Pengantaran pesanan ke resto Senopati"
              value={expenseNotes}
              onChange={(e) => setExpenseNotes(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          <div className="flex gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
            >
              {loading ? "Menyimpan..." : "Simpan Biaya"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
