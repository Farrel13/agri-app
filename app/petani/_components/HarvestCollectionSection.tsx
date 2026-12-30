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
  onConfigureNegotiation: (product: Product) => void;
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
  onConfigureNegotiation,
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
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-semibold text-stone-500 block">Total Panen Terdaftar</span>
          <p className="text-lg sm:text-xl font-bold text-stone-900 mt-1 break-words">{stats.totalProducts} Komoditas</p>
          <p className="text-[11px] text-stone-400 mt-0.5">Seluruh hasil panen kebun</p>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-semibold text-stone-500 block">Diverifikasi Toko Hub</span>
          <p className="text-lg sm:text-xl font-bold text-stone-900 mt-1 break-words">{stats.verifiedCount} Panen</p>
          <p className="text-[11px] text-stone-400 mt-0.5">Siap didistribusi ke restoran</p>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-semibold text-stone-500 block">Total Unit Terjual</span>
          <p className="text-lg sm:text-xl font-bold text-stone-900 mt-1 break-words">{stats.totalSoldUnits} Unit</p>
          <p className="text-[11px] text-stone-400 mt-0.5">Telah terserap pasar</p>
        </div>

        <div className="bg-[#EBF1EC] p-3.5 sm:p-4 rounded-xl border border-[#C5D7CA] shadow-2xs min-w-0">
          <span className="text-xs font-semibold text-[#143628] block">
            Estimasi Omzet Penjualan
          </span>
          <p className="text-lg sm:text-2xl font-extrabold text-[#143628] mt-1 break-words">
            Rp {stats.totalRevenue.toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-[#143628]/75 font-medium mt-0.5">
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
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#E5E2DA] pb-3">
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Koleksi Panen Saya ({products.length})
              </h2>
              <span className="text-xs text-stone-500">Status verifikasi dan stok komoditas</span>
            </div>

            <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
              {/* Filter Tab Panen */}
              <div className="w-full sm:w-auto max-w-full overflow-x-auto flex bg-[#F1EFE9] p-0.5 rounded-xl border border-[#E5E2DA] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setHarvestFilter("SEMUA")}
                  className={`flex-1 sm:flex-initial whitespace-nowrap px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "SEMUA"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Semua ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHarvestFilter("AKTIF")}
                  className={`flex-1 sm:flex-initial whitespace-nowrap px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "AKTIF"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Tersedia ({products.filter((p) => p.stock > 0).length})
                </button>
                <button
                  type="button"
                  onClick={() => setHarvestFilter("HABIS")}
                  className={`flex-1 sm:flex-initial whitespace-nowrap px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    harvestFilter === "HABIS"
                      ? "bg-white text-[#143628] font-bold shadow-2xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Habis/Arsip ({products.filter((p) => p.stock === 0).length})
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleAddForm}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#E5E2DA] bg-white hover:bg-[#F1EFE9] text-stone-700 transition cursor-pointer whitespace-nowrap"
              >
                {showAddForm ? "Tutup Form Cepat" : "Input Cepat"}
              </button>

              <Link
                href="/petani/tambah"
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#143628] hover:bg-[#0e271d] text-white transition shadow-2xs whitespace-nowrap"
              >
                + Upload Panen Baru
              </Link>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-[#E5E2DA] text-center">
              <p className="font-semibold text-stone-800 text-sm">
                {harvestFilter === "AKTIF"
                  ? "Tidak ada komoditas aktif dengan stok tersedia."
                  : harvestFilter === "HABIS"
                  ? "Belum ada komoditas panen yang habis atau diarsipkan."
                  : "Belum ada panen yang didaftarkan"}
              </p>
              <p className="text-xs text-stone-400 mt-1">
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
                    className="bg-white rounded-2xl border border-[#E5E2DA] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-sm transition"
                  >
                    <div>
                      {/* Foto */}
                      <div className="relative h-44 w-full bg-stone-100 overflow-hidden">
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
                          <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 text-xs bg-[#F1EFE9]">
                            <span>Belum ada foto</span>
                          </div>
                        )}

                        {/* Badge Status Verifikasi */}
                        <div className="absolute top-2.5 left-2.5 z-10">
                          {item.isVerified ? (
                            <span className="bg-[#143628]/95 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-2xs">
                              Diverifikasi Hub
                            </span>
                          ) : (
                            <span className="bg-stone-900/80 backdrop-blur-xs text-white text-[10px] font-medium px-2 py-0.5 rounded-md shadow-2xs">
                              Menunggu Verifikasi
                            </span>
                          )}
                        </div>

                        {/* Badge Status Stok */}
                        <div className="absolute top-2.5 right-2.5 z-10">
                          {item.stock > 0 ? (
                            <span className="bg-[#EBF1EC]/95 text-[#143628] border border-[#C5D7CA] text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-2xs">
                              Stok Tersedia
                            </span>
                          ) : (
                            <span className="bg-rose-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-2xs">
                              Panen Habis
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Detail Panen */}
                      <div className="p-4 space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <h3 className="font-bold text-stone-900 text-sm line-clamp-1">{item.name}</h3>
                          <span className="text-xs font-bold text-[#143628] bg-[#EBF1EC] border border-[#C5D7CA] px-2 py-0.5 rounded-md shrink-0">
                            Rp {item.priceFarmer.toLocaleString("id-ID")}/{item.unit}
                          </span>
                        </div>

                        <div className="text-xs text-stone-600 space-y-1 bg-[#F7F6F2] p-2.5 rounded-xl border border-[#E5E2DA]/80">
                          <div className="flex justify-between">
                            <span className="text-stone-500">Sisa Stok:</span>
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
                              <span className="text-stone-500">Modal Bibit:</span>
                              <span className="text-stone-700 font-medium">
                                Rp {item.costFarmer.toLocaleString("id-ID")}/{item.unit}
                              </span>
                            </div>
                          ) : null}
                          <div className="flex justify-between">
                            <span className="text-stone-500">Terjual:</span>
                            <strong className="text-stone-800">
                              {item.soldQuantity || 0} {item.unit}
                            </strong>
                          </div>
                          {item.verifiedBy && (
                            <div className="pt-1 border-t border-[#E5E2DA] text-[11px] text-stone-600">
                              Diambil Toko Hub: <strong className="text-stone-800">{item.verifiedBy.name}</strong>
                            </div>
                          )}
                          {!item.isVerified && item.isNegotiable && item.stock > 0 && (
                            <div className="pt-1 border-t border-[#E5E2DA] flex items-center justify-between text-[11px] text-emerald-800 font-semibold">
                              <span>Pasar Negosiasi: Aktif</span>
                              <span>
                                Min. {item.minNegotiationQty ?? 1} {item.unit}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="p-3.5 pt-2 border-t border-[#E5E2DA]/70 mt-1 space-y-2">
                      {!item.isVerified && item.stock > 0 && (
                        <button
                          type="button"
                          onClick={() => onConfigureNegotiation(item)}
                          className={`w-full py-1.5 px-3 text-xs font-bold rounded-lg transition cursor-pointer border ${
                            item.isNegotiable
                              ? "bg-emerald-50 hover:bg-emerald-100 text-[#143628] border-emerald-200"
                              : "bg-[#143628] hover:bg-[#0e271d] text-white border-[#143628]"
                          }`}
                        >
                          {item.isNegotiable
                            ? `Atur Pasar Nego (Min. ${item.minNegotiationQty ?? 1} ${item.unit})`
                            : "Masukkan Pasar Negosiasi"}
                        </button>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditProduct(item)}
                          className="flex-1 py-1.5 text-xs font-semibold text-stone-700 bg-[#F1EFE9] hover:bg-stone-200 rounded-lg transition cursor-pointer text-center"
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
