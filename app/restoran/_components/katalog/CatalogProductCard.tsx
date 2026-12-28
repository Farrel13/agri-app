"use client";

import Link from "next/link";
import Image from "next/image";
import { canonicalizeProvince } from "@/lib/indonesia-provinces";
import {
  findBenchmarkForProduct,
  type BenchmarkItem,
  type Product,
} from "../../_types";

interface CatalogProductCardProps {
  product: Product;
  benchmarkPrices: BenchmarkItem[];
  activeProvince: string | null;
  onAddToCart: (product: Product) => void;
}

export default function CatalogProductCard({
  product: p,
  benchmarkPrices,
  activeProvince,
  onAddToCart,
}: CatalogProductCardProps) {
  const imgValid = Boolean(p.imageUrl);
  const bench = findBenchmarkForProduct(p.name, benchmarkPrices, activeProvince);
  const isFair = bench ? (p.priceHub || 0) <= bench.priceConsumer : false;

  return (
    <div className="bg-white rounded-2xl overflow-hidden border border-gray-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
      {/* Zona Gambar */}
      <div className="h-44 relative bg-gray-100 overflow-hidden">
        {imgValid && p.imageUrl ? (
          <Image
            src={p.imageUrl}
            alt={p.name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-linear-to-br from-lime-50/50 to-gray-50 text-gray-400">
            <span className="text-2xl"></span>
            <span className="text-[11px] font-medium text-gray-500">
              Belum ada foto
            </span>
          </div>
        )}

        {/* Badge foto segar / Cuci Gudang (overlay kiri atas) */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1 z-10">
          {p.isClearance ? (
            <span className="bg-amber-500 text-white text-[10px] px-2.5 py-0.5 rounded-full font-bold shadow-xs">
              🏷️ Cuci Gudang • Diskon Tutup
            </span>
          ) : (
            imgValid && (
              <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                Foto Segar
              </span>
            )
          )}
          {p.priceReviewStatus === "PENDING_REVIEW" && (
            <span
              className="bg-rose-600/90 text-white text-[10px] px-2 py-0.5 rounded-full font-semibold"
              title={p.priceJustification || "Harga melebihi batas toleransi acuan BPS/Bapanas"}
            >
              ⚠️ Deviasi di Atas Acuan
            </span>
          )}
        </div>

        {/* Badge lokasi Hub (overlay kanan atas - klik menuju etalase toko Hub) */}
        {p.verifiedBy?.id ? (
          <Link
            href={`/restoran/toko/${p.verifiedBy.id}`}
            className="absolute top-2.5 right-2.5 bg-[#143628]/90 hover:bg-[#143628] backdrop-blur-xs text-white text-[11px] px-2.5 py-0.5 rounded-full font-semibold shadow-2xs z-10 transition"
            title={`Lihat semua produk di ${p.verifiedBy.name || "Toko Hub"}`}
          >
            {p.verifiedBy.name ? `Sentra Hub ${p.verifiedBy.name}` : "Mitra Hub"}
          </Link>
        ) : (
          <span className="absolute top-2.5 right-2.5 bg-[#143628]/90 backdrop-blur-xs text-white text-[11px] px-2.5 py-0.5 rounded-full font-semibold shadow-2xs z-10">
            Mitra Hub
          </span>
        )}
      </div>

      {/* Body Kartu */}
      <div className="p-4 flex flex-col flex-1 justify-between space-y-2">
        <div>
          <h3 className="font-bold text-gray-900 text-sm leading-snug line-clamp-1">
            {p.name}
          </h3>

          {/* Baris Rating & Ulasan + Lokasi Hub */}
          <div className="flex items-center justify-between gap-2 mt-1">
            <div className="flex items-center gap-1">
              <span className="text-amber-500 text-xs">★</span>
              <span className="text-xs font-semibold text-gray-800">
                {p.averageRating ? p.averageRating.toFixed(1) : "Baru"}
              </span>
              <span className="text-[11px] text-gray-400">
                ({p.reviewCount || 0} ulasan)
              </span>
            </div>
            {(p.verifiedBy?.city || p.verifiedBy?.province) && (
              <span
                className="text-[11px] text-gray-500 truncate max-w-36"
                title={[p.verifiedBy.city, p.verifiedBy.province]
                  .filter(Boolean)
                  .join(", ")}
              >
                📍{" "}
                {p.verifiedBy.city
                  ? `${p.verifiedBy.city}${
                      p.verifiedBy.province
                        ? `, ${canonicalizeProvince(p.verifiedBy.province)}`
                        : ""
                    }`
                  : canonicalizeProvince(p.verifiedBy.province)}
              </span>
            )}
          </div>

          {/* Baris Harga Tebal & Hijau Tua (+ Harga Coret jika Cuci Gudang) */}
          <div className="mt-2.5 flex items-baseline flex-wrap gap-1.5">
            <span className="text-lg font-extrabold text-[#143628]">
              Rp {(p.priceHub || 0).toLocaleString("id-ID")}
            </span>
            <span className="text-xs font-medium text-gray-500">/ {p.unit}</span>
            {p.isClearance &&
              p.normalPriceBeforeClearance &&
              p.normalPriceBeforeClearance > (p.priceHub || 0) && (
                <span className="text-xs text-gray-400 line-through">
                  Rp {p.normalPriceBeforeClearance.toLocaleString("id-ID")}
                </span>
              )}
          </div>

          {/* Keterangan Cuci Gudang */}
          {p.isClearance && p.clearanceNote && (
            <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 font-medium">
              🏷️ {p.clearanceNote}
            </p>
          )}

          {/* Transparansi Harga Asal Petani (Immutable Origin Price) */}
          {(() => {
            const originPrice = p.originPriceFarmer ?? p.priceFarmer;
            const sellPrice = p.priceHub ?? 0;
            if (!originPrice || !sellPrice) return null;
            const margin = sellPrice - originPrice;
            return (
              <div className="mt-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-[10px] text-slate-600 flex items-center justify-between gap-2">
                <span>
                  🔒 Modal Petani:{" "}
                  <strong className="text-slate-800">
                    Rp {originPrice.toLocaleString("id-ID")}
                  </strong>
                </span>
                <span
                  className={`font-semibold ${
                    margin < 0 ? "text-amber-700" : "text-[#143628]"
                  }`}
                >
                  {margin < 0
                    ? `Cut-Loss Rp ${Math.abs(margin).toLocaleString("id-ID")}`
                    : `Margin +Rp ${margin.toLocaleString("id-ID")}`}
                </span>
              </div>
            );
          })()}

          {/* Badge Standar Acuan Pemerintah BPS / Bapanas */}
          {bench && (
            <div
              className={`mt-1.5 px-2 py-0.5 rounded text-[10px] flex items-center justify-between border ${
                isFair
                  ? "bg-lime-50 text-[#143628] border-lime-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              <span className="font-semibold"> Acuan {bench.source}:</span>
              <span>
                HET Rp {bench.priceConsumer.toLocaleString("id-ID")}/{p.unit} (
                {isFair ? "Harga Wajar ✓" : "Di Atas Acuan"})
              </span>
            </div>
          )}

          {/* Meta: Nama Petani & Sisa Stok */}
          <div className="mt-1.5 flex justify-between items-center text-xs text-gray-500 border-t border-gray-100 pt-2">
            <span
              className="truncate max-w-32.5"
              title={p.user?.name || "Petani"}
            >
              Petani:{" "}
              <strong className="text-gray-700">
                {p.user?.name || "Petani"}
              </strong>
            </span>
            <span className="shrink-0 bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded text-[11px] font-semibold">
              Stok: {p.stock} {p.unit}
            </span>
          </div>

          {/* Deskripsi Singkat */}
          {p.description && (
            <p className="mt-2 text-xs text-gray-500 line-clamp-2 leading-relaxed">
              {p.description}
            </p>
          )}
        </div>

        {/* Tombol Aksi: Nego Langsung & Tambah ke Keranjang */}
        <div className="flex gap-1.5 mt-3">
          <Link
            href={`/negosiasi?productId=${encodeURIComponent(p.id)}`}
            className="px-3 py-2.5 rounded-xl text-xs font-bold transition bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-center shrink-0"
          >
            Nego
          </Link>
          <button
            type="button"
            onClick={() => onAddToCart(p)}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold transition bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer shadow-xs active:scale-[0.99]"
          >
            + Tambah ke Keranjang
          </button>
        </div>
      </div>
    </div>
  );
}
