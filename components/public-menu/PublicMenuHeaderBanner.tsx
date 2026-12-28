"use client";

import Link from "next/link";
import RestaurantIngredientSection from "@/components/RestaurantIngredientSection";
import type {
  PublicRestaurantProfile,
  RestaurantIngredientItem,
  RestaurantMenuIngredientUsageItem,
  RestaurantMenuItem,
} from "@/lib/restaurant-finance";

interface PublicMenuHeaderBannerProps {
  baseId: string;
  restaurant: PublicRestaurantProfile;
  allRestaurants: PublicRestaurantProfile[];
  menuCount: number;
  isLoggedIn: boolean;
  isOwner: boolean;
  currentBalance: number;
  ownerMenus: RestaurantMenuItem[];
  ownerIngredients: RestaurantIngredientItem[];
  ownerIngredientUsages: RestaurantMenuIngredientUsageItem[];
  onSwitchRestaurant: (username: string) => void;
  onCreateMenu: () => void;
  onCreateMenuFromIngredient: (ing: RestaurantIngredientItem) => void;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
}

export default function PublicMenuHeaderBanner({
  baseId,
  restaurant,
  allRestaurants,
  menuCount,
  isLoggedIn,
  isOwner,
  currentBalance,
  ownerMenus,
  ownerIngredients,
  ownerIngredientUsages,
  onSwitchRestaurant,
  onCreateMenu,
  onCreateMenuFromIngredient,
  onNotify,
}: PublicMenuHeaderBannerProps) {
  return (
    <>
      {!isLoggedIn && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E5E2DA]">
          <div className="max-w-7xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-serif text-lg font-bold text-[#143628] tracking-tight truncate">
                {restaurant.name}
              </span>
              <span className="hidden sm:inline-block text-xs text-stone-500 shrink-0">
                · Menu Resmi
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {allRestaurants.length > 1 && (
                <div>
                  <label htmlFor={`${baseId}-switch-resto`} className="sr-only">
                    Pilih restoran
                  </label>
                  <select
                    id={`${baseId}-switch-resto`}
                    value={restaurant.username}
                    onChange={(e) => onSwitchRestaurant(e.target.value)}
                    className="max-w-32 sm:max-w-52 truncate border border-[#E5E2DA] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-stone-700 bg-white focus:outline-none focus:border-[#143628]"
                  >
                    {allRestaurants.map((r) => (
                      <option key={r.id} value={r.username}>
                        {r.name} ({r.menuCount} menu)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <Link
                href="/login"
                className="text-xs sm:text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-2.5 sm:px-3.5 py-2 rounded-xl transition shadow-2xs whitespace-nowrap shrink-0"
              >
                Masuk Pengelola
              </Link>
            </div>
          </div>
        </header>
      )}

      <section className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2B563]">
            Etalase Menu · @{restaurant.username}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight">
            {restaurant.name}
          </h1>
          <p className="text-xs sm:text-sm text-white/80 max-w-xl leading-relaxed">
            Menampilkan semua hidangan dan minuman yang tersedia khusus di{" "}
            <strong className="text-white">{restaurant.name}</strong>. Pilih menu favorit Anda untuk
            menyiapkan ringkasan pesanan.
          </p>
        </div>
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-3 shrink-0">
          {isLoggedIn && allRestaurants.length > 1 && (
            <div className="max-w-full">
              <label
                htmlFor={`${baseId}-logged-switch-resto`}
                className="sr-only"
              >
                Pilih restoran
              </label>
              <select
                id={`${baseId}-logged-switch-resto`}
                value={restaurant.username}
                onChange={(e) => onSwitchRestaurant(e.target.value)}
                className="max-w-full sm:max-w-56 truncate border border-white/25 rounded-xl px-3 py-2.5 text-xs font-semibold text-white bg-white/10 focus:outline-none focus:bg-[#143628]"
              >
                {allRestaurants.map((r) => (
                  <option
                    key={r.id}
                    value={r.username}
                    className="text-stone-900 bg-white"
                  >
                    {r.name} ({r.menuCount} menu)
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-4 py-3 text-left sm:text-right">
            <span className="text-[11px] text-[#E2B563] font-semibold block">
              Menu Tersedia
            </span>
            <span className="text-2xl font-extrabold text-white">
              {menuCount} <span className="text-xs font-medium text-white/80">pilihan</span>
            </span>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={onCreateMenu}
              className="px-4 py-3 rounded-xl bg-white hover:bg-[#F7F6F2] text-[#143628] text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
            >
              + Tambah Menu Dijual
            </button>
          )}
        </div>
      </section>

      {isOwner && (
        <div className="space-y-4">
          <div className="bg-[#EBF1EC] border border-[#C5D7CA] rounded-xl px-4 py-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs">
            <div className="text-[#143628] space-y-0.5">
              <div>
                <strong>
                  Mode Pemilik Restoran (Sinkron Laporan Keuangan):
                </strong>{" "}
                Tambah menu memakai bahan pokok dapur, hitung HPP, atau minta
                rekomendasi AI langsung dari halaman ini. Perubahan otomatis
                tersinkron dengan{" "}
                <Link href="/restoran/keuangan" className="underline font-bold">
                  Laporan Keuangan
                </Link>
                .
              </div>
              <div>
                Saldo Pendapatan Menu Tersedia:{" "}
                <strong>Rp {currentBalance.toLocaleString("id-ID")}</strong> —
                setiap pembayaran menu oleh akun restoran langsung memotong
                saldo pendapatan ini.
              </div>
            </div>
            <button
              type="button"
              onClick={onCreateMenu}
              className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white font-semibold shrink-0 cursor-pointer"
            >
              + Tambah Menu Baru
            </button>
          </div>

          <RestaurantIngredientSection
            ingredients={ownerIngredients}
            usages={ownerIngredientUsages}
            menus={ownerMenus}
            onCreateMenuFromIngredient={onCreateMenuFromIngredient}
            onNotify={onNotify}
          />
        </div>
      )}
    </>
  );
}
