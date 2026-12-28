"use client";

import {
  MENU_CATEGORY_BADGES,
  MENU_CATEGORY_LABELS,
  type PublicRestaurantMenuItem,
  type RestaurantMenuIngredientUsageItem,
} from "@/lib/restaurant-finance";
import {
  MENU_FILTER_CATEGORIES,
  type MenuSortOption,
  type PublicCartItem,
} from "./types";

interface PublicMenuCatalogSectionProps {
  baseId: string;
  restaurantName: string;
  totalMenuCount: number;
  filteredMenus: PublicRestaurantMenuItem[];
  cart: PublicCartItem[];
  isOwner: boolean;
  ownerIngredientUsages: RestaurantMenuIngredientUsageItem[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  sortBy: MenuSortOption;
  onSortChange: (value: MenuSortOption) => void;
  customQtyMap: Record<string, string>;
  onCustomQtyChange: (menuId: string, value: string) => void;
  onAddToCart: (menu: PublicRestaurantMenuItem, qty: number) => void;
  onBuyAllStock: (menu: PublicRestaurantMenuItem) => void;
  onCreateMenu: () => void;
  onEditMenu: (menu: PublicRestaurantMenuItem) => void;
  onDeleteMenu: (menu: PublicRestaurantMenuItem) => void;
}

export default function PublicMenuCatalogSection({
  baseId,
  restaurantName,
  totalMenuCount,
  filteredMenus,
  cart,
  isOwner,
  ownerIngredientUsages,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortChange,
  customQtyMap,
  onCustomQtyChange,
  onAddToCart,
  onBuyAllStock,
  onCreateMenu,
  onEditMenu,
  onDeleteMenu,
}: PublicMenuCatalogSectionProps) {
  return (
    <div className="w-full lg:w-[70%] min-w-0 space-y-4">
      <search className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor={`${baseId}-pub-search`} className="sr-only">
              Cari menu di restoran ini
            </label>
            <svg
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              id={`${baseId}-pub-search`}
              type="search"
              placeholder={`Cari menu di ${restaurantName}...`}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              className="pl-10 pr-8 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Hapus pencarian"
                className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-slate-700 text-sm cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div>
            <label htmlFor={`${baseId}-pub-sort`} className="sr-only">
              Urutkan menu
            </label>
            <select
              id={`${baseId}-pub-sort`}
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as MenuSortOption)}
              className="w-full sm:w-auto px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
            >
              <option value="POPULAR">Urutkan: Paling Laris</option>
              <option value="PRICE_ASC">Harga Terendah</option>
              <option value="PRICE_DESC">Harga Tertinggi</option>
              <option value="NAME_ASC">Nama A - Z</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MENU_FILTER_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                selectedCategory === cat
                  ? "bg-[#143628] text-white border-[#143628] shadow-2xs"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              {cat === "ALL" ? "Semua Menu" : MENU_CATEGORY_LABELS[cat] || cat}
            </button>
          ))}
        </div>
      </search>

      {filteredMenus.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-3">
          <p className="font-bold text-slate-900 text-sm">
            {totalMenuCount === 0
              ? "Belum ada menu yang dipublikasikan oleh restoran ini"
              : "Menu tidak ditemukan"}
          </p>
          <p className="text-xs text-slate-600">
            {totalMenuCount === 0
              ? isOwner
                ? "Tambahkan menu pertama Anda untuk mulai dijual kepada pembeli di etalase publik."
                : "Pemilik restoran dapat menambahkan daftar menu melalui dashboard pengelola."
              : "Coba kata kunci lain atau pilih kategori Semua Menu."}
          </p>
          {totalMenuCount === 0 && isOwner && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onCreateMenu}
                className="px-4 py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer"
              >
                + Tambah Menu Pertama
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredMenus.map((menu) => {
            const catBadge =
              MENU_CATEGORY_BADGES[menu.category] ||
              MENU_CATEGORY_BADGES.LAINNYA;
            const inCartQty =
              cart.find((c) => c.menu.id === menu.id)?.quantity || 0;
            const unitLabel = menu.yieldUnit || "porsi";
            const rawCustom = customQtyMap[menu.id] ?? "1";
            const parsedCustomQty = Math.max(
              1,
              Math.floor(Number(rawCustom) || 1)
            );
            const usedForMenu = isOwner
              ? ownerIngredientUsages.filter((u) => u.menuId === menu.id)
              : [];

            return (
              <article
                key={menu.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-shadow p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${catBadge}`}
                    >
                      {MENU_CATEGORY_LABELS[menu.category] || menu.category}
                    </span>
                    <div className="flex items-center gap-1">
                      {menu.stock <= 0 ? (
                        <span className="text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
                          Habis ({menu.stock} {unitLabel})
                        </span>
                      ) : menu.stock <= 5 ? (
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                          Sisa {menu.stock} {unitLabel}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold bg-emerald-50 text-[#143628] border border-emerald-200 px-2 py-0.5 rounded-full">
                          Stok: {menu.stock} {unitLabel}
                        </span>
                      )}
                      {menu.soldCount > 0 && (
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-full">
                          Terjual {menu.soldCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className="font-bold text-slate-900 text-base leading-snug">
                    {menu.name}
                  </h2>

                  {menu.notes ? (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {menu.notes}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Sajian segar dari dapur {restaurantName}.
                    </p>
                  )}

                  {isOwner && usedForMenu.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {usedForMenu.slice(0, 3).map((u) => (
                        <span
                          key={u.id}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                        >
                          {u.ingredientName} ({u.quantityUsed} {u.unit})
                        </span>
                      ))}
                      {usedForMenu.length > 3 && (
                        <span className="text-[10px] text-slate-500">
                          +{usedForMenu.length - 3} bahan
                        </span>
                      )}
                    </div>
                  )}

                  <div className="pt-1 flex items-baseline flex-wrap gap-1.5">
                    <span className="text-lg font-extrabold text-emerald-700">
                      Rp {menu.sellingPrice.toLocaleString("id-ID")}
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      / {unitLabel}
                    </span>
                    {menu.isClearance &&
                      menu.normalPriceBeforeClearance &&
                      menu.normalPriceBeforeClearance > menu.sellingPrice && (
                        <span className="text-xs text-slate-400 line-through">
                          Rp{" "}
                          {menu.normalPriceBeforeClearance.toLocaleString(
                            "id-ID"
                          )}
                        </span>
                      )}
                  </div>
                  {menu.isClearance && (
                    <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                      <span>🏷️ Diskon Tutup</span>
                      {menu.clearanceNote && (
                        <span className="font-normal">
                          • {menu.clearanceNote}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {menu.stock <= 0 ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed"
                    >
                      Stok Menu Habis
                    </button>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={menu.stock}
                          aria-label={`Jumlah pesan ${menu.name}`}
                          value={rawCustom}
                          onChange={(e) =>
                            onCustomQtyChange(menu.id, e.target.value)
                          }
                          className="w-16 border border-slate-300 rounded-xl px-2 py-2 text-xs text-center font-bold text-slate-900 outline-none focus:border-[#143628]"
                        />
                        <button
                          type="button"
                          disabled={inCartQty >= menu.stock}
                          onClick={() => onAddToCart(menu, parsedCustomQty)}
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition shadow-xs ${
                            inCartQty >= menu.stock
                              ? "bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed"
                              : "bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer active:scale-[0.99]"
                          }`}
                        >
                          {inCartQty >= menu.stock
                            ? `Semua di Keranjang (${menu.stock})`
                            : inCartQty > 0
                            ? `+ Tambah (${inCartQty} dipilih)`
                            : "+ Tambah Pesanan"}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={inCartQty >= menu.stock}
                        onClick={() => onBuyAllStock(menu)}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed text-[#143628] border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                      >
                        {inCartQty >= menu.stock
                          ? `Seluruh Stok (${menu.stock} ${unitLabel}) Sudah Dipilih`
                          : `Beli Semua Stok (${menu.stock} ${unitLabel})`}
                      </button>
                    </>
                  )}

                  {isOwner && (
                    <div className="flex gap-1.5 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onEditMenu(menu)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Edit Menu
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMenu(menu)}
                        className="py-1.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
