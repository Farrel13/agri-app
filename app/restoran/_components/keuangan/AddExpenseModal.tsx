"use client";

import React, { useId, useState } from "react";
import { addExpenseAction } from "@/app/actions/expense";
import type { NotifyPayload } from "../../_keuangan/types";
import KeuanganModalDialog from "./KeuanganModalDialog";

const EXPENSE_PRESETS = [
  { label: "Gas LPG & Minyak Goreng", cat: "LOGISTIK" },
  { label: "Belanja Bumbu Pasar", cat: "BAHAN_DAPUR" },
  { label: "Gaji Karyawan / Pelayan", cat: "OPERASIONAL" },
  { label: "Listrik, Air & Kebersihan", cat: "OPERASIONAL" },
  { label: "Kemasan Box / Plastik", cat: "BAHAN_DAPUR" },
] as const;

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

interface AddExpenseFormProps {
  baseId: string;
  onClose: () => void;
  onNotify: (payload: NotifyPayload) => void;
  onSuccess: () => void;
}

function AddExpenseForm({
  baseId,
  onClose,
  onNotify,
  onSuccess,
}: AddExpenseFormProps) {
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseCost, setExpenseCost] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("BAHAN_DAPUR");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const res = await addExpenseAction({
      title: expenseTitle,
      amount: Number(expenseCost) || 0,
      category: expenseCategory,
      date: expenseDate,
      notes: expenseNotes,
    });

    setSubmitting(false);
    if (res.success) {
      onNotify({ type: "success", text: res.message });
      onClose();
      onSuccess();
    } else {
      onNotify({ type: "error", text: res.message });
    }
  };

  return (
    <>
      <div className="space-y-1">
        <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
          Pilih Cepat Pengeluaran Restoran / Warung:
        </span>
        <div className="flex flex-wrap gap-1">
          {EXPENSE_PRESETS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setExpenseTitle(item.label);
                setExpenseCategory(item.cat);
              }}
              className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
            >
              + {item.label}
            </button>
          ))}
        </div>
      </div>

      <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
        <div>
          <label
            htmlFor={`${baseId}-exp-title`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Keterangan Pengeluaran
          </label>
          <input
            id={`${baseId}-exp-title`}
            type="text"
            required
            placeholder="cth: Beli Gas LPG 12kg / Gaji Juru Masak"
            value={expenseTitle}
            onChange={(e) => setExpenseTitle(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${baseId}-exp-amount`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Jumlah Biaya (Rp)
            </label>
            <input
              id={`${baseId}-exp-amount`}
              type="number"
              required
              min="100"
              placeholder="cth: 150000"
              value={expenseCost}
              onChange={(e) => setExpenseCost(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-exp-cat`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Kategori
            </label>
            <select
              id={`${baseId}-exp-cat`}
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
            >
              <option value="BAHAN_DAPUR">Bahan Dapur &amp; Kemasan</option>
              <option value="OPERASIONAL">Operasional, Sewa &amp; Gaji</option>
              <option value="LOGISTIK">Gas, BBM &amp; Logistik</option>
              <option value="LAINNYA">Lain-lain</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${baseId}-exp-date`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Tanggal Pengeluaran
          </label>
          <input
            id={`${baseId}-exp-date`}
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
          />
        </div>

        <div>
          <label
            htmlFor={`${baseId}-exp-notes`}
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Catatan Tambahan <span className="text-slate-500 font-normal">(Opsional)</span>
          </label>
          <input
            id={`${baseId}-exp-notes`}
            type="text"
            placeholder="cth: Nota pembelian warung gas"
            value={expenseNotes}
            onChange={(e) => setExpenseNotes(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
          />
        </div>

        <div className="flex gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Menyimpan..." : "Simpan Pengeluaran"}
          </button>
        </div>
      </form>
    </>
  );
}

export default function AddExpenseModal({
  isOpen,
  onClose,
  onNotify,
  onSuccess,
}: AddExpenseModalProps) {
  const baseId = useId();
  const titleId = `${baseId}-exp-modal-title`;

  return (
    <KeuanganModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId={titleId}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-slate-200 pb-3">
          <h2 id={titleId} className="font-bold text-slate-900 text-sm">
            Catat Pengeluaran Operasional Dapur
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
            aria-label="Tutup dialog"
          >
            ✕
          </button>
        </div>

        {isOpen && (
          <AddExpenseForm
            baseId={baseId}
            onClose={onClose}
            onNotify={onNotify}
            onSuccess={onSuccess}
          />
        )}
      </div>
    </KeuanganModalDialog>
  );
}
