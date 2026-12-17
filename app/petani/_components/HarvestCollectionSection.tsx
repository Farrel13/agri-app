"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import QuickAddHarvestForm from "./QuickAddHarvestForm";
import type {
  BenchmarkItem,
  DeleteTarget,
  FinishTarget,
  HarvestFilter,
  PetaniStats,
  Product,
  ToastMessage,
} from "../_types";

interface HarvestCollectionSectionProps {
  products: Product[];
  stats: PetaniStats;
  benchmarkPrices: BenchmarkItem[];
  showAddForm: boolean;
  onToggleAddForm: () => void;
  onCloseAddForm: () => void;
  onMessage: (msg: ToastMessage | null) => void;
  onEditProduct: (product: Product) => void;
  onFinishProduct: (target: FinishTarget) => void;
  onDeleteProduct: (target: DeleteTarget) => void;
}

export default function HarvestCollectionSection({
  products,
  stats,
  benchmarkPrices,
  showAddForm,
  onToggleAddForm,
  onCloseAddForm,
  onMessage,
  onEditProduct,
  onFinishProduct,
  onDeleteProduct,
}: HarvestCollectionSectionProps) {
  const [harvestFilter, setHarvestFilter] = useState<HarvestFilter>("SEMUA");

  const filteredProducts = useMemo(() => {
    if (harvestFilter === "AKTIF") {
      return products.filter((p) => p.stock > 0);
    }
    if (harvestFilter === "HABIS") {
      return products.filter((p) => p.stock === 0);
    }
    return products;
  }, [products, harvestFilter]);

  const isImageValid = (item: Product) => {
    return Boolean(item.imageUrl);
  };

  return (
    <div className="space-y-6">
      {/* Baris 4 Metrik Utama (KPI) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-semibold text-gray-500 block">Total Panen Terdaftar</span>
          <p className="text-xl font-bold text-gray-900 mt-1">{stats.totalProducts} Komoditas</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Seluruh hasil panen kebun</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-semibold text-gray-500 block">Diverifikasi Toko Hub</span>
          <p className="text-xl font-bold text-gray-900 mt-1">{stats.verifiedCount} Panen</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Siap didistribusi ke restoran</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
          <span className="text-xs font-semibold text-gray-500 block">Total Unit Terjual</span>
          <p className="text-xl font-bold text-gray-900 mt-1">{stats.totalSoldUnits} Unit</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Telah terserap pasar</p>
        </div>

        <div className="bg-linear-to-br from-white to-lime-50/40 p-4 rounded-2xl border-2 border-[#143628] shadow-xs relative overflow-hidden">
          <div>
            <span className="text-xs font-bold text-[#143628] uppercase tracking-wide block">
              Estimasi Omzet Penjualan
            </span>
          </div>
          <p className="text-2xl font-black text-[#143628] mt-1">
            Rp {stats.totalRevenue.toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-[#143628]/80 font-medium mt-0.5">
            Total bruto omzet dari Toko Hub
          </p>
        </div>
      </div>

      {/* Konten Utama (Full width by default, atau 2 kolom saat Form Cepat dibuka) */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Kiri — Form Tambah Cepat (hanya tampil saat user memilih Input Cepat) */}
        {showAddForm && (
          <QuickAddHarvestForm
            benchmarkPrices={benchmarkPrices}
            onMessage={onMessage}
            onClose={onCloseAddForm}
          />
        )}

        {/* Kanan — Koleksi Panen Saya (Full width saat Form Cepat tertutup) */}
        <div className={`${showAddForm ? "w-full lg:w-[62%]" : "w-full"} space-y-4`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Koleksi Panen Saya ({products.length})
              </h2>
              <span className="text-xs text-gray-500">Status verifikasi dan stok komoditas</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filter Tab Panen */}
              <div className="flex bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setHarvestFilter("SEMUA")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "SEMUA"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Semua ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHarvestFilter("AKTIF")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "AKTIF"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Tersedia ({products.filter((p) => p.stock > 0).length})
                </button>
                <button
                  type="button"
                  onClick={() => setHarvestFilter("HABIS")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "HABIS"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Habis/Arsip ({products.filter((p) => p.stock === 0).length})
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleAddForm}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 transition cursor-pointer"
              >
                {showAddForm ? "Tutup Form Cepat" : "Input Cepat"}
              </button>

              <Link
                href="/petani/tambah"
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#143628] hover:bg-[#0e271d] text-white transition shadow-2xs"
              >
                + Upload Panen Baru
              </Link>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-gray-200 text-center">
              <p className="font-semibold text-gray-800 text-sm">
                {harvestFilter === "AKTIF"
                  ? "Tidak ada komoditas aktif dengan stok tersedia."
                  : harvestFilter === "HABIS"
                  ? "Belum ada komoditas panen yang habis atau diarsipkan."
                  : "Belum ada panen yang didaftarkan"}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {harvestFilter === "SEMUA"
                  ? "Klik '+ Upload Panen Baru' atau 'Input Cepat' untuk mengunggah komoditas hasil tani Anda."
                  : "Ganti filter ke 'Semua' untuk melihat seluruh komoditas hasil panen Anda."}
              </p>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                showAddForm ? "" : "lg:grid-cols-3"
              } gap-4`}
            >
              {filteredProducts.map((item) => {
                const imgValid = isImageValid(item);
                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-sm transition"
                  >
                    <div>
                      {/* Foto */}
                      <div className="relative h-44 w-full bg-gray-100 overflow-hidden">
                        {imgValid && item.imageUrl ? (
                          <Image
                            src={item.imageUrl}
                            alt={item.name}
                            fill
                            sizes="(max-width: 768px) 100vw, 50vw"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs bg-gray-50">
                            <span>Belum ada foto</span>
                          </div>
                        )}

                        {/* Badge Status Verifikasi */}
                        <div className="absolute top-2.5 left-2.5 z-10">
                          {item.isVerified ? (
                            <span className="bg-[#143628] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                              Diverifikasi Hub
                            </span>
                          ) : (
                            <span className="bg-gray-800/80 backdrop-blur-xs text-white text-[10px] font-medium px-2 py-0.5 rounded-full shadow-2xs">
                              Menunggu Verifikasi
                            </span>
                          )}
                        </div>

                        {/* Badge Status Stok */}
                        <div className="absolute top-2.5 right-2.5 z-10">
                          {item.stock > 0 ? (
                            <span className="bg-[#84cc16] text-[#143628] text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                              Stok Tersedia
                            </span>
                          ) : (
                            <span className="bg-rose-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-2xs">
                              Panen Habis
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Detail Panen */}
                      <div className="p-4 space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <h3 className="font-bold text-gray-900 text-sm line-clamp-1">{item.name}</h3>
                          <span className="text-xs font-extrabold text-[#143628] bg-lime-50 border border-lime-200 px-2 py-0.5 rounded shrink-0">
                            Rp {item.priceFarmer.toLocaleString("id-ID")}/{item.unit}
                          </span>
                        </div>

                        <div className="text-xs text-gray-600 space-y-1 bg-gray-50/70 p-2.5 rounded-xl border border-gray-100">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Sisa Stok:</span>
                            <strong
                              className={
                                item.stock > 0
                                  ? "text-[#143628] font-bold"
                                  : "text-rose-600 font-bold"
                              }
                            >
                              {item.stock} {item.unit} {item.stock === 0 ? "(Habis)" : ""}
                            </strong>
                          </div>
                          {item.costFarmer ? (
                            <div className="flex justify-between">
                              <span className="text-gray-500">Modal Bibit:</span>
                              <span className="text-gray-700 font-medium">
                                Rp {item.costFarmer.toLocaleString("id-ID")}/{item.unit}
                              </span>
                            </div>
                          ) : null}
                          <div className="flex justify-between">
                            <span className="text-gray-500">Terjual:</span>
                            <strong className="text-gray-800">
                              {item.soldQuantity || 0} {item.unit}
                            </strong>
                          </div>
                          {item.verifiedBy && (
                            <div className="pt-1 border-t border-gray-200/60 text-[11px] text-gray-600">
                              Diambil Toko Hub: <strong>{item.verifiedBy.name}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons: 3 Tombol Aksi (Edit Panen, Tandai Habis, Hapus) */}
                    <div className="p-3.5 pt-0 border-t border-gray-100 mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditProduct(item)}
                        className="flex-1 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition cursor-pointer text-center"
                      >
                        Edit Panen
                      </button>
                      {item.stock > 0 && (
                        <button
                          type="button"
                          onClick={() => onFinishProduct({ id: item.id, name: item.name })}
                          className="py-1.5 px-2.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition cursor-pointer"
                          title="Tandai panen selesai / stok habis"
                        >
                          Tandai Habis
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteProduct({
                            id: item.id,
                            name: item.name,
                            hasOrders: Boolean(
                              (item.soldQuantity && item.soldQuantity > 0) ||
                              (item.totalEarned && item.totalEarned > 0)
                            ),
                          })
                        }
                        className="py-1.5 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                        title="Hapus data panen"
                      >
                        Hapus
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
