"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkoutPosOrderAction, checkoutSelfConsumptionPosAction } from "@/app/actions/menu";
import RestaurantIngredientSection from "@/components/RestaurantIngredientSection";
import RestaurantMenuModal from "@/components/RestaurantMenuModal";
import RestoranKeuanganView from "@/components/RestoranKeuanganView";
import type { RestoranFinancialPayload } from "@/lib/restoran-data";
import {
  calculateMenuMetrics,
  MENU_CATEGORY_BADGES,
  MENU_CATEGORY_LABELS,
  type MenuPricingModeType,
  type RestaurantIngredientItem,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";

interface CartItem {
  menu: RestaurantMenuItem;
  quantity: number;
}

interface RestoranDashboardClientProps {
  restaurant: {
    id: string;
    name: string;
    username: string;
  };
  financialData: RestoranFinancialPayload;
}

const CATEGORIES = ["ALL", "MAKANAN", "MINUMAN", "CAMILAN", "PAKET", "LAINNYA"] as const;

export default function RestoranDashboardClient({
  restaurant,
  financialData,
}: RestoranDashboardClientProps) {
  const router = useRouter();
  const baseId = useId();
  const cartStorageKey = `restoran_app_pos_cart_${restaurant.username}`;

  const [activeTab, setActiveTab] = useState<"MENU_KASIR" | "KEUANGAN">("MENU_KASIR");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<
    "DEFAULT" | "POPULAR_DESC" | "PRICE_ASC" | "PRICE_DESC" | "MARGIN_DESC"
  >("DEFAULT");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [posMode, setPosMode] = useState<"PENJUALAN" | "KONSUMSI_SENDIRI">("PENJUALAN");
  const [paymentMethod, setPaymentMethod] = useState<"TUNAI" | "QRIS" | "TRANSFER" | "E_WALLET">("TUNAI");
  const [customerNote, setCustomerNote] = useState("");
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [customQtyMap, setCustomQtyMap] = useState<Record<string, string>>({});
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RestaurantMenuItem | null>(null);
  const [modalPricingMode, setModalPricingMode] = useState<MenuPricingModeType>("BELUM_BIASA");
  const [preselectedIngredient, setPreselectedIngredient] =
    useState<RestaurantIngredientItem | null>(null);

  const openCreateMenuModal = (defaultMode: MenuPricingModeType = "BELUM_BIASA") => {
    if (financialData.ingredients.filter((i) => i.remainingQty > 0).length === 0) {
      setMessage({
        type: "error",
        text: "Bahan untuk menu tidak ada! Selesaikan pesanan bahan dari Hub atau tambah stok bahan terlebih dahulu.",
      });
    }
    setEditingMenu(null);
    setPreselectedIngredient(null);
    setModalPricingMode(defaultMode);
    setIsMenuModalOpen(true);
  };

  const openCreateMenuFromIngredient = (ing: RestaurantIngredientItem) => {
    setEditingMenu(null);
    setModalPricingMode("BELUM_BIASA");
    setPreselectedIngredient(ing);
    setIsMenuModalOpen(true);
  };

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  // Muat keranjang POS dari localStorage & sinkronkan dengan menu terbaru restoran ini
  useEffect(() => {
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed: CartItem[] = JSON.parse(saved);
        const synced = parsed
          .map((ci) => {
            const latest = financialData.menus.find((m) => m.id === ci.menu.id);
            return latest && ci.quantity > 0 ? { menu: latest, quantity: ci.quantity } : null;
          })
          .filter((item): item is CartItem => Boolean(item));
        queueMicrotask(() => setCart(synced));
      }
    } catch {
      // Abaikan error localStorage
    }
  }, [cartStorageKey, financialData.menus]);

  const updateCartAndPersist = (nextCart: CartItem[]) => {
    setCart(nextCart);
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(nextCart));
    } catch {
      // Abaikan error localStorage
    }
  };

  const addToCart = (menu: RestaurantMenuItem, qtyToAdd = 1) => {
    setMessage(null);
    const cleanAdd = Math.max(1, Math.floor(qtyToAdd));
    const existing = cart.find((c) => c.menu.id === menu.id);
    const nextQty = (existing ? existing.quantity : 0) + cleanAdd;
    const clampedQty =
      posMode === "KONSUMSI_SENDIRI" && menu.stock > 0
        ? Math.min(menu.stock, nextQty)
        : nextQty;
    const nextCart = existing
      ? cart.map((c) => (c.menu.id === menu.id ? { ...c, quantity: clampedQty } : c))
      : [...cart, { menu, quantity: clampedQty }];
    updateCartAndPersist(nextCart);
  };

  const buyAllMenuStock = (menu: RestaurantMenuItem) => {
    setMessage(null);
    if (menu.stock <= 0) {
      setMessage({ type: "error", text: `Stok "${menu.name}" sedang habis.` });
      return;
    }
    const existing = cart.find((c) => c.menu.id === menu.id);
    const nextCart = existing
      ? cart.map((c) => (c.menu.id === menu.id ? { ...c, quantity: menu.stock } : c))
      : [...cart, { menu, quantity: menu.stock }];
    updateCartAndPersist(nextCart);
    setCustomQtyMap((prev) => ({ ...prev, [menu.id]: String(menu.stock) }));
    setMessage({
      type: "success",
      text: `Seluruh stok "${menu.name}" (${menu.stock} ${menu.yieldUnit || "porsi"}) dimasukkan ke kasir.`,
    });
  };

  const updateQuantity = (menuId: string, nextQty: number) => {
    if (isNaN(nextQty) || nextQty <= 0) {
      removeFromCart(menuId);
      return;
    }
    const target = cart.find((c) => c.menu.id === menuId);
    const floored = Math.floor(nextQty);
    const clamped =
      posMode === "KONSUMSI_SENDIRI" && target && target.menu.stock > 0
        ? Math.min(target.menu.stock, floored)
        : Math.min(1_000_000, floored);
    updateCartAndPersist(
      cart.map((c) => (c.menu.id === menuId ? { ...c, quantity: clamped } : c))
    );
  };

  const removeFromCart = (menuId: string) => {
    updateCartAndPersist(cart.filter((c) => c.menu.id !== menuId));
  };

  const filteredMenus = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return financialData.menus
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
        if (sortBy === "POPULAR_DESC") return b.soldCount - a.soldCount;
        if (sortBy === "PRICE_ASC") return a.sellingPrice - b.sellingPrice;
        if (sortBy === "PRICE_DESC") return b.sellingPrice - a.sellingPrice;
        if (sortBy === "MARGIN_DESC") {
          const ma = calculateMenuMetrics({
            expenseAmount: a.expenseAmount,
            sellingPrice: a.sellingPrice,
            portionProduced: a.portionProduced,
            soldCount: a.soldCount,
          }).unitMarginPercent;
          const mb = calculateMenuMetrics({
            expenseAmount: b.expenseAmount,
            sellingPrice: b.sellingPrice,
            portionProduced: b.portionProduced,
            soldCount: b.soldCount,
          }).unitMarginPercent;
          return mb - ma;
        }
        return 0;
      });
  }, [financialData.menus, searchQuery, selectedCategory, sortBy]);

  // Ringkasan KPI singkat khusus restoran ini
  const summary = useMemo(() => {
    let totalPortionsSold = 0;
    let totalMenuRevenue = 0;
    let totalMenuExpense = 0;

    for (const m of financialData.menus) {
      totalPortionsSold += m.soldCount;
      totalMenuRevenue += m.sellingPrice * m.soldCount;
      totalMenuExpense += m.expenseAmount;
    }

    return {
      menuCount: financialData.menus.length,
      totalPortionsSold,
      totalMenuRevenue,
      menuNet: totalMenuRevenue - totalMenuExpense,
    };
  }, [financialData.menus]);

  const availableBalance = financialData.balanceSummary?.availableBalance ?? 0;
  const totalBalanceUsed = financialData.balanceSummary?.totalBalanceUsed ?? 0;

  const totalCartPortions = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartAmount = cart.reduce(
    (sum, item) => sum + item.menu.sellingPrice * item.quantity,
    0
  );
  const hasStockShortageForSelfConsume =
    posMode === "KONSUMSI_SENDIRI" &&
    cart.some((item) => item.quantity > item.menu.stock);
  const isInsufficientBalance =
    posMode === "KONSUMSI_SENDIRI" && totalCartAmount > availableBalance;

  const handleCheckoutPos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (posMode === "KONSUMSI_SENDIRI") {
      if (isInsufficientBalance) {
        setMessage({
          type: "error",
          text: `Saldo pendapatan penjualan menu (Rp ${availableBalance.toLocaleString("id-ID")}) tidak mencukupi untuk konsumsi senilai Rp ${totalCartAmount.toLocaleString("id-ID")}.`,
        });
        return;
      }
      if (hasStockShortageForSelfConsume) {
        setMessage({
          type: "error",
          text: "Sebagian porsi melebihi stok menu yang tersedia.",
        });
        return;
      }
    }

    setSubmitting(true);
    setMessage(null);

    const res =
      posMode === "KONSUMSI_SENDIRI"
        ? await checkoutSelfConsumptionPosAction({
            items: cart.map((item) => ({
              menuId: item.menu.id,
              quantity: item.quantity,
            })),
            customerNote,
            consumedAt: saleDate,
          })
        : await checkoutPosOrderAction({
            items: cart.map((item) => ({
              menuId: item.menu.id,
              quantity: item.quantity,
            })),
            paymentMethod,
            customerNote,
            soldAt: saleDate,
          });

    setSubmitting(false);
    if (res.success) {
      setMessage({ type: "success", text: res.message });
      updateCartAndPersist([]);
      setCustomerNote("");
      router.refresh();
    } else {
      setMessage({ type: "error", text: res.message });
    }
  };

  return (
    <main className="min-h-screen bg-[#F7F6F2]">
      {message && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] ${
            message.type === "success" ? "bg-[#143628] text-white" : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="opacity-80 hover:opacity-100 text-sm font-bold cursor-pointer"
            aria-label="Tutup pesan"
          >
            ✕
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Header Halaman */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-stone-900">
                {activeTab === "MENU_KASIR"
                  ? `Daftar Menu & Kasir — ${restaurant.name}`
                  : `Kelola Menu & Keuangan — ${restaurant.name}`}
              </h1>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA]">
                @{restaurant.username}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              {activeTab === "MENU_KASIR"
                ? "Menampilkan seluruh menu milik restoran Anda saja. Catat pesanan pelanggan langsung masuk ke laporan penjualan."
                : "Atur daftar menu restoran, hitung modal & harga jual, catat penjualan, dan pantau laba bersih."}
            </p>
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-auto max-w-full overflow-x-auto flex bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab("MENU_KASIR")}
                className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "MENU_KASIR"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Menu &amp; Kasir ({financialData.menus.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("KEUANGAN")}
                className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "KEUANGAN"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Kelola &amp; Keuangan
              </button>
            </div>

            <Link
              href={`/menu/${encodeURIComponent(restaurant.username)}`}
              className="bg-white border border-stone-200 rounded-xl px-3 py-2 text-xs font-semibold text-[#143628] hover:bg-[#dce7df] hover:border-[#C5D7CA] flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <span>Etalase Publik</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {activeTab === "KEUANGAN" ? (
          <RestoranKeuanganView
            menus={financialData.menus}
            menuSales={financialData.menuSales}
            selfConsumptions={financialData.selfConsumptions}
            balanceMenuOrders={financialData.balanceMenuOrders}
            balanceSummary={financialData.balanceSummary}
            hubOrders={financialData.hubOrders}
            expenses={financialData.expenses}
            ingredients={financialData.ingredients}
            menuIngredientUsages={financialData.menuIngredientUsages}
            onNotify={setMessage}
          />
        ) : (
          <>
            {/* Strip KPI Singkat Restoran */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white rounded-xl border border-stone-200 p-3.5 sm:p-4 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Total Menu Restoran
                </span>
                <p className="text-lg sm:text-xl font-black text-stone-900 mt-1 break-words">
                  {summary.menuCount} <span className="text-xs font-semibold text-stone-500">menu</span>
                </p>
              </div>
              <div className="bg-white rounded-xl border border-stone-200 p-3.5 sm:p-4 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Total Porsi Terjual
                </span>
                <p className="text-lg sm:text-xl font-black text-stone-900 mt-1 break-words">
                  {summary.totalPortionsSold.toLocaleString("id-ID")}{" "}
                  <span className="text-xs font-semibold text-stone-500">porsi</span>
                </p>
              </div>
              <div className="bg-white rounded-xl border border-[#C5D7CA] p-3.5 sm:p-4 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#143628]">
                  Omzet Penjualan Menu
                </span>
                <p className="text-lg sm:text-xl font-black text-[#143628] mt-1 break-words">
                  Rp {summary.totalMenuRevenue.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="bg-linear-to-br from-[#143628] to-[#0e271d] text-white rounded-xl border border-[#143628] p-3.5 sm:p-4 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  Saldo Pendapatan Tersedia
                </span>
                <p className="text-lg sm:text-xl font-black text-white mt-1 break-words">
                  Rp {availableBalance.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] text-emerald-100 block mt-0.5 break-words">
                  Terpakai: -Rp {totalBalanceUsed.toLocaleString("id-ID")}
                </span>
              </div>
              <div className="bg-[#EBF1EC] rounded-xl border border-[#C5D7CA] p-3.5 sm:p-4 shadow-2xs col-span-2 lg:col-span-1 min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#143628]">
                  Selisih Modal → Omzet
                </span>
                <p
                  className={`text-lg sm:text-xl font-extrabold mt-1 break-words ${
                    summary.menuNet >= 0 ? "text-[#143628]" : "text-rose-600"
                  }`}
                >
                  {summary.menuNet >= 0 ? "+" : ""}Rp {summary.menuNet.toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            {/* Panel Bahan Baku Menu yang Sudah Sampai di Restoran */}
            <RestaurantIngredientSection
              ingredients={financialData.ingredients}
              usages={financialData.menuIngredientUsages}
              menus={financialData.menus}
              onCreateMenuFromIngredient={openCreateMenuFromIngredient}
              onNotify={(msg) => setMessage(msg)}
            />

            {/* Konten Utama 2 Kolom (Katalog Menu Kiri 70%, Kasir Pesanan Kanan 30%) */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              {/* Kolom Kiri: Pencarian, Filter Kategori & Grid Menu */}
              <div className="w-full lg:w-[70%] min-w-0 space-y-4">
                <search className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <label htmlFor={`${baseId}-search-menu`} className="sr-only">
                        Cari menu restoran
                      </label>
                      <svg
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none"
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
                        id={`${baseId}-search-menu`}
                        type="search"
                        placeholder="Cari nama menu atau deskripsi..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="search"
                        className="pl-10 pr-8 py-2.5 rounded-xl border border-stone-200 bg-white text-sm w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs transition"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Hapus pencarian"
                          className="absolute inset-y-0 right-3 flex items-center text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <label htmlFor={`${baseId}-sort-menu`} className="sr-only">
                        Urutkan menu
                      </label>
                      <select
                        id={`${baseId}-sort-menu`}
                        value={sortBy}
                        onChange={(e) =>
                          setSortBy(
                            e.target.value as
                              | "DEFAULT"
                              | "POPULAR_DESC"
                              | "PRICE_ASC"
                              | "PRICE_DESC"
                              | "MARGIN_DESC"
                          )
                        }
                        className="px-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
                      >
                        <option value="DEFAULT">Urutkan: Terbaru</option>
                        <option value="POPULAR_DESC">Paling Laris</option>
                        <option value="PRICE_ASC">Harga Terendah</option>
                        <option value="PRICE_DESC">Harga Tertinggi</option>
                        <option value="MARGIN_DESC">Margin Tertinggi</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => openCreateMenuModal("BELUM_BIASA")}
                        className="px-3.5 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold transition shadow-2xs cursor-pointer shrink-0"
                      >
                        + Tambah Menu Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("KEUANGAN")}
                        className="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold transition shadow-2xs cursor-pointer shrink-0"
                      >
                        Kelola Keuangan
                      </button>
                    </div>
                  </div>

                  {/* Filter Pill Kategori */}
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          selectedCategory === cat
                            ? "bg-[#143628] text-white border-[#143628] shadow-2xs"
                            : "bg-white text-stone-600 border-stone-200 hover:bg-stone-50"
                        }`}
                      >
                        {cat === "ALL" ? "Semua Kategori" : MENU_CATEGORY_LABELS[cat] || cat}
                      </button>
                    ))}
                  </div>
                </search>

                {/* Grid Semua Menu Restoran */}
                {filteredMenus.length === 0 ? (
                  <div className="py-16 text-center bg-white rounded-2xl border border-stone-200 p-8 space-y-3">
                    <p className="font-bold text-stone-800 text-sm">
                      {financialData.menus.length === 0
                        ? "Restoran Anda belum memiliki daftar menu"
                        : "Menu tidak ditemukan"}
                    </p>
                    <p className="text-stone-500 text-xs max-w-md mx-auto">
                      {financialData.menus.length === 0
                        ? "Tambahkan menu pertama Anda di tab Kelola & Keuangan agar tampil di sini dan di etalase pelanggan."
                        : "Coba ubah kata kunci pencarian atau pilih kategori lain."}
                    </p>
                    {financialData.menus.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openCreateMenuModal("BELUM_BIASA")}
                        className="px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl text-xs font-semibold transition cursor-pointer"
                      >
                        + Tambah Menu Pertama
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedCategory("ALL");
                        }}
                        className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                      >
                        Reset Filter &amp; Pencarian
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredMenus.map((menu) => {
                      const metrics = calculateMenuMetrics({
                        expenseAmount: menu.expenseAmount,
                        sellingPrice: menu.sellingPrice,
                        portionProduced: menu.portionProduced,
                        soldCount: menu.soldCount,
                      });
                      const inCartQty =
                        cart.find((item) => item.menu.id === menu.id)?.quantity || 0;
                      const catBadge =
                        MENU_CATEGORY_BADGES[menu.category] || MENU_CATEGORY_BADGES.LAINNYA;
                      const unitLabel = menu.yieldUnit || "porsi";
                      const rawCustom = customQtyMap[menu.id] ?? "1";
                      const parsedCustomQty = Math.max(1, Math.floor(Number(rawCustom) || 1));
                      const usedForMenu = financialData.menuIngredientUsages.filter(
                        (u) => u.menuId === menu.id
                      );

                      return (
                        <article
                          key={menu.id}
                          className="bg-white rounded-2xl border border-stone-200 shadow-xs hover:shadow-md transition-shadow p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${catBadge}`}
                              >
                                {MENU_CATEGORY_LABELS[menu.category] || menu.category}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                    menu.stock <= 0
                                      ? "bg-rose-50 text-rose-700 border-rose-200"
                                      : "bg-stone-50 text-stone-700 border-stone-200"
                                  }`}
                                >
                                  Stok: {menu.stock} {unitLabel}
                                </span>
                                <span className="text-[11px] font-semibold text-stone-500">
                                  {menu.soldCount} terjual
                                </span>
                              </div>
                            </div>

                            <div>
                              <h2 className="font-bold text-stone-900 text-base leading-snug line-clamp-1">
                                {menu.name}
                              </h2>
                              {menu.notes ? (
                                <p className="text-xs text-stone-500 mt-1 line-clamp-2 leading-relaxed">
                                  {menu.notes}
                                </p>
                              ) : (
                                <p className="text-xs text-stone-400 italic mt-1">
                                  Menu eksklusif {restaurant.name}
                                </p>
                              )}
                            </div>

                            {usedForMenu.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {usedForMenu.slice(0, 3).map((u) => (
                                  <span
                                    key={u.id}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200"
                                  >
                                    {u.ingredientName} ({u.quantityUsed} {u.unit})
                                  </span>
                                ))}
                                {usedForMenu.length > 3 && (
                                  <span className="text-[10px] text-stone-500">
                                    +{usedForMenu.length - 3} bahan
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="pt-1 flex items-baseline gap-1">
                              <span className="text-lg font-extrabold text-[#143628]">
                                Rp {menu.sellingPrice.toLocaleString("id-ID")}
                              </span>
                              <span className="text-xs font-medium text-stone-500">
                                / {unitLabel}
                              </span>
                            </div>

                            {/* Insight Modal & Margin Khusus Pemilik Restoran */}
                            <div className="bg-stone-50 border border-stone-100 rounded-xl p-2.5 text-[11px] flex items-center justify-between gap-2">
                              <span className="text-stone-600">
                                Modal: <strong className="text-stone-800">Rp {metrics.costPerPortion.toLocaleString("id-ID")}</strong>
                              </span>
                              <span
                                className={`font-bold px-1.5 py-0.5 rounded ${
                                  metrics.profitPerPortion >= 0
                                    ? "bg-[#EBF1EC] text-[#143628]"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                Margin {metrics.unitMarginPercent}%
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                aria-label={`Jumlah custom ${menu.name}`}
                                value={rawCustom}
                                onChange={(e) =>
                                  setCustomQtyMap((prev) => ({
                                    ...prev,
                                    [menu.id]: e.target.value,
                                  }))
                                }
                                className="w-14 border border-stone-300 rounded-xl px-2 py-2 text-xs text-center font-bold text-stone-900 outline-none focus:border-[#143628]"
                              />
                              <button
                                type="button"
                                disabled={
                                  posMode === "KONSUMSI_SENDIRI" &&
                                  (menu.stock <= 0 || inCartQty >= menu.stock)
                                }
                                onClick={() => addToCart(menu, parsedCustomQty)}
                                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition shadow-xs ${
                                  posMode === "KONSUMSI_SENDIRI" &&
                                  (menu.stock <= 0 || inCartQty >= menu.stock)
                                    ? "bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed"
                                    : posMode === "KONSUMSI_SENDIRI"
                                    ? "bg-amber-600 hover:bg-amber-700 text-white cursor-pointer active:scale-[0.99]"
                                    : "bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer active:scale-[0.99]"
                                }`}
                              >
                                {posMode === "KONSUMSI_SENDIRI"
                                  ? menu.stock <= 0
                                    ? "Stok Habis"
                                    : inCartQty >= menu.stock
                                    ? `Maks Stok (${menu.stock})`
                                    : inCartQty > 0
                                    ? `+ Konsumsi (${inCartQty} dipilih)`
                                    : "+ Konsumsi Sendiri"
                                  : inCartQty > 0
                                  ? `+ Tambah (${inCartQty} di kasir)`
                                  : "+ Tambah ke Kasir"}
                              </button>
                            </div>
                            {menu.stock > 0 && (
                              <button
                                type="button"
                                onClick={() => buyAllMenuStock(menu)}
                                className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#143628] border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                              >
                                Semua Stok ({menu.stock} {unitLabel})
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Kolom Kanan: Panel Kasir / Catat Pesanan (~30%, sticky di lg) */}
              <aside
                id="kasir-restoran"
                className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-20 scroll-mt-20"
              >
                <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
                  <div className="flex justify-between items-center border-b border-stone-100 pb-3">
                    <span className="font-bold text-stone-900 text-sm">
                      {posMode === "KONSUMSI_SENDIRI"
                        ? "Konsumsi Sendiri (Saldo)"
                        : "Kasir & Pesanan Meja"}
                    </span>
                    <span className="bg-[#EBF1EC] text-[#143628] text-xs font-bold px-2.5 py-0.5 rounded-full">
                      {totalCartPortions} porsi
                    </span>
                  </div>

                  {/* Mode Transaksi Kasir: Penjualan Pelanggan vs Konsumsi Sendiri */}
                  <div className="grid grid-cols-2 gap-1.5 bg-stone-100 p-1 rounded-xl border border-stone-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setPosMode("PENJUALAN")}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        posMode === "PENJUALAN"
                          ? "bg-white text-[#143628] shadow-2xs"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      Penjualan Pelanggan
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosMode("KONSUMSI_SENDIRI")}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        posMode === "KONSUMSI_SENDIRI"
                          ? "bg-amber-600 text-white shadow-2xs"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      Konsumsi Sendiri
                    </button>
                  </div>

                  {posMode === "KONSUMSI_SENDIRI" && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs flex justify-between items-center">
                      <span className="text-[#143628] font-semibold">Saldo Pendapatan:</span>
                      <span className="font-extrabold text-[#143628]">
                        Rp {availableBalance.toLocaleString("id-ID")}
                      </span>
                    </div>
                  )}

                  {cart.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <p className="text-xs font-semibold text-stone-700">
                        Belum ada menu dipilih
                      </p>
                      <p className="text-[11px] text-stone-400 max-w-52 mx-auto">
                        Pilih menu restoran di sebelah kiri untuk mencatat pesanan pelanggan dan langsung masuk ke laporan pendapatan.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleCheckoutPos} className="space-y-4">
                      <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
                        {cart.map((item) => (
                          <div
                            key={item.menu.id}
                            className="flex justify-between items-center py-2 border-b border-stone-100 last:border-0 gap-2"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-stone-800 truncate">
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
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                                aria-label={`Kurangi porsi ${item.menu.name}`}
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="1"
                                aria-label={`Jumlah porsi ${item.menu.name}`}
                                value={item.quantity}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (!isNaN(val) && val > 0) {
                                    updateQuantity(item.menu.id, val);
                                  }
                                }}
                                className="w-12 text-center text-xs border border-stone-200 rounded-lg py-1 focus:outline-none focus:border-[#143628]"
                              />
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.menu.id, item.quantity + 1)}
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                                aria-label={`Tambah porsi ${item.menu.name}`}
                              >
                                +
                              </button>
                              {item.menu.stock > 0 && item.quantity < item.menu.stock && (
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.menu.id, item.menu.stock)}
                                  className="px-1.5 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#143628] border border-emerald-200 text-[10px] font-bold cursor-pointer"
                                  title={`Pilih semua stok (${item.menu.stock})`}
                                >
                                  Semua
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.menu.id)}
                                className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 cursor-pointer"
                                aria-label={`Hapus ${item.menu.name} dari pesanan`}
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {posMode === "PENJUALAN" ? (
                        <div>
                          <span className="block text-xs font-semibold text-stone-700 mb-1.5">
                            Metode Pembayaran
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(["TUNAI", "QRIS", "TRANSFER", "E_WALLET"] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPaymentMethod(m)}
                                className={`py-1.5 rounded-lg text-xs font-semibold transition text-center cursor-pointer ${
                                  paymentMethod === m
                                    ? "bg-[#143628] text-white"
                                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                                }`}
                              >
                                {m === "TUNAI"
                                  ? "Tunai"
                                  : m === "QRIS"
                                  ? "QRIS"
                                  : m === "TRANSFER"
                                  ? "Transfer"
                                  : "E-Wallet"}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`rounded-xl p-2.5 text-xs border space-y-1 ${
                            isInsufficientBalance || hasStockShortageForSelfConsume
                              ? "bg-rose-50 border-rose-200 text-rose-800"
                              : "bg-amber-50 border-amber-200 text-amber-900"
                          }`}
                        >
                          <div className="flex justify-between font-semibold">
                            <span>Sumber Dana:</span>
                            <span>Saldo Pendapatan Menu</span>
                          </div>
                          {hasStockShortageForSelfConsume ? (
                            <p className="text-[11px] font-semibold">
                              Sebagian jumlah porsi melebihi stok menu tersedia.
                            </p>
                          ) : isInsufficientBalance ? (
                            <p className="text-[11px] font-semibold">
                              Saldo tidak cukup (tersedia Rp{" "}
                              {availableBalance.toLocaleString("id-ID")}).
                            </p>
                          ) : (
                            <p className="text-[11px]">
                              Sisa saldo setelah konsumsi:{" "}
                              <strong>
                                Rp {(availableBalance - totalCartAmount).toLocaleString("id-ID")}
                              </strong>
                            </p>
                          )}
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={`${baseId}-pos-note`}
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          {posMode === "KONSUMSI_SENDIRI"
                            ? "Catatan Konsumsi (Opsional)"
                            : "Catatan / No. Meja"}
                        </label>
                        <input
                          id={`${baseId}-pos-note`}
                          type="text"
                          placeholder={
                            posMode === "KONSUMSI_SENDIRI"
                              ? "cth: Makan siang pemilik / staf dapur"
                              : "cth: Meja 4 - Mas Budi / Takeaway"
                          }
                          value={customerNote}
                          onChange={(e) => setCustomerNote(e.target.value)}
                          className="w-full border border-stone-200 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`${baseId}-pos-date`}
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          {posMode === "KONSUMSI_SENDIRI"
                            ? "Tanggal Konsumsi"
                            : "Tanggal Transaksi"}
                        </label>
                        <input
                          id={`${baseId}-pos-date`}
                          type="date"
                          required
                          value={saleDate}
                          onChange={(e) => setSaleDate(e.target.value)}
                          className="w-full border border-stone-200 rounded-xl p-2 text-xs outline-none focus:border-[#143628] bg-white"
                        />
                      </div>

                      <div className="space-y-1 text-sm border-t border-stone-100 pt-3">
                        <div className="flex justify-between text-stone-600 text-xs">
                          <span>Jumlah Item / Porsi</span>
                          <span>
                            {cart.length} menu ({totalCartPortions} porsi)
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-base">
                          <span className="text-stone-900">
                            {posMode === "KONSUMSI_SENDIRI"
                              ? "Potong Saldo Pendapatan"
                              : "Total Tagihan"}
                          </span>
                          <span
                            className={
                              posMode === "KONSUMSI_SENDIRI"
                                ? "text-amber-700"
                                : "text-[#143628]"
                            }
                          >
                            {posMode === "KONSUMSI_SENDIRI" ? "-" : ""}Rp{" "}
                            {totalCartAmount.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateCartAndPersist([])}
                          className="px-3 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-semibold text-xs transition cursor-pointer"
                        >
                          Kosongkan
                        </button>
                        <button
                          type="submit"
                          disabled={
                            submitting ||
                            isInsufficientBalance ||
                            hasStockShortageForSelfConsume
                          }
                          className={`flex-1 py-3 text-white rounded-xl font-bold text-sm transition shadow-xs disabled:opacity-50 cursor-pointer ${
                            posMode === "KONSUMSI_SENDIRI"
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-[#143628] hover:bg-[#0e271d]"
                          }`}
                        >
                          {submitting
                            ? "Menyimpan..."
                            : posMode === "KONSUMSI_SENDIRI"
                            ? "Konsumsi Sendiri (Potong Saldo)"
                            : "Catat Penjualan"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>

      {/* Sticky Mobile Bar */}
      {activeTab === "MENU_KASIR" && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-4 left-4 right-4 z-30">
          <a
            href="#kasir-restoran"
            className="flex items-center justify-between gap-3 bg-[#143628] hover:bg-[#0e271d] text-white px-4 py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div>
              <span className="text-[11px] text-[#E2B563] font-medium block">
                {cart.length} menu ({totalCartPortions} porsi)
              </span>
              <span className="text-sm font-bold">
                Rp {totalCartAmount.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-3 py-1.5 rounded-xl shrink-0">
              Catat Pesanan →
            </span>
          </a>
        </div>
      )}

      <RestaurantMenuModal
        isOpen={isMenuModalOpen}
        onClose={() => {
          setIsMenuModalOpen(false);
          setEditingMenu(null);
          setPreselectedIngredient(null);
        }}
        editingMenu={editingMenu}
        defaultPricingMode={modalPricingMode}
        preselectedIngredient={preselectedIngredient}
        ingredients={financialData.ingredients}
        onNotify={(msg) => setMessage(msg)}
      />
    </main>
  );
}
