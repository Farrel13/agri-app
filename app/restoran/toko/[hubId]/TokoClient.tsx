"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { placeOrderAction, CartItemInput } from "../../actions";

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

interface TokoClientProps {
  hubUser: { id: string; name: string; username: string };
  products: Product[];
  benchmarkPrices?: BenchmarkItem[];
}

export default function TokoClient({ hubUser, products, benchmarkPrices = [] }: TokoClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isImageValid = (imageUrl?: string | null, imageExpiresAt?: Date | string | null) => {
    return Boolean(imageUrl && imageExpiresAt);
  };

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.user?.name && p.user.name.toLowerCase().includes(q))
    );
  });

  // Sinkronkan keranjang dari localStorage (ambil item milik toko ini & pertahankan item toko lain saat update)
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("agri_cart_restoran");
      if (savedCart) {
        const parsed: CartItem[] = JSON.parse(savedCart);
        const storeItems = parsed.filter((ci) =>
          products.some((p) => p.id === ci.product.id)
        );
        queueMicrotask(() => {
          setCart(storeItems);
        });
      }
    } catch (e) {
      console.error("Gagal membaca cart dari localStorage", e);
    }
  }, [products]);

  const persistStoreCart = (nextStoreCart: CartItem[]) => {
    setCart(nextStoreCart);
    try {
      const savedCart = localStorage.getItem("agri_cart_restoran");
      const parsed: CartItem[] = savedCart ? JSON.parse(savedCart) : [];
      const otherStoreItems = parsed.filter(
        (ci) => !products.some((p) => p.id === ci.product.id)
      );
      localStorage.setItem(
        "agri_cart_restoran",
        JSON.stringify([...otherStoreItems, ...nextStoreCart])
      );
    } catch (e) {
      console.error("Gagal menyimpan cart", e);
    }
  };

  const addToCart = (product: Product) => {
    setMessage(null);
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing) {
      if (existing.quantity + 1 > product.stock) {
        setMessage({
          type: "error",
          text: `Jumlah melebihi stok yang tersedia (${product.stock} ${product.unit})`,
        });
        return;
      }
      persistStoreCart(
        cart.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      );
      return;
    }
    persistStoreCart([...cart, { product, quantity: 1 }]);
  };

  const updateQuantity = (productId: string, newQty: number, maxStock: number) => {
    if (newQty <= 0) {
      removeFromCart(productId);
      return;
    }
    if (newQty > maxStock) {
      setMessage({
        type: "error",
        text: `Maksimal pemesanan sesuai stok: ${maxStock}`,
      });
      return;
    }
    persistStoreCart(
      cart.map((item) =>
        item.product.id === productId ? { ...item, quantity: newQty } : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    persistStoreCart(cart.filter((item) => item.product.id !== productId));
  };

  const totalAmount = cart.reduce((sum, item) => {
    const price = item.product.priceHub || 0;
    return sum + price * item.quantity;
  }, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;

    setLoading(true);
    setMessage(null);

    const orderPayload: CartItemInput[] = cart.map((item) => ({
      productId: item.product.id,
      quantity: item.quantity,
    }));

    const res = await placeOrderAction({ items: orderPayload });

    setLoading(false);
    if (res.success) {
      setMessage({ type: "success", text: res.message || "Pesanan berhasil dibuat!" });
      persistStoreCart([]);
    } else {
      setMessage({ type: "error", text: res.message || "Gagal membuat pesanan." });
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2]">
      {/* Toast / Feedback Notifikasi */}
      {message && (
        <div
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] ${
            message.type === "success"
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="opacity-80 hover:opacity-100 text-sm font-bold"
            title="Tutup pesan"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header Hero Toko Hub */}
      <div className="bg-white border-b border-[#E5E2DA]">
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-wrap justify-between items-center gap-4">
          {/* Info Toko */}
          <div>
            <span className="text-[11px] text-[#9A6A1B] font-semibold uppercase tracking-[0.14em]">
              Toko Hub Terverifikasi
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 mt-1">
              {hubUser.name}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              {products.length} produk segar tersedia · Dikurasi langsung oleh Mitra Hub
            </p>
          </div>

          {/* Tombol Kembali */}
          <Link
            href="/restoran"
            className="bg-white border border-[#E5E2DA] rounded-xl px-4 py-2 text-sm font-medium text-stone-700 hover:bg-[#F1EFE9] transition shrink-0"
          >
            ← Kembali ke Katalog
          </Link>
        </div>
      </div>

      {/* Konten Utama */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Kolom Kiri: Pencarian + Grid Produk */}
          <div className="w-full flex-1 min-w-0">
            {/* Search Bar */}
            <div className="relative">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none"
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari bahan di Toko ${hubUser.name}...`}
                className="pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-3 flex items-center text-stone-400 hover:text-stone-600 text-sm"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Grid Produk */}
            {filteredProducts.length === 0 ? (
              <div className="mt-4 py-16 text-center">
                <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-5 h-5 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <p className="font-semibold text-stone-700">Bahan tidak ditemukan</p>
                <p className="text-stone-400 text-sm mt-1">
                  {searchQuery
                    ? `Tidak ada bahan yang cocok dengan "${searchQuery}".`
                    : "Toko ini belum memiliki bahan baku yang siap dijual saat ini."}
                </p>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="mt-4 px-4 py-2 bg-white border border-stone-200 rounded-xl text-sm font-medium text-stone-700 hover:bg-stone-50 transition"
                  >
                    Reset Pencarian
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredProducts.map((item) => {
                  const inCart = cart.find((c) => c.product.id === item.id);
                  const validImage = isImageValid(item.imageUrl, item.imageExpiresAt);

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl overflow-hidden border border-stone-100 shadow-sm hover:shadow-md transition-shadow flex flex-col"
                    >
                      {/* Zona Gambar */}
                      <div className="h-48 relative bg-stone-100">
                        {validImage && item.imageUrl ? (
                          <Image
                            src={item.imageUrl}
                            alt={item.name}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-stone-50">
                            <svg className="w-8 h-8 text-stone-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            <span className="text-stone-400 text-xs">Belum ada foto</span>
                          </div>
                        )}

                        {/* Badge foto segar */}
                        {validImage && (
                          <span className="absolute top-2 left-2 bg-black/50 text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                            Foto Segar
                          </span>
                        )}

                        {/* Badge stok kanan atas */}
                        <span className="absolute top-2 right-2 bg-stone-900/60 text-white text-[10px] px-2 py-0.5 rounded-full">
                          Stok: {item.stock} {item.unit}
                        </span>
                      </div>

                      {/* Body Kartu */}
                      <div className="p-4 flex flex-col flex-1">
                        <h3 className="font-semibold text-stone-900 text-sm leading-snug">
                          {item.name}
                        </h3>

                        {/* Info Petani */}
                        <p className="text-xs text-stone-400 mt-1">
                          {item.user?.name || "Mitra Petani"}
                        </p>

                        {/* Deskripsi */}
                        {item.description && (
                          <p className="text-xs text-stone-500 line-clamp-2 mt-1">
                            {item.description}
                          </p>
                        )}

                        {/* Harga */}
                        <div className="mt-2 flex items-baseline gap-1">
                          <span className="text-lg font-bold text-[#143628]">
                            Rp {(item.priceHub || 0).toLocaleString("id-ID")}
                          </span>
                          <span className="text-xs text-stone-400">/ {item.unit}</span>
                        </div>

                        {/* Badge Standar Acuan Pemerintah BPS / Bapanas */}
                        {(() => {
                          const bench = benchmarkPrices.find(
                            (b) =>
                              b.commodityName.toLowerCase() === item.name.toLowerCase() ||
                              item.name.toLowerCase().includes(b.commodityName.toLowerCase())
                          );
                          if (!bench) return null;
                          const isFair = (item.priceHub || 0) <= bench.priceConsumer;
                          return (
                            <div
                              className={`mt-1.5 px-2 py-0.5 rounded-md text-[10px] flex items-center justify-between border ${
                                isFair
                                  ? "bg-[#EBF1EC] text-[#143628] border-[#C5D7CA]"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                              }`}
                            >
                              <span className="font-semibold">Acuan {bench.source}:</span>
                              <span>
                                HET Rp {bench.priceConsumer.toLocaleString("id-ID")}/{item.unit} (
                                {isFair ? "Harga Wajar ✓" : "Di Atas Acuan"})
                              </span>
                            </div>
                          );
                        })()}

                        {/* Spacer */}
                        <div className="flex-1" />

                        {/* Tombol Tambah ke Keranjang */}
                        {item.stock <= 0 ? (
                          <button
                            disabled
                            className="w-full mt-3 py-2.5 rounded-xl text-sm font-semibold bg-stone-100 text-stone-400 cursor-not-allowed"
                          >
                            Stok Habis
                          </button>
                        ) : inCart ? (
                          <button
                            onClick={() => addToCart(item)}
                            className="w-full mt-3 py-2.5 rounded-xl text-sm font-semibold transition bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 cursor-pointer"
                          >
                            Di Keranjang ({inCart.quantity})
                          </button>
                        ) : (
                          <button
                            onClick={() => addToCart(item)}
                            className="w-full mt-3 py-2.5 rounded-xl text-sm font-semibold transition bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer"
                          >
                            + Tambah ke Keranjang
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Keranjang (sticky di lg, tampil di bawah di mobile) */}
          <div id="keranjang-toko" className="w-full lg:w-80 shrink-0 lg:sticky lg:top-20 scroll-mt-20">
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
              {/* Header Keranjang */}
              <div className="flex justify-between items-center border-b border-stone-100 pb-3">
                <span className="font-bold text-stone-900 text-sm">Keranjang Toko Ini</span>
                <span className="bg-[#EBF1EC] text-[#143628] text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {cart.reduce((sum, i) => sum + i.quantity, 0)} item
                </span>
              </div>

              {/* Keranjang Kosong */}
              {cart.length === 0 ? (
                <div className="py-8 text-center text-stone-400 text-xs">
                  Belum ada item dari toko ini di keranjang.
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Daftar Item */}
                  <div className="divide-y divide-stone-50 max-h-72 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div
                        key={item.product.id}
                        className="flex justify-between items-center py-2"
                      >
                        <div className="flex-1 min-w-0 pr-2">
                          <p className="text-sm font-medium text-stone-800 truncate">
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
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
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
                            className="w-11 text-center text-xs border border-stone-200 rounded-lg py-1 focus:outline-none focus:border-[#143628]"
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
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                            aria-label="Tambah jumlah"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product.id)}
                            className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 cursor-pointer"
                            title="Hapus"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Ringkasan Total */}
                  <div className="border-t border-stone-100 pt-3">
                    <div className="flex justify-between font-bold text-base">
                      <span className="text-stone-900">Total</span>
                      <span className="text-[#143628]">
                        Rp {totalAmount.toLocaleString("id-ID")}
                      </span>
                    </div>
                  </div>

                  {/* Tombol Pesan */}
                  <button
                    onClick={handleCheckout}
                    disabled={loading}
                    className="w-full py-3 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? "Memproses..." : "Pesan Sekarang"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Cart Summary Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-4 left-3 right-19 sm:bottom-5 sm:left-4 sm:right-24 z-30">
          <a
            href="#keranjang-toko"
            className="flex items-center justify-between gap-2.5 bg-[#143628] hover:bg-[#0e271d] text-white px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div className="min-w-0">
              <span className="text-[11px] text-[#E2B563] font-medium block truncate">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} item · {hubUser.name}
              </span>
              <span className="text-xs sm:text-sm font-bold truncate block">
                Rp {totalAmount.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-3 py-1.5 rounded-xl shrink-0 whitespace-nowrap">
              Keranjang →
            </span>
          </a>
        </div>
      )}
    </div>
  );
}
