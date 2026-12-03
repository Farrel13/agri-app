"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { orderMenuWithBalanceAction } from "@/app/actions/menu";
import ModalDialog from "@/components/ModalDialog";
import {
  MENU_CATEGORY_BADGES,
  MENU_CATEGORY_LABELS,
  type PublicRestaurantMenuItem,
  type PublicRestaurantProfile,
} from "@/lib/restaurant-finance";

interface PublicCartItem {
  menu: PublicRestaurantMenuItem;
  quantity: number;
}

interface PublicMenuClientProps {
  restaurant: PublicRestaurantProfile;
  menus: PublicRestaurantMenuItem[];
  allRestaurants?: PublicRestaurantProfile[];
  isLoggedIn?: boolean;
  isOwner?: boolean;
  defaultCustomerName?: string;
  restaurantBalance?: number;
}

const CATEGORIES = ["ALL", "MAKANAN", "MINUMAN", "CAMILAN", "PAKET", "LAINNYA"] as const;

export default function PublicMenuClient({
  restaurant,
  menus,
  allRestaurants = [],
  isLoggedIn = false,
  isOwner = false,
  defaultCustomerName = "",
  restaurantBalance = 0,
}: PublicMenuClientProps) {
  const router = useRouter();
  const baseId = useId();
  const cartStorageKey = `restoran_app_public_cart_${restaurant.username}`;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"POPULAR" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC">(
    "POPULAR"
  );
  const [cart, setCart] = useState<PublicCartItem[]>([]);
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [tableOrNote, setTableOrNote] = useState("");
  const [isSlipOpen, setIsSlipOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentBalance, setCurrentBalance] = useState(restaurantBalance);
  const [prevBalanceProp, setPrevBalanceProp] = useState(restaurantBalance);
  const [submittingBalance, setSubmittingBalance] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  if (restaurantBalance !== prevBalanceProp) {
    setPrevBalanceProp(restaurantBalance);
    setCurrentBalance(restaurantBalance);
  }

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed: PublicCartItem[] = JSON.parse(saved);
        const synced = parsed
          .map((ci) => {
            const latest = menus.find((m) => m.id === ci.menu.id);
            return latest && ci.quantity > 0 ? { menu: latest, quantity: ci.quantity } : null;
          })
          .filter((item): item is PublicCartItem => Boolean(item));
        queueMicrotask(() => setCart(synced));
      }
    } catch {
      // Abaikan error localStorage
    }
  }, [cartStorageKey, menus]);

  const updateCartAndPersist = (nextCart: PublicCartItem[]) => {
    setCart(nextCart);
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(nextCart));
    } catch {
      // Abaikan error localStorage
    }
  };

  const addToCart = (menu: PublicRestaurantMenuItem) => {
    const existing = cart.find((c) => c.menu.id === menu.id);
    const nextCart = existing
      ? cart.map((c) => (c.menu.id === menu.id ? { ...c, quantity: c.quantity + 1 } : c))
      : [...cart, { menu, quantity: 1 }];
    updateCartAndPersist(nextCart);
  };

  const updateQuantity = (menuId: string, nextQty: number) => {
    if (nextQty <= 0) {
      updateCartAndPersist(cart.filter((c) => c.menu.id !== menuId));
      return;
    }
    const clamped = Math.min(100, Math.floor(nextQty));
    updateCartAndPersist(
      cart.map((c) => (c.menu.id === menuId ? { ...c, quantity: clamped } : c))
    );
  };

  const filteredMenus = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return menus
      .filter((m) => {
        if (selectedCategory !== "ALL" && m.category !== selectedCategory) return false;
        if (!q) return true;
        const catLabel = (MENU_CATEGORY_LABELS[m.category] || m.category).toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          (m.notes ? m.notes.toLowerCase().includes(q) : false) ||
          catLabel.includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "PRICE_ASC") return a.sellingPrice - b.sellingPrice;
        if (sortBy === "PRICE_DESC") return b.sellingPrice - a.sellingPrice;
        if (sortBy === "NAME_ASC") return a.name.localeCompare(b.name, "id");
        return b.soldCount - a.soldCount;
      });
  }, [menus, searchQuery, selectedCategory, sortBy]);

  const totalPortions = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cart.reduce(
    (sum, item) => sum + item.menu.sellingPrice * item.quantity,
    0
  );

  const handleOrderWithBalance = async () => {
    if (!isLoggedIn || cart.length === 0) return;
    if (currentBalance < totalAmount) {
      setFeedback({
        type: "error",
        text: `Saldo pendapatan penjualan menu (Rp ${currentBalance.toLocaleString("id-ID")}) tidak mencukupi untuk total Rp ${totalAmount.toLocaleString("id-ID")}.`,
      });
      return;
    }

    setSubmittingBalance(true);
    const res = await orderMenuWithBalanceAction({
      restaurantUsername: restaurant.username,
      items: cart.map((item) => ({ menuId: item.menu.id, quantity: item.quantity })),
      customerName,
      tableOrNote,
    });
    setSubmittingBalance(false);

    if (res.success) {
      if (typeof res.remainingBalance === "number") {
        setCurrentBalance(res.remainingBalance);
      } else {
        setCurrentBalance((prev) => Math.max(0, prev - totalAmount));
      }
      updateCartAndPersist([]);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } else {
      setFeedback({ type: "error", text: res.message });
    }
  };

  const formattedOrderText = useMemo(() => {
    const lines = [
      `Pesanan Menu — ${restaurant.name}`,
      customerName.trim() ? `Pemesan: ${customerName.trim()}` : null,
      tableOrNote.trim() ? `Meja/Catatan: ${tableOrNote.trim()}` : null,
      "---",
      ...cart.map(
        (item) =>
          `• ${item.menu.name} x${item.quantity} = Rp ${(
            item.menu.sellingPrice * item.quantity
          ).toLocaleString("id-ID")}`
      ),
      "---",
      `Total (${totalPortions} porsi): Rp ${totalAmount.toLocaleString("id-ID")}`,
    ].filter(Boolean);
    return lines.join("\n");
  }, [cart, customerName, restaurant.name, tableOrNote, totalAmount, totalPortions]);

  const handleCopyOrder = async () => {
    try {
      await navigator.clipboard.writeText(formattedOrderText);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Header Publik (tampil jika belum login; jika sudah login pakai Navbar utama) */}
      {!isLoggedIn && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg font-extrabold text-[#143628] tracking-tight truncate">
                {restaurant.name}
              </span>
              <span className="hidden sm:inline-block text-[11px] bg-lime-50 text-[#143628] font-semibold px-2.5 py-0.5 rounded-full border border-lime-200 shrink-0">
                Menu Resmi Restoran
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
                    onChange={(e) =>
                      router.push(`/menu/${encodeURIComponent(e.target.value)}`)
                    }
                    className="border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-gray-700 bg-white focus:outline-none focus:border-[#143628]"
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
                className="text-xs sm:text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-3.5 py-2 rounded-xl transition shadow-2xs"
              >
                Masuk Pengelola
              </Link>
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] ${
              feedback.type === "success" ? "bg-[#143628] text-white" : "bg-rose-700 text-white"
            }`}
          >
            <span className="flex-1">{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-85 hover:opacity-100 font-bold cursor-pointer"
              aria-label="Tutup pesan"
            >
              ✕
            </button>
          </div>
        )}

        {/* Banner Identitas Restoran */}
        <section className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1.5">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider bg-[#84cc16]/20 text-[#84cc16] border border-[#84cc16]/30 px-2.5 py-0.5 rounded-full">
              Etalase Menu • @{restaurant.username}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {restaurant.name}
            </h1>
            <p className="text-xs sm:text-sm text-stone-200/85 max-w-xl">
              Menampilkan semua hidangan dan minuman yang tersedia khusus di{" "}
              <strong>{restaurant.name}</strong>. Pilih menu favorit Anda untuk menyiapkan ringkasan pesanan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isLoggedIn && allRestaurants.length > 1 && (
              <div>
                <label htmlFor={`${baseId}-logged-switch-resto`} className="sr-only">
                  Pilih restoran
                </label>
                <select
                  id={`${baseId}-logged-switch-resto`}
                  value={restaurant.username}
                  onChange={(e) =>
                    router.push(`/menu/${encodeURIComponent(e.target.value)}`)
                  }
                  className="border border-white/25 rounded-xl px-3 py-2.5 text-xs font-semibold text-white bg-white/10 focus:outline-none focus:bg-[#143628]"
                >
                  {allRestaurants.map((r) => (
                    <option key={r.id} value={r.username} className="text-gray-900 bg-white">
                      {r.name} ({r.menuCount} menu)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-4 py-3 text-left sm:text-right shrink-0">
              <span className="text-[11px] text-lime-200 font-semibold block">
                Menu Tersedia
              </span>
              <span className="text-2xl font-black text-white">
                {menus.length} <span className="text-xs font-medium">pilihan</span>
              </span>
            </div>
          </div>
        </section>

        {/* Layout 2 Kolom (70% Menu / 30% Keranjang Pelanggan) */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="w-full lg:w-[70%] min-w-0 space-y-4">
            <search className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <label htmlFor={`${baseId}-pub-search`} className="sr-only">
                    Cari menu di restoran ini
                  </label>
                  <svg
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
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
                    placeholder={`Cari menu di ${restaurant.name}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    className="pl-10 pr-8 py-2.5 rounded-xl border border-gray-200 bg-white text-sm w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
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
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as "POPULAR" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC"
                      )
                    }
                    className="w-full sm:w-auto px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
                  >
                    <option value="POPULAR">Urutkan: Paling Laris</option>
                    <option value="PRICE_ASC">Harga Terendah</option>
                    <option value="PRICE_DESC">Harga Tertinggi</option>
                    <option value="NAME_ASC">Nama A - Z</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      selectedCategory === cat
                        ? "bg-[#143628] text-white border-[#143628] shadow-2xs"
                        : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {cat === "ALL" ? "Semua Menu" : MENU_CATEGORY_LABELS[cat] || cat}
                  </button>
                ))}
              </div>
            </search>

            {filteredMenus.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-gray-200 p-8 space-y-2">
                <p className="font-bold text-gray-800 text-sm">
                  {menus.length === 0
                    ? "Belum ada menu yang dipublikasikan oleh restoran ini"
                    : "Menu tidak ditemukan"}
                </p>
                <p className="text-xs text-gray-500">
                  {menus.length === 0
                    ? "Pemilik restoran dapat menambahkan daftar menu melalui dashboard pengelola."
                    : "Coba kata kunci lain atau pilih kategori Semua Menu."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredMenus.map((menu) => {
                  const catBadge =
                    MENU_CATEGORY_BADGES[menu.category] || MENU_CATEGORY_BADGES.LAINNYA;
                  const inCartQty = cart.find((c) => c.menu.id === menu.id)?.quantity || 0;

                  return (
                    <article
                      key={menu.id}
                      className="bg-white rounded-2xl border border-gray-200 shadow-xs hover:shadow-md transition-shadow p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${catBadge}`}
                          >
                            {MENU_CATEGORY_LABELS[menu.category] || menu.category}
                          </span>
                          {menu.soldCount > 0 && (
                            <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                              Favorit ({menu.soldCount}+)
                            </span>
                          )}
                        </div>

                        <h2 className="font-bold text-gray-900 text-base leading-snug">
                          {menu.name}
                        </h2>

                        {menu.notes ? (
                          <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                            {menu.notes}
                          </p>
                        ) : (
                          <p className="text-xs text-gray-400">
                            Sajian segar dari dapur {restaurant.name}.
                          </p>
                        )}

                        <div className="pt-1 flex items-baseline gap-1">
                          <span className="text-lg font-extrabold text-[#143628]">
                            Rp {menu.sellingPrice.toLocaleString("id-ID")}
                          </span>
                          <span className="text-xs font-medium text-gray-500">
                            / {menu.yieldUnit || "porsi"}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => addToCart(menu)}
                        className="w-full py-2.5 px-3 rounded-xl text-xs font-bold transition bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer shadow-xs active:scale-[0.99]"
                      >
                        {inCartQty > 0
                          ? `+ Tambah Lagi (${inCartQty} dipilih)`
                          : "+ Pilih Menu Ini"}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Keranjang Ringkasan Pesanan Pelanggan */}
          <aside
            id="ringkasan-pesanan"
            className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-20 scroll-mt-20"
          >
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <span className="font-bold text-gray-900 text-sm">Pesanan Anda</span>
                <span className="bg-lime-100 text-[#143628] text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {totalPortions} porsi
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-xs font-semibold text-gray-700">
                    Daftar pesanan masih kosong
                  </p>
                  <p className="text-[11px] text-gray-400 max-w-52 mx-auto">
                    Pilih menu di sebelah kiri untuk membuat daftar pesanan yang siap ditunjukkan ke kasir.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div
                        key={item.menu.id}
                        className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0 gap-2"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-800 truncate">
                            {item.menu.name}
                          </p>
                          <p className="text-[11px] text-[#143628] font-bold">
                            Rp {(item.menu.sellingPrice * item.quantity).toLocaleString("id-ID")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.menu.id, item.quantity - 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
                            aria-label={`Kurangi ${item.menu.name}`}
                          >
                            -
                          </button>
                          <span className="w-7 text-center text-xs font-bold text-gray-800">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.menu.id, item.quantity + 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
                            aria-label={`Tambah ${item.menu.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label
                        htmlFor={`${baseId}-cust-name`}
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Nama Pemesan
                      </label>
                      <input
                        id={`${baseId}-cust-name`}
                        type="text"
                        autoComplete="name"
                        placeholder="cth: Andi"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${baseId}-cust-note`}
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Nomor Meja / Catatan
                      </label>
                      <input
                        id={`${baseId}-cust-note`}
                        type="text"
                        required
                        placeholder="cth: Meja 5, tidak pedas"
                        value={tableOrNote}
                        onChange={(e) => setTableOrNote(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center font-bold text-base border-t border-gray-100 pt-3">
                    <span className="text-gray-900">Estimasi Total</span>
                    <span className="text-[#143628]">
                      Rp {totalAmount.toLocaleString("id-ID")}
                    </span>
                  </div>

                  {isLoggedIn && (
                    <div
                      className={`rounded-xl p-2.5 text-[11px] border space-y-1 ${
                        currentBalance < totalAmount
                          ? "bg-rose-50 border-rose-200 text-rose-700"
                          : "bg-amber-50 border-amber-200 text-amber-900"
                      }`}
                    >
                      <div className="flex justify-between font-semibold">
                        <span>Saldo Pendapatan Menu:</span>
                        <span>Rp {currentBalance.toLocaleString("id-ID")}</span>
                      </div>
                      {currentBalance < totalAmount ? (
                        <p>Saldo tidak cukup untuk bayar dari pendapatan penjualan menu.</p>
                      ) : isOwner ? (
                        <p>
                          Setiap bayar oleh akun restoran langsung memotong{" "}
                          <strong>Saldo Pendapatan</strong> (sisa Rp{" "}
                          {(currentBalance - totalAmount).toLocaleString("id-ID")}) sebagai{" "}
                          <strong>Konsumsi Sendiri</strong>.
                        </p>
                      ) : (
                        <p>
                          Setiap bayar oleh akun restoran langsung memotong{" "}
                          <strong>Saldo Pendapatan</strong> (sisa Rp{" "}
                          {(currentBalance - totalAmount).toLocaleString("id-ID")}).
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    {isLoggedIn ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateCartAndPersist([])}
                          className="px-3 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          disabled={submittingBalance || currentBalance < totalAmount}
                          onClick={handleOrderWithBalance}
                          className="flex-1 py-2.5 px-3 bg-[#143628] hover:bg-[#0e271d] disabled:opacity-50 text-white rounded-xl font-bold text-xs sm:text-sm transition shadow-xs cursor-pointer"
                        >
                          {submittingBalance
                            ? "Memproses..."
                            : isOwner
                            ? "Bayar Konsumsi Sendiri (Potong Saldo)"
                            : "Bayar & Potong Saldo Pendapatan"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateCartAndPersist([])}
                          className="px-3 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsSlipOpen(true)}
                          className="flex-1 py-2.5 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl font-bold text-xs sm:text-sm transition shadow-xs cursor-pointer"
                        >
                          Lihat Ringkasan Pesanan
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-4 left-4 right-4 z-30">
          <a
            href="#ringkasan-pesanan"
            className="flex items-center justify-between gap-3 bg-[#143628] hover:bg-[#0e271d] text-white px-4 py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div>
              <span className="text-[11px] text-lime-200 font-medium block">
                {cart.length} menu ({totalPortions} porsi)
              </span>
              <span className="text-sm font-bold">
                Rp {totalAmount.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-3 py-1.5 rounded-xl shrink-0">
              Lihat Pesanan →
            </span>
          </a>
        </div>
      )}

      {/* Modal Slip Pesanan Pelanggan */}
      <ModalDialog
        isOpen={isSlipOpen}
        onClose={() => setIsSlipOpen(false)}
        titleId={`${baseId}-slip-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-gray-200 pb-3">
            <h1 id={`${baseId}-slip-title`} className="font-bold text-gray-900 text-base">
              Ringkasan Pesanan — {restaurant.name}
            </h1>
            <button
              type="button"
              onClick={() => setIsSlipOpen(false)}
              className="text-gray-400 hover:text-gray-600 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <pre className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 text-xs text-gray-800 whitespace-pre-wrap font-sans leading-relaxed">
            {formattedOrderText}
          </pre>

          <p className="text-[11px] text-gray-500">
            Tunjukkan ringkasan ini ke kasir {restaurant.name} atau salin teks pesanan untuk dikirim via WhatsApp.
          </p>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsSlipOpen(false)}
              className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleCopyOrder}
              className="flex-1 py-2.5 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {copied ? "Tersalin ✓" : "Salin Teks Pesanan"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
