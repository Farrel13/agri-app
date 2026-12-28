"use client";

import { useState } from "react";
import { addExpenseAction } from "@/app/actions/expense";
import ModalDialog from "@/components/ModalDialog";
import type { Product, ToastMessage } from "../_types";
import { EXPENSE_QUICK_TEMPLATES } from "../_utils";

interface AddExpenseModalProps {
  isOpen: boolean;
  products: Product[];
  onClose: () => void;
  onMessage: (msg: ToastMessage | null) => void;
}

export default function AddExpenseModal({
  isOpen,
  products,
  onClose,
  onMessage,
}: AddExpenseModalProps) {
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("BIBIT_PUPUK");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseProductId, setExpenseProductId] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      onMessage(null);

      const res = await addExpenseAction({
        title: expenseTitle,
        amount: Number(expenseAmount),
        category: expenseCategory,
        date: expenseDate,
        notes: expenseNotes,
        productId: expenseProductId || undefined,
      });

      if (res.success) {
        onMessage({ type: "success", text: res.message });
        onClose();
        setExpenseTitle("");
        setExpenseAmount("");
        setExpenseNotes("");
        setExpenseProductId("");
      } else {
        onMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mencatat pengeluaran:", err);
      onMessage({ type: "error", text: "Terjadi kesalahan saat mencatat pengeluaran." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Catat Pengeluaran Baru"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-stone-200 pb-3">
          <h1 className="font-bold text-stone-900 text-sm">Catat Pengeluaran Baru</h1>
          <button
            type="button"
            aria-label="Tutup modal pengeluaran"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Template Cepat Pengeluaran Tani */}
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
            Pilih Cepat Kategori Pengeluaran:
          </span>
          <div className="flex flex-wrap gap-1">
            {EXPENSE_QUICK_TEMPLATES.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setExpenseTitle(item.label);
                  setExpenseCategory(item.cat);
                }}
                className="text-[11px] px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 transition cursor-pointer"
              >
                + {item.label}
              </button>
            ))}
          </div>
        </div>

        <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Keterangan Pengeluaran
            </label>
            <input
              type="text"
              required
              placeholder="cth: Beli Pupuk NPK 50kg / Bibit Cabai"
              value={expenseTitle}
              onChange={(e) => setExpenseTitle(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Tautkan ke Komoditas Panen <span className="text-stone-400 font-normal">(Opsional)</span>
            </label>
            <select
              value={expenseProductId}
              onChange={(e) => setExpenseProductId(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
            >
              <option value="">Kebun Umum / Seluruh Tanaman</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Sisa Stok: {p.stock} {p.unit})
                </option>
              ))}
            </select>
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
                placeholder="cth: 250000"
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
                <option value="BIBIT_PUPUK">Bibit & Pupuk</option>
                <option value="OPERASIONAL">Upah & Operasional</option>
                <option value="LOGISTIK">Logistik / Bensin</option>
                <option value="LAINNYA">Lain-lain</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Tanggal Biaya</label>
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
              placeholder="cth: Bon toko pertanian Berkah Makmur"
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
              {loading ? "Menyimpan..." : "Simpan Pengeluaran"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
