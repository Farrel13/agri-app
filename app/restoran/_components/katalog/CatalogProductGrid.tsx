"use client";

import type { BenchmarkItem, Product } from "../../_types";
import CatalogProductCard from "./CatalogProductCard";

interface CatalogProductGridProps {
  filteredProducts: Product[];
  regionProductCount: number;
  isProvinceFilterActive: boolean;
  activeProvince: string | null;
  searchQuery: string;
  effectiveSelectedHub: string;
  benchmarkPrices: BenchmarkItem[];
  onAddToCart: (product: Product) => void;
  onDisableProvinceFilter: () => void;
  onResetSearchAndHub: () => void;
}

export default function CatalogProductGrid({
  filteredProducts,
  regionProductCount,
  isProvinceFilterActive,
  activeProvince,
  searchQuery,
  effectiveSelectedHub,
  benchmarkPrices,
  onAddToCart,
  onDisableProvinceFilter,
  onResetSearchAndHub,
}: CatalogProductGridProps) {
  if (filteredProducts.length === 0) {
    return (
      <div className="py-16 text-center bg-white rounded-2xl border border-stone-200 p-8">
        <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-3">
          <svg
            className="w-6 h-6 text-stone-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        {isProvinceFilterActive && regionProductCount === 0 ? (
          <>
            <p className="font-semibold text-stone-800">
              Belum ada pedagang di provinsi {activeProvince}
            </p>
            <p className="text-stone-400 text-xs mt-1">
              Matikan toggle wilayah untuk melihat pedagang dari provinsi lain
            </p>
            <button
              type="button"
              onClick={onDisableProvinceFilter}
              className="mt-4 px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              Tampilkan Semua Wilayah
            </button>
          </>
        ) : (
          <>
            <p className="font-semibold text-stone-800">Bahan tidak ditemukan</p>
            <p className="text-stone-400 text-xs mt-1">
              Coba gunakan kata kunci lain atau ubah filter toko
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {(searchQuery || effectiveSelectedHub !== "ALL") && (
                <button
                  type="button"
                  onClick={onResetSearchAndHub}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Reset Filter &amp; Pencarian
                </button>
              )}
              {isProvinceFilterActive && (
                <button
                  type="button"
                  onClick={onDisableProvinceFilter}
                  className="px-4 py-2 bg-[#EBF1EC] hover:bg-[#dce7df] text-[#143628] border border-[#C5D7CA] rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Cari di Semua Wilayah
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {filteredProducts.map((p) => (
        <CatalogProductCard
          key={p.id}
          product={p}
          benchmarkPrices={benchmarkPrices}
          activeProvince={activeProvince}
          onAddToCart={onAddToCart}
        />
      ))}
    </div>
  );
}
