"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { placeOrderAction, addRestaurantAddressAction } from "./actions";
import RestoranKeuanganView from "./RestoranKeuanganView";
import ModalDialog from "@/components/ModalDialog";
import type { RestoranFinancialPayload } from "@/lib/restoran-data";

interface Address {
  id: string;
  label: string;
  recipientName: string;
  phoneNumber: string;
  street: string;
  city: string;
  province: string;
  postalCode?: string | null;
  isPrimary: boolean;
}

interface Product {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  unit: string;
  priceHub: number | null;
  imageUrl?: string | null;
  imageExpiresAt?: Date | string | null;
  user?: { id: string; name: string | null } | null;
  verifiedBy?: { id: string; name: string | null } | null;
  averageRating?: number | null;
  reviewCount?: number;
}

export interface BenchmarkItem {
  id: string;
  commodityName: string;
  category: string;
  unit: string;
  priceFarmer: number;
  priceConsumer: number;
  source: string;
  region?: string | null;
  notes?: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface RestoranClientProps {
  products: Product[];
  userAddresses: Address[];
  benchmarkPrices?: BenchmarkItem[];
  financialData: RestoranFinancialPayload;
}

export default function RestoranClient({
  products,
  userAddresses,
  benchmarkPrices = [],
  financialData,
}: RestoranClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"KATALOG" | "KEUANGAN">("KATALOG");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedHub, setSelectedHub] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"DEFAULT" | "PRICE_ASC" | "PRICE_DESC" | "RATING_DESC" | "STOCK_DESC">("DEFAULT");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Alamat & Pembayaran
  const [addresses, setAddresses] = useState<Address[]>(userAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    userAddresses[0]?.id || ""
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "SALDO_PENDAPATAN"
  >("QRIS");
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  // Auto-dismiss feedback message
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => {
        setMessage(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  // 1. Muat Cart dari LocalStorage saat pertama render (Persisten)
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("agri_cart_restoran");
      if (savedCart) {
        const parsed: CartItem[] = JSON.parse(savedCart);
        // Validasi produk masih ada di katalog terbaru
        const validCart = parsed.filter((ci) =>
          products.some((p) => p.id === ci.product.id)
        );
        queueMicrotask(() => {
          setCart(validCart);
        });
      }
    } catch (e) {
      console.error("Gagal membaca cart dari localStorage", e);
    }
  }, [products]);

  // Simpan ke LocalStorage tiap ada perubahan cart
  const updateCartAndPersist = (newCart: CartItem[]) => {
    setCart(newCart);
    try {
      localStorage.setItem("agri_cart_restoran", JSON.stringify(newCart));
    } catch (e) {
      console.error("Gagal menyimpan cart", e);
    }
  };

  const hubOptions = Array.from(
    new Set(
      products
        .map((p) => p.verifiedBy?.name)
        .filter((name): name is string => Boolean(name))
    )
  ).sort((a, b) => a.localeCompare(b, "id"));

  const filteredProducts = products
    .filter((p) => {
      if (selectedHub !== "ALL" && (p.verifiedBy?.name || "") !== selectedHub) {
        return false;
      }

      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;

      const matchName = p.name.toLowerCase().includes(q);
      const matchStore = p.verifiedBy?.name ? p.verifiedBy.name.toLowerCase().includes(q) : false;
      const matchDesc = p.description ? p.description.toLowerCase().includes(q) : false;
      const matchFarmer = p.user?.name ? p.user.name.toLowerCase().includes(q) : false;

      return matchName || matchStore || matchDesc || matchFarmer;
    })
    .sort((a, b) => {
      if (sortBy === "PRICE_ASC") return (a.priceHub || 0) - (b.priceHub || 0);
      if (sortBy === "PRICE_DESC") return (b.priceHub || 0) - (a.priceHub || 0);
      if (sortBy === "RATING_DESC") return (b.averageRating || 0) - (a.averageRating || 0);
      if (sortBy === "STOCK_DESC") return b.stock - a.stock;
      return 0;
    });

  const isImageValid = (imageUrl?: string | null) => {
    return Boolean(imageUrl);
  };

  const addToCart = (product: Product) => {
    setMessage(null);
    const existing = cart.find((item) => item.product.id === product.id);
    let nextCart: CartItem[];

    if (existing) {
      if (existing.quantity + 1 > product.stock) {
        setMessage({
          type: "error",
          text: `Jumlah melebihi stok yang tersedia (${product.stock} ${product.unit})`,
        });
        return;
      }
      nextCart = cart.map((item) =>
        item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      );
    } else {
      nextCart = [...cart, { product, quantity: 1 }];
    }
    updateCartAndPersist(nextCart);
  };

  const updateQuantity = (productId: string, newQty: number, maxStock: number) => {
    if (newQty <= 0) {
      removeFromCart(productId);
      return;
    }
    if (newQty > maxStock) {
      setMessage({
        type: "error",
        text: `Maksimal pemesanan sesuai stok yang tersedia: ${maxStock}`,
      });
      return;
    }
    const nextCart = cart.map((item) =>
      item.product.id === productId ? { ...item, quantity: newQty } : item
    );
    updateCartAndPersist(nextCart);
  };

  const removeFromCart = (productId: string) => {
    const nextCart = cart.filter((item) => item.product.id !== productId);
    updateCartAndPersist(nextCart);
  };

  // Pengelompokan cart berdasarkan Hub (Multi-Vendor breakdown)
  const cartByHub = Object.groupBy(
    cart,
    (item) => item.product.verifiedBy?.name || "Toko Hub Pusat"
  );

  const hubCount = Object.keys(cartByHub).length;
  const deliveryFeeTotal = hubCount * 15000;

  const subtotalAmount = cart.reduce((sum, item) => {
    const price = item.product.priceHub || 0;
    return sum + price * item.quantity;
  }, 0);

  const grandTotal = subtotalAmount + deliveryFeeTotal;
  const availableRevenueBalance = financialData.balanceSummary?.availableBalance ?? 0;
  const isInsufficientBalance =
    paymentMethod === "SALDO_PENDAPATAN" && availableRevenueBalance < grandTotal;

  const handleCheckout = async () => {
    if (cart.length === 0) return;

    setLoading(true);
    setMessage(null);

    const res = await placeOrderAction({
      items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      addressId: selectedAddressId,
      paymentMethod: paymentMethod,
    });

    setLoading(false);
    if (res.success) {
      setMessage({ type: "success", text: res.message || "Pesanan berhasil dibuat!" });
      updateCartAndPersist([]); // Bersihkan keranjang
      router.refresh();
    } else {
      setMessage({ type: "error", text: res.message || "Gagal membuat pesanan." });
    }
  };

  const handleCreateAddress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingAddress(true);
    const formData = new FormData(e.currentTarget);
    const res = await addRestaurantAddressAction(formData);
    setSavingAddress(false);

    if (res.success && res.address) {
      setAddresses((prev) => [...prev, res.address!]);
      setSelectedAddressId(res.address.id);
      setShowAddressModal(false);
      setMessage({ type: "success", text: "Alamat pengiriman berhasil ditambahkan." });
    } else {
      setMessage({ type: "error", text: res.message || "Gagal menyimpan alamat." });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Toast / Feedback Notifikasi */}
      {message && (
        <div
          className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] ${
            message.type === "success"
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{message.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {message.type === "success" && (
              <Link
                href="/restoran/pesanan"
                className="px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-xs font-semibold transition"
              >
                Bayar Sekarang
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMessage(null)}
              className="opacity-80 hover:opacity-100 text-sm font-bold"
              title="Tutup pesan"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header Halaman */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {activeTab === "KATALOG"
                ? "Katalog Bahan Baku"
                : "Laporan Keuangan & Hitungan Menu Restoran"}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              {activeTab === "KATALOG"
                ? "Produk pangan segar terverifikasi dari Toko Hub mitra."
                : "Hitung pengeluaran per menu hingga menjadi pendapatan dan pantau laba bersih restoran."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab("KATALOG")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "KATALOG"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Katalog Bahan
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("KEUANGAN")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "KEUANGAN"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Laporan Keuangan ({financialData.menus.length} Menu)
              </button>
            </div>

            <Link
              href="/restoran/pesanan"
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition"
            >
              {/* Ikon resi pesanan */}
              <svg
                className="w-4 h-4 text-gray-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
              Riwayat Pesanan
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
        {/* Konten Utama: 2 Kolom (Katalog Kiri ~70%, Keranjang Kanan ~30%) */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Kolom Kiri: Pencarian, Filter & Grid Produk (~70%) */}
          <div className="w-full lg:w-[70%] min-w-0">
            {/* Search Bar & Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <div className="relative flex-1">
                <svg
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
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
                  placeholder="Cari nama bahan, toko hub, atau petani..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-8 py-2.5 rounded-xl border border-gray-200 bg-white text-sm w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <select
                  aria-label="Filter Toko Hub"
                  value={selectedHub}
                  onChange={(e) => setSelectedHub(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
                >
                  <option value="ALL">Semua Toko Hub</option>
                  {hubOptions.map((hubName) => (
                    <option key={hubName} value={hubName}>
                      {hubName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Urutkan Produk"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as "DEFAULT" | "PRICE_ASC" | "PRICE_DESC" | "RATING_DESC" | "STOCK_DESC"
                    )
                  }
                  className="px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs cursor-pointer"
                >
                  <option value="DEFAULT">Urutkan: Terbaru</option>
                  <option value="PRICE_ASC">Harga Terendah</option>
                  <option value="PRICE_DESC">Harga Tertinggi</option>
                  <option value="RATING_DESC">Rating Tertinggi</option>
                  <option value="STOCK_DESC">Stok Terbanyak</option>
                </select>
              </div>
            </div>

            {/* Grid Produk */}
            {filteredProducts.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-gray-200 p-8">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <p className="font-semibold text-gray-800">Bahan tidak ditemukan</p>
                <p className="text-gray-400 text-xs mt-1">Coba gunakan kata kunci lain atau ubah filter toko</p>
                {(searchQuery || selectedHub !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedHub("ALL");
                    }}
                    className="mt-4 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    Reset Filter &amp; Pencarian
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredProducts.map((p) => {
                  const imgValid = isImageValid(p.imageUrl);
                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl overflow-hidden border border-gray-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
                    >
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
                            <span className="text-[11px] font-medium text-gray-500">Belum ada foto</span>
                          </div>
                        )}

                        {/* Badge foto segar (overlay kiri atas) */}
                        {imgValid && (
                          <span className="absolute top-2.5 left-2.5 bg-black/60 backdrop-blur-xs text-white text-[10px] px-2 py-0.5 rounded-full font-medium z-10">
                            Foto Segar
                          </span>
                        )}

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

                          {/* Baris Rating & Ulasan */}
                          <div className="flex items-center gap-1 mt-1">
                            <span className="text-amber-500 text-xs">★</span>
                            <span className="text-xs font-semibold text-gray-800">
                              {p.averageRating ? p.averageRating.toFixed(1) : "Baru"}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              ({p.reviewCount || 0} ulasan)
                            </span>
                          </div>

                          {/* Baris Harga Tebal & Hijau Tua */}
                          <div className="mt-2.5 flex items-baseline gap-1">
                            <span className="text-lg font-extrabold text-[#143628]">
                              Rp {(p.priceHub || 0).toLocaleString("id-ID")}
                            </span>
                            <span className="text-xs font-medium text-gray-500">/ {p.unit}</span>
                          </div>

                          {/* Badge Standar Acuan Pemerintah BPS / Bapanas */}
                          {(() => {
                            const bench = benchmarkPrices.find(
                              (b) =>
                                b.commodityName.toLowerCase() === p.name.toLowerCase() ||
                                p.name.toLowerCase().includes(b.commodityName.toLowerCase())
                            );
                            if (!bench) return null;
                            const isFair = (p.priceHub || 0) <= bench.priceConsumer;
                            return (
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
                            );
                          })()}

                          {/* Meta: Nama Petani & Sisa Stok */}
                          <div className="mt-1.5 flex justify-between items-center text-xs text-gray-500 border-t border-gray-100 pt-2">
                            <span className="truncate max-w-32.5" title={p.user?.name || "Petani"}>
                              Petani: <strong className="text-gray-700">{p.user?.name || "Petani"}</strong>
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

                        {/* Tombol Penuh: + Tambah ke Keranjang (Hijau Daun Tua) */}
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="w-full py-2.5 rounded-xl text-xs font-bold transition bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer shadow-xs active:scale-[0.99] mt-3"
                        >
                          + Tambah ke Keranjang
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Panel Keranjang (~30%, sticky di lg) */}
          <div id="keranjang-restoran" className="w-full lg:w-[30%] shrink-0 sticky top-20 scroll-mt-20">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
              {/* Header Keranjang */}
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-base">🛒</span>
                  <span className="font-bold text-gray-900 text-sm">Keranjang Pesanan</span>
                </div>
                <span className="bg-lime-100 text-[#143628] text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {cart.length} item
                </span>
              </div>

              {/* Keranjang Kosong */}
              {cart.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400 text-lg">
                    
                  </div>
                  <p className="text-xs font-semibold text-gray-700">Belum ada item di keranjang</p>
                  <p className="text-[11px] text-gray-400 max-w-50 mx-auto">
                    Pilih bahan pangan segar di katalog sebelah kiri untuk mulai memesan.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Info Split Multi-Hub */}
                  {hubCount > 1 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-700">
                      <strong>Split Order Otomatis:</strong> Bahan berasal dari{" "}
                      <strong>{hubCount} Toko Hub</strong> berbeda. Pesanan akan dipisah otomatis.
                    </div>
                  )}

                  {/* Item Keranjang per Hub */}
                  {Object.entries(cartByHub).map(([hubName, items]) => (
                    <div key={hubName}>
                      <p className="text-xs text-gray-500 font-medium mb-2">
                        Toko: {hubName}
                      </p>
                      {(items ?? []).map((item) => (
                        <div
                          key={item.product.id}
                          className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0"
                        >
                          <div className="flex-1 min-w-0 pr-2">
                            <p className="text-sm font-medium text-gray-800 truncate">
                              {item.product.name}
                            </p>
                            <p className="text-xs text-[#143628] font-semibold">
                              Rp {((item.product.priceHub || 0) * item.quantity).toLocaleString("id-ID")}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(
                                  item.product.id,
                                  item.quantity - 1,
                                  item.product.stock
                                )
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
                              aria-label="Kurangi jumlah"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              max={item.product.stock}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQuantity(
                                  item.product.id,
                                  Number(e.target.value),
                                  item.product.stock
                                )
                              }
                              className="w-11 text-center text-xs border border-gray-200 rounded-lg py-1 focus:outline-none focus:border-[#143628]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(
                                  item.product.id,
                                  item.quantity + 1,
                                  item.product.stock
                                )
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
                              aria-label="Tambah jumlah"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.product.id)}
                              className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 cursor-pointer"
                              title="Hapus item"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}

                  {/* Info Ongkir */}
                  <p className="text-xs text-gray-400">Ongkir: Rp 15.000 / Hub</p>

                  {/* Pilih Alamat Pengiriman */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-semibold text-gray-700">
                        Alamat Pengiriman
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAddressModal(true)}
                        className="text-xs text-[#143628] font-semibold hover:underline"
                      >
                        + Tambah Alamat
                      </button>
                    </div>
                    {addresses.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAddressModal(true)}
                        className="w-full text-xs text-center p-2.5 border border-dashed border-gray-300 rounded-xl text-[#143628] bg-white font-medium hover:bg-lime-50 transition"
                      >
                        + Tambah Alamat
                      </button>
                    ) : (
                      <select
                        value={selectedAddressId}
                        onChange={(e) => setSelectedAddressId(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl p-2 text-xs bg-white focus:outline-none focus:border-[#143628]"
                      >
                        {addresses.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label} - {a.street}, {a.city}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Metode Pembayaran */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-gray-700">
                        Metode Pembayaran
                      </label>
                      <span className="text-[11px] font-semibold text-[#143628]">
                        Saldo Menu: Rp {availableRevenueBalance.toLocaleString("id-ID")}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["QRIS", "TRANSFER_BANK", "E_WALLET", "SALDO_PENDAPATAN"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`py-2 px-1.5 rounded-xl text-xs font-semibold transition text-center cursor-pointer ${
                            paymentMethod === m
                              ? "bg-[#143628] text-white"
                              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                          }`}
                        >
                          {m === "QRIS"
                            ? "QRIS"
                            : m === "TRANSFER_BANK"
                            ? "Transfer"
                            : m === "E_WALLET"
                            ? "E-Wallet"
                            : "Saldo Pendapatan"}
                        </button>
                      ))}
                    </div>
                    {paymentMethod === "SALDO_PENDAPATAN" && (
                      <div
                        className={`mt-2 rounded-xl p-2 text-[11px] border ${
                          isInsufficientBalance
                            ? "bg-rose-50 border-rose-200 text-rose-700"
                            : "bg-emerald-50 border-emerald-200 text-[#143628]"
                        }`}
                      >
                        {isInsufficientBalance ? (
                          <span>
                            Saldo pendapatan menu (Rp{" "}
                            {availableRevenueBalance.toLocaleString("id-ID")}) belum cukup untuk
                            total Rp {grandTotal.toLocaleString("id-ID")}.
                          </span>
                        ) : (
                          <span>
                            Langsung lunas dari Saldo Pendapatan Menu. Sisa saldo nanti:{" "}
                            <strong>
                              Rp {(availableRevenueBalance - grandTotal).toLocaleString("id-ID")}
                            </strong>
                            .
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Ringkasan Biaya */}
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Subtotal</span>
                      <span>Rp {subtotalAmount.toLocaleString("id-ID")}</span>
                    </div>
                    <div className="flex justify-between text-gray-400 text-xs">
                      <span>Ongkir ({hubCount} Hub)</span>
                      <span>Rp {deliveryFeeTotal.toLocaleString("id-ID")}</span>
                    </div>
                    <hr className="border-gray-100 my-1" />
                    <div className="flex justify-between font-bold text-base">
                      <span className="text-gray-900">Total</span>
                      <span className="text-[#143628]">
                        Rp {grandTotal.toLocaleString("id-ID")}
                      </span>
                    </div>
                  </div>

                  {/* Tombol Checkout */}
                  <button
                    onClick={handleCheckout}
                    disabled={loading || isInsufficientBalance}
                    className="w-full py-3 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl font-bold text-sm transition shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {loading
                      ? "Membuat Pesanan..."
                      : paymentMethod === "SALDO_PENDAPATAN"
                      ? "Pesan & Bayar Pakai Saldo"
                      : "Pesan dan Lanjut Pembayaran"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        </>
        )}
      </div>

      {/* Sticky Mobile Cart Summary Bar (hindari overlap tombol Agri-AI di kanan bawah) */}
      {activeTab === "KATALOG" && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-5 left-4 right-24 z-30">
          <a
            href="#keranjang-restoran"
            className="flex items-center justify-between gap-3 bg-[#143628] hover:bg-[#0e271d] text-white px-4 py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div>
              <span className="text-[11px] text-lime-200 font-medium block">
                {cart.length} item ({hubCount} Hub)
              </span>
              <span className="text-sm font-bold">
                Rp {grandTotal.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-3 py-1.5 rounded-xl shrink-0">
              Checkout →
            </span>
          </a>
        </div>
      )}

      {/* Modal Tambah Alamat Baru (Native <dialog>) */}
      <ModalDialog
        isOpen={showAddressModal}
        onClose={() => setShowAddressModal(false)}
        ariaLabel="Tambah Alamat Dapur atau Cabang"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
            {/* Header Modal */}
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <h1 className="font-bold text-gray-900 text-sm">Tambah Alamat Dapur / Cabang</h1>
              <button
                type="button"
                aria-label="Tutup modal alamat"
                onClick={() => setShowAddressModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleCreateAddress} className="space-y-3">
              {/* Label Alamat */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Label Alamat</label>
                <input
                  type="text"
                  name="label"
                  required
                  placeholder="cth: Dapur Cabang Kemang"
                  className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              {/* Nama Penerima & No. WhatsApp */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Nama Penerima</label>
                  <input
                    type="text"
                    name="recipientName"
                    required
                    placeholder="Chef / Manager"
                    className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">No. WhatsApp</label>
                  <input
                    type="tel"
                    name="phoneNumber"
                    required
                    placeholder="08123456789"
                    className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              {/* Alamat Jalan */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Alamat Jalan dan No</label>
                <input
                  type="text"
                  name="street"
                  required
                  placeholder="Jl. Raya Kemang No. 18"
                  className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              {/* Kota & Provinsi */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Kota / Kab</label>
                  <input
                    type="text"
                    name="city"
                    required
                    placeholder="Jakarta Selatan"
                    className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Provinsi</label>
                  <input
                    type="text"
                    name="province"
                    required
                    defaultValue="DKI Jakarta"
                    className="w-full border border-gray-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              {/* Tombol Aksi */}
              <div className="flex gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddressModal(false)}
                  className="flex-1 py-2 text-xs font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAddress}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-xl disabled:opacity-50 transition"
                >
                  {savingAddress ? "Menyimpan..." : "Simpan Alamat"}
                </button>
              </div>
            </form>
        </div>
      </ModalDialog>
    </div>
  );
}
