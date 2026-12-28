"use client";

import { useState } from "react";
import Image from "next/image";
import type { HubProduct } from "../_types";

interface HubEtalaseTabProps {
  myStoreProducts: HubProduct[];
  onEdit: (item: HubProduct) => void;
  onRemove: (item: HubProduct) => void;
}

export default function HubEtalaseTab({
  myStoreProducts,
  onEdit,
  onRemove,
}: HubEtalaseTabProps) {
  const [searchMyStore, setSearchMyStore] = useState("");

  const filteredMyStore = myStoreProducts.filter((p) => {
    const q = searchMyStore.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.user?.name && p.user.name.toLowerCase().includes(q))
    );
  });

  return (
    <section className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            Etalase Bahan Toko ({filteredMyStore.length})
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Bahan segar yang sedang aktif dijual di etalase toko Anda untuk dipesan restoran mitra.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari bahan etalase..."
            value={searchMyStore}
            onChange={(e) => setSearchMyStore(e.target.value)}
            className="w-full text-xs border border-stone-300 rounded-xl px-3.5 py-2 outline-none focus:border-[#143628]"
          />
        </div>
      </div>

      {filteredMyStore.length === 0 ? (
        <div className="bg-stone-50 p-10 rounded-2xl text-center border border-dashed border-stone-200">
          <p className="text-stone-500 text-sm font-medium">
            Belum ada komoditas di etalase tokomu.
          </p>
          <p className="text-xs text-stone-400 mt-1">
            Buka tab &quot;Antrean Masuk&quot; untuk memverifikasi bahan panen petani.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredMyStore.map((item) => {
            const valid = Boolean(item.imageUrl);
            return (
              <div
                key={item.id}
                className="border border-stone-200 rounded-2xl overflow-hidden flex flex-col justify-between bg-white hover:shadow-sm transition"
              >
                <div className="relative h-40 w-full bg-stone-100">
                  {valid ? (
                    <>
                      <Image
                        src={item.imageUrl!}
                        alt={item.name}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover"
                        unoptimized
                      />
                      <div className="absolute top-2 left-2 bg-[#143628]/90 text-white text-[10px] font-medium px-2 py-0.5 rounded shadow-xs z-10">
                        Etalase Harian Aktif
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 text-xs bg-stone-50">
                      <span>Tanpa Foto</span>
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="font-bold text-stone-900 text-sm">{item.name}</h3>
                      <span className="bg-stone-100 text-stone-700 text-xs px-2 py-0.5 rounded shrink-0">
                        Stok: {item.stock} {item.unit}
                      </span>
                    </div>

                    {item.description ? (
                      <p className="text-xs text-stone-600 line-clamp-2">{item.description}</p>
                    ) : null}

                    <div className="pt-2 border-t border-stone-100 text-xs space-y-1">
                      <div className="text-stone-500">
                        Petani:{" "}
                        <span className="text-stone-800 font-medium">
                          {item.user?.name || "Mitra Tani"}
                        </span>
                      </div>
                      <div className="text-stone-500">
                        Harga Beli: <span>Rp {item.priceFarmer.toLocaleString("id-ID")}</span>
                      </div>
                    </div>

                    <p className="text-[#143628] font-bold text-base pt-1">
                      Rp {(item.priceHub || 0).toLocaleString("id-ID")}{" "}
                      <span className="text-xs font-normal text-stone-500">/ {item.unit}</span>
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => onEdit(item)}
                      className="flex-1 py-2 bg-stone-50 hover:bg-stone-100 text-stone-700 border border-stone-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                    >
                      Edit Etalase
                    </button>
                    <button
                      onClick={() => onRemove(item)}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                      title="Turunkan dari etalase tokomu (data panen petani tetap aman)"
                    >
                      Turunkan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
