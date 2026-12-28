"use client";

import { useId, useState } from "react";
import ModalDialog from "@/components/ModalDialog";
import type { BenchmarkPriceInput } from "../../actions";
import type { SerializedBenchmarkPrice } from "../../_types";

interface BenchmarkFormModalProps {
  isOpen: boolean;
  editingBenchmark: SerializedBenchmarkPrice | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: BenchmarkPriceInput) => Promise<void>;
}

export default function BenchmarkFormModal({
  isOpen,
  editingBenchmark,
  loading,
  onClose,
  onSubmit,
}: BenchmarkFormModalProps) {
  const modalTitleId = useId();

  const [commodityName, setCommodityName] = useState(editingBenchmark?.commodityName ?? "");
  const [category, setCategory] = useState(editingBenchmark?.category ?? "SAYURAN");
  const [unit, setUnit] = useState(editingBenchmark?.unit ?? "kg");
  const [priceFarmer, setPriceFarmer] = useState(
    editingBenchmark ? editingBenchmark.priceFarmer.toString() : ""
  );
  const [priceConsumer, setPriceConsumer] = useState(
    editingBenchmark ? editingBenchmark.priceConsumer.toString() : ""
  );
  const [source, setSource] = useState(editingBenchmark?.source ?? "BPS");
  const [region, setRegion] = useState(editingBenchmark?.region ?? "Nasional");
  const [notes, setNotes] = useState(editingBenchmark?.notes ?? "");

  // Sinkronkan field form ketika target edit atau status buka berubah (pola React 19 tanpa setState-in-effect)
  const formSyncKey = `${isOpen ? "open" : "closed"}_${editingBenchmark?.id ?? "new"}`;
  const [prevSyncKey, setPrevSyncKey] = useState(formSyncKey);
  if (formSyncKey !== prevSyncKey) {
    setPrevSyncKey(formSyncKey);
    setCommodityName(editingBenchmark?.commodityName ?? "");
    setCategory(editingBenchmark?.category ?? "SAYURAN");
    setUnit(editingBenchmark?.unit ?? "kg");
    setPriceFarmer(editingBenchmark ? editingBenchmark.priceFarmer.toString() : "");
    setPriceConsumer(editingBenchmark ? editingBenchmark.priceConsumer.toString() : "");
    setSource(editingBenchmark?.source ?? "BPS");
    setRegion(editingBenchmark?.region ?? "Nasional");
    setNotes(editingBenchmark?.notes ?? "");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      commodityName,
      category,
      unit,
      priceFarmer: Number(priceFarmer),
      priceConsumer: Number(priceConsumer),
      source,
      region,
      notes,
    });
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId={modalTitleId}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-stone-100 pb-3">
          <div>
            <h1 id={modalTitleId} className="font-bold text-stone-900 text-sm">
              {editingBenchmark ? "Edit Harga Acuan Pemerintah" : "Tambah Harga Acuan Pemerintah"}
            </h1>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Input data acuan resmi BPS / Bapanas / Kemendag sebagai batas harga wajar
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal harga acuan"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer p-1"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Nama Komoditas Bahan Pangan
            </label>
            <input
              type="text"
              required
              placeholder="cth: Cabai Rawit Merah, Bawang Merah, Beras Medium"
              value={commodityName}
              onChange={(e) => setCommodityName(e.target.value)}
              className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
              >
                <option value="SEMBAKO">Sembako</option>
                <option value="SAYURAN">Sayuran</option>
                <option value="BUMBU">Bumbu</option>
                <option value="BUAH">Buah</option>
                <option value="DAGING_UNGGAS">Daging & Unggas</option>
                <option value="LAINNYA">Lainnya</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Satuan</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
              >
                <option value="kg">kg (Kilogram)</option>
                <option value="ikat">ikat</option>
                <option value="karung">karung</option>
                <option value="ton">ton</option>
                <option value="liter">liter</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Lembaga Sumber Data
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
              >
                <option value="BAPANAS">Badan Pangan Nasional (Bapanas)</option>
                <option value="BPS">BPS (Badan Pusat Statistik)</option>
                <option value="KEMENDAG">Kemendag (Kementerian Perdagangan)</option>
                <option value="DINAS_KETAHANAN_PANGAN">Dinas Ketahanan Pangan Pemda</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Wilayah Cakupan
              </label>
              <input
                type="text"
                required
                placeholder="cth: Nasional / Jawa Barat / DKI"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#EBF1EC] p-2.5 rounded-lg border border-[#C5D7CA]">
              <label className="block text-xs font-bold text-[#143628] mb-1">
                Harga Acuan Petani (Rp/{unit})
              </label>
              <input
                type="number"
                required
                min="100"
                placeholder="cth: 28000"
                value={priceFarmer}
                onChange={(e) => setPriceFarmer(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-bold"
              />
              <span className="text-[10px] text-stone-500 mt-0.5 block">Batas beli wajar dari petani</span>
            </div>

            <div className="bg-blue-50/60 p-2.5 rounded-lg border border-blue-200">
              <label className="block text-xs font-bold text-blue-900 mb-1">
                Harga Acuan Restoran / HET (Rp/{unit})
              </label>
              <input
                type="number"
                required
                min="100"
                placeholder="cth: 45000"
                value={priceConsumer}
                onChange={(e) => setPriceConsumer(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-bold"
              />
              <span className="text-[10px] text-stone-500 mt-0.5 block">Batas eceran tertinggi konsumen</span>
            </div>
          </div>

          {Number(priceFarmer) > 0 && Number(priceConsumer) > 0 && (
            <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs flex justify-between items-center">
              <span className="text-stone-600 font-medium">Margin Acuan Petani ke Resto:</span>
              <span className="font-bold text-[#143628]">
                Rp {(Number(priceConsumer) - Number(priceFarmer)).toLocaleString("id-ID")}{" "}
                (+{Math.round(((Number(priceConsumer) - Number(priceFarmer)) / Number(priceFarmer)) * 100)}%)
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Catatan Regulasi / Survei <span className="text-stone-400 font-normal">(Opsional)</span>
            </label>
            <input
              type="text"
              placeholder="cth: Perbadan No. 5 Tahun 2024 / Survei SP2KP BPS Pekan Ke-4"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] bg-white"
            />
          </div>

          <div className="flex gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 text-xs font-semibold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2 text-xs font-bold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {loading ? "Menyimpan..." : editingBenchmark ? "Simpan Perubahan" : "Tambahkan Harga Acuan"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
