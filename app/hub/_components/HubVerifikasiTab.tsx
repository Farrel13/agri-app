"use client";

import Image from "next/image";
import Link from "next/link";
import type { BenchmarkItem, HubProduct } from "../_types";
import { findMatchingBenchmark } from "../_utils";

interface HubVerifikasiTabProps {
  unverifiedProducts: HubProduct[];
  benchmarkPrices: BenchmarkItem[];
  onVerify: (item: HubProduct) => void;
}

export default function HubVerifikasiTab({
  unverifiedProducts,
  benchmarkPrices,
  onVerify,
}: HubVerifikasiTabProps) {
  return (
    <section className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-2xs space-y-4">
      <div className="flex justify-between items-center border-b border-[#E5E2DA]/80 pb-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            Antrean Panen Masuk ({unverifiedProducts.length})
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Komoditas yang baru saja didaftarkan petani mitra dan siap Anda verifikasi untuk dijual ke restoran.
          </p>
        </div>
      </div>

      {unverifiedProducts.length === 0 ? (
        <div className="bg-[#F7F6F2] p-10 rounded-2xl text-center border border-dashed border-[#E5E2DA]">
          <p className="text-stone-600 text-sm font-medium">
            Semua bahan panen petani sudah selesai diverifikasi hari ini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-stone-600">
            <thead className="bg-[#F7F6F2] text-stone-700 font-semibold border-b border-[#E5E2DA]">
              <tr>
                <th className="py-3 px-3">Foto</th>
                <th className="py-3 px-3">Komoditas &amp; Acuan</th>
                <th className="py-3 px-3">Asal Petani</th>
                <th className="py-3 px-3">Sisa Stok</th>
                <th className="py-3 px-3">Harga Petani</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DA]/60">
              {unverifiedProducts.map((item) => {
                const valid = Boolean(item.imageUrl);
                const bench = findMatchingBenchmark(item.name, benchmarkPrices);
                return (
                  <tr key={item.id} className="hover:bg-[#F7F6F2]/70 transition">
                    <td className="py-3 px-3">
                      {valid ? (
                        <Image
                          src={item.imageUrl!}
                          alt={item.name}
                          width={52}
                          height={52}
                          className="w-13 h-13 rounded-xl object-cover border border-[#E5E2DA]"
                          unoptimized
                        />
                      ) : (
                        <div className="w-13 h-13 rounded-xl bg-[#F1EFE9] border border-[#E5E2DA] flex items-center justify-center text-stone-400 text-[11px] text-center p-1">
                          Tanpa Foto
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium text-stone-900">
                      <div className="font-bold text-sm">{item.name}</div>
                      {bench && (
                        <div className="text-[11px] text-sky-900 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200 mt-1 inline-block">
                          Acuan {bench.source}: Petani Rp {bench.priceFarmer.toLocaleString("id-ID")} · HET Rp {bench.priceConsumer.toLocaleString("id-ID")}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-stone-700 font-medium">{item.user?.name || "Petani"}</td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-[#143628] bg-[#EBF1EC] border border-[#C5D7CA] px-2.5 py-0.5 rounded-md text-xs">
                        {item.stock} {item.unit}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-stone-800 font-semibold">
                      Rp {item.priceFarmer.toLocaleString("id-ID")}/{item.unit}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {item.isNegotiable && (
                          <Link
                            href={`/negosiasi?productId=${encodeURIComponent(item.id)}`}
                            title={
                              item.minNegotiationQty
                                ? `Minimal beli untuk nego: ${item.minNegotiationQty} ${item.unit}`
                                : "Ajukan negosiasi langsung ke petani"
                            }
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold px-3 py-2 rounded-xl transition text-xs"
                          >
                            Nego
                            {item.minNegotiationQty
                              ? ` (Min. ${item.minNegotiationQty})`
                              : ""}
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => onVerify(item)}
                          className="bg-[#143628] hover:bg-[#0e271d] text-white font-semibold px-4 py-2 rounded-xl transition cursor-pointer text-xs shadow-2xs"
                        >
                          Verifikasi &amp; Beli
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
    </section>
  );
}
