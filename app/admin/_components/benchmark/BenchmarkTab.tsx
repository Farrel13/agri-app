"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  BenchmarkPriceInput,
  createBenchmarkPriceAction,
  deleteBenchmarkPriceAction,
  seedStandardBenchmarkPricesAction,
  updateBenchmarkPriceAction,
} from "../../actions";
import type { SerializedBenchmarkPrice, ToastMessage } from "../../_types";
import BenchmarkFormModal from "./BenchmarkFormModal";

interface BenchmarkTabProps {
  benchmarkList: SerializedBenchmarkPrice[];
  onBenchmarkListChange: React.Dispatch<React.SetStateAction<SerializedBenchmarkPrice[]>>;
  onNotify: (msg: ToastMessage | null) => void;
}

export default function BenchmarkTab({
  benchmarkList,
  onBenchmarkListChange,
  onNotify,
}: BenchmarkTabProps) {
  const router = useRouter();
  const [searchBenchmark, setSearchBenchmark] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBenchmark, setEditingBenchmark] = useState<SerializedBenchmarkPrice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedBenchmarkPrice | null>(null);
  const [confirmSeed, setConfirmSeed] = useState(false);

  const filteredBenchmarks = benchmarkList.filter((b) => {
    const q = searchBenchmark.toLowerCase().trim();
    const matchQuery =
      !q ||
      b.commodityName.toLowerCase().includes(q) ||
      (b.notes && b.notes.toLowerCase().includes(q));
    const matchSource = sourceFilter === "ALL" || b.source === sourceFilter;
    const matchCategory = categoryFilter === "ALL" || b.category === categoryFilter;
    return matchQuery && matchSource && matchCategory;
  });

  const openAddModal = () => {
    setEditingBenchmark(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: SerializedBenchmarkPrice) => {
    setEditingBenchmark(item);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingBenchmark(null);
  };

  const handleSaveBenchmark = async (payload: BenchmarkPriceInput) => {
    try {
      setLoading(true);
      onNotify(null);

      const res = editingBenchmark
        ? await updateBenchmarkPriceAction(editingBenchmark.id, payload)
        : await createBenchmarkPriceAction(payload);

      if (res.success) {
        onNotify({ text: res.message, success: true });
        closeModal();
        router.refresh();
      } else {
        onNotify({ text: res.message, success: false });
      }
    } catch {
      onNotify({ text: "Terjadi kesalahan saat menyimpan harga acuan.", success: false });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBenchmark = async (id: string) => {
    try {
      setLoading(true);
      const res = await deleteBenchmarkPriceAction(id);
      if (res.success) {
        onNotify({ text: res.message, success: true });
        onBenchmarkListChange((prev) => prev.filter((b) => b.id !== id));
      } else {
        onNotify({ text: res.message, success: false });
      }
    } catch {
      onNotify({ text: "Gagal menghapus harga acuan.", success: false });
    } finally {
      setLoading(false);
      setDeleteTarget(null);
    }
  };

  const handleSeedStandard = async () => {
    try {
      setLoading(true);
      onNotify(null);
      const res = await seedStandardBenchmarkPricesAction();
      if (res.success) {
        onNotify({ text: res.message, success: true });
        router.refresh();
      } else {
        onNotify({ text: res.message, success: false });
      }
    } catch {
      onNotify({ text: "Gagal memuat preset acuan.", success: false });
    } finally {
      setLoading(false);
      setConfirmSeed(false);
    }
  };

  return (
    <>
      <div className="space-y-4">
        {/* Header & Aksi */}
        <div className="bg-white rounded-lg border border-stone-200 p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <span>Pusat Harga Acuan Pangan Pemerintah</span>
              <span className="text-xs bg-[#EBF1EC] text-[#143628] font-bold px-2.5 py-0.5 rounded-full">
                Acuan Resmi
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmSeed(true)}
              disabled={loading}
              className="px-3 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Muat 13 komoditas pangan pokok nasional dari BPS & Bapanas secara instan"
            >
              <span>Muat Acuan BPS/Bapanas Standar</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 text-xs font-bold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg transition shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>+ Tambah Harga Acuan</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white p-3.5 rounded-lg border border-stone-200 shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">Total Komoditas Terdaftar</span>
            <p className="text-xl font-bold text-stone-900 mt-1">{benchmarkList.length} Komoditas</p>
            <span className="text-[11px] text-stone-400">Dalam basis data acuan</span>
          </div>
          <div className="bg-white p-3.5 rounded-lg border border-stone-200 shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">Sumber Bapanas (HAP)</span>
            <p className="text-xl font-bold text-[#143628] mt-1">
              {benchmarkList.filter((b) => b.source === "BAPANAS").length} Komoditas
            </p>
            <span className="text-[11px] text-stone-400">Badan Pangan Nasional</span>
          </div>
          <div className="bg-white p-3.5 rounded-lg border border-stone-200 shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">Sumber BPS (Statistik)</span>
            <p className="text-xl font-bold text-blue-700 mt-1">
              {benchmarkList.filter((b) => b.source === "BPS").length} Komoditas
            </p>
            <span className="text-[11px] text-stone-400">Survei Produsen & Konsumen</span>
          </div>
          <div className="bg-white p-3.5 rounded-lg border border-stone-200 shadow-2xs">
            <span className="text-xs font-medium text-stone-500 block">Kemendag & Pemda (HET)</span>
            <p className="text-xl font-bold text-purple-700 mt-1">
              {benchmarkList.filter(
                (b) => b.source === "KEMENDAG" || b.source === "DINAS_KETAHANAN_PANGAN"
              ).length}{" "}
              Komoditas
            </p>
            <span className="text-[11px] text-stone-400">Kementerian & Dinas Pangan</span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-lg border border-stone-200 p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Cari komoditas atau catatan acuan (cth: Cabai, Beras, BPS)..."
              value={searchBenchmark}
              onChange={(e) => setSearchBenchmark(e.target.value)}
              className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
            />
          </div>
          <div className="flex gap-2">
            <select
              aria-label="Filter Lembaga Sumber"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
            >
              <option value="ALL">Semua Lembaga Sumber</option>
              <option value="BAPANAS">Bapanas</option>
              <option value="BPS">BPS</option>
              <option value="KEMENDAG">Kemendag</option>
              <option value="DINAS_KETAHANAN_PANGAN">Dinas Ketahanan Pangan</option>
            </select>

            <select
              aria-label="Filter Kategori Komoditas"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
            >
              <option value="ALL">Semua Kategori</option>
              <option value="SEMBAKO">Sembako</option>
              <option value="SAYURAN">Sayuran</option>
              <option value="BUMBU">Bumbu</option>
              <option value="BUAH">Buah</option>
              <option value="DAGING_UNGGAS">Daging & Unggas</option>
              <option value="LAINNYA">Lainnya</option>
            </select>
          </div>
        </div>

        {/* Table Data */}
        <div className="bg-white rounded-lg border border-stone-200 overflow-hidden shadow-2xs">
          {filteredBenchmarks.length === 0 ? (
            <div className="p-8 text-center text-stone-500 text-xs space-y-2">
              <p className="font-semibold text-stone-700">
                Belum ada data harga acuan pemerintah yang sesuai filter.
              </p>
              <p className="text-stone-400">
                Klik &quot;Muat Acuan BPS/Bapanas Standar&quot; untuk memasukkan 13 bahan pangan pokok nasional otomatis, atau klik &quot;+ Tambah Harga Acuan&quot;.
              </p>
              <button
                type="button"
                onClick={() => setConfirmSeed(true)}
                className="mt-3 px-3 py-1.5 bg-[#143628] text-white text-xs font-semibold rounded-lg hover:bg-[#0e271d] cursor-pointer"
              >
                Muat Sekarang
              </button>
            </div>
          ) : (
            <div className="scroll-fade-x cv-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50/80 border-b border-stone-200 text-stone-700">
                  <tr>
                    <th className="p-3 font-semibold">Komoditas & Kategori</th>
                    <th className="p-3 font-semibold">Lembaga Sumber</th>
                    <th className="p-3 font-semibold text-right">Acuan Petani (Beli Hub)</th>
                    <th className="p-3 font-semibold text-right">Acuan Konsumen (HET Resto)</th>
                    <th className="p-3 font-semibold text-center">Margin Wajar</th>
                    <th className="p-3 font-semibold">Wilayah & Dasar Regulasi</th>
                    <th className="p-3 font-semibold text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredBenchmarks.map((item) => {
                    const marginRp = item.priceConsumer - item.priceFarmer;
                    const marginPct =
                      item.priceFarmer > 0 ? Math.round((marginRp / item.priceFarmer) * 100) : 0;
                    return (
                      <tr key={item.id} className="hover:bg-stone-50/50 transition">
                        <td className="p-3">
                          <div className="font-bold text-stone-900 text-xs">{item.commodityName}</div>
                          <span className="text-[10px] text-stone-500 font-medium bg-stone-100 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                            {item.category} • Satuan: {item.unit}
                          </span>
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.source === "BAPANAS"
                                ? "bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA]"
                                : item.source === "BPS"
                                ? "bg-blue-100 text-blue-800 border border-blue-200"
                                : item.source === "KEMENDAG"
                                ? "bg-purple-100 text-purple-800 border border-purple-200"
                                : "bg-amber-100 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {item.source}
                          </span>
                          <div className="text-[10px] text-stone-400 mt-0.5">
                            {item.region || "Nasional"}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <div className="font-bold text-[#143628]">
                            Rp {item.priceFarmer.toLocaleString("id-ID")}
                          </div>
                          <div className="text-[10px] text-stone-400">per {item.unit}</div>
                        </td>
                        <td className="p-3 text-right">
                          <div className="font-bold text-stone-900">
                            Rp {item.priceConsumer.toLocaleString("id-ID")}
                          </div>
                          <div className="text-[10px] text-stone-400">per {item.unit}</div>
                        </td>
                        <td className="p-3 text-center">
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                            +Rp {marginRp.toLocaleString("id-ID")} (+{marginPct}%)
                          </span>
                        </td>
                        <td className="p-3 max-w-55">
                          <div className="text-[11px] text-stone-600 truncate" title={item.notes || "-"}>
                            {item.notes || "-"}
                          </div>
                          <div className="text-[10px] text-stone-400 mt-0.5">
                            Update:{" "}
                            {new Date(item.updatedAt).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="px-2 py-1 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded transition cursor-pointer"
                              title="Ubah harga acuan"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="px-2 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded transition cursor-pointer"
                              title="Hapus acuan"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <BenchmarkFormModal
        isOpen={isModalOpen}
        editingBenchmark={editingBenchmark}
        loading={loading}
        onClose={closeModal}
        onSubmit={handleSaveBenchmark}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Hapus Data Harga Acuan?"
        description={`Harga acuan pemerintah untuk "${deleteTarget?.commodityName}" (Sumber: ${deleteTarget?.source}) akan dihapus dari sistem.`}
        confirmText="Hapus Acuan"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteTarget) handleDeleteBenchmark(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        isOpen={confirmSeed}
        title="Muat Acuan Standar BPS & Bapanas?"
        description="Daftar komoditas acuan resmi standar BPS & Bapanas Nasional akan dimuat ke dalam sistem."
        confirmText="Muat Sekarang"
        cancelText="Batal"
        isLoading={loading}
        onConfirm={handleSeedStandard}
        onCancel={() => setConfirmSeed(false)}
      />
    </>
  );
}
