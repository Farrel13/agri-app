"use client";

import type { ProductSortBy } from "../../_types";

interface CatalogFiltersBarProps {
  activeProvince: string | null;
  onlyMyProvince: boolean;
  isProvinceFilterActive: boolean;
  regionProductCount: number;
  totalProductCount: number;
  hubOptions: string[];
  effectiveSelectedHub: string;
  searchQuery: string;
  sortBy: ProductSortBy;
  onToggleProvince: () => void;
  onOpenAddressModal: () => void;
  onSearchChange: (value: string) => void;
  onSelectHub: (value: string) => void;
  onSortChange: (value: ProductSortBy) => void;
}

export default function CatalogFiltersBar({
  activeProvince,
  onlyMyProvince,
  isProvinceFilterActive,
  regionProductCount,
  totalProductCount,
  hubOptions,
  effectiveSelectedHub,
  searchQuery,
  sortBy,
  onToggleProvince,
  onOpenAddressModal,
  onSearchChange,
  onSelectHub,
  onSortChange,
}: CatalogFiltersBarProps) {
  return (
    <>
      {/* Toggle Filter Wilayah Provinsi */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-2xs">
        <div className="flex items-center gap-2.5">
          {activeProvince ? (
            <button
              type="button"
              role="switch"
              aria-checked={onlyMyProvince}
              aria-label="Filter pedagang hanya di provinsi restoran"
              onClick={onToggleProvince}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#143628]/30 ${
                onlyMyProvince ? "bg-[#143628]" : "bg-stone-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  onlyMyProvince ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          ) : null}
          <div className="text-xs">
            {activeProvince ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-stone-800">
                  Hanya Provinsi Saya
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    isProvinceFilterActive
                      ? "bg-[#EBF1EC] text-[#143628]"
                      : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {activeProvince}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-stone-600">
                  Belum ada provinsi alamat restoran.
                </span>
                <button
                  type="button"
                  onClick={onOpenAddressModal}
                  className="text-[#143628] font-semibold hover:underline cursor-pointer"
                >
                  + Atur Alamat
                </button>
              </div>
            )}
          </div>
        </div>
        <span className="text-[11px] text-stone-500">
          {isProvinceFilterActive
            ? `${regionProductCount} produk · ${hubOptions.length} Hub di ${activeProvince}`
            : `Semua wilayah · ${totalProductCount} produk`}
        </span>
      </div>

      {/* Search Bar & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
        <div className="relative flex-1">
          <svg
            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none"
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
          <input
            type="text"
            placeholder="Cari nama bahan, toko hub, kota, atau petani..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-10 pr-8 py-2.5 rounded-xl border border-stone-200 bg-white text-sm w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute inset-y-0 right-3 flex items-center text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <select
            aria-label="Filter Toko Hub"
            value={effectiveSelectedHub}
            onChange={(e) => onSelectHub(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
          >
            <option value="ALL">
              {isProvinceFilterActive
                ? `Semua Hub (${activeProvince})`
                : "Semua Toko Hub"}
            </option>
            {hubOptions.map((hubName) => (
              <option key={hubName} value={hubName}>
                {hubName}
              </option>
            ))}
          </select>

          <select
            aria-label="Urutkan Produk"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as ProductSortBy)}
            className="px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
          >
            <option value="DEFAULT">Urutkan: Terbaru</option>
            <option value="PRICE_ASC">Harga Terendah</option>
            <option value="PRICE_DESC">Harga Tertinggi</option>
            <option value="RATING_DESC">Rating Tertinggi</option>
            <option value="STOCK_DESC">Stok Terbanyak</option>
          </select>
        </div>
      </div>
    </>
  );
}
