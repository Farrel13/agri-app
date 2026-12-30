"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { placeOrderAction, addRestaurantAddressAction } from "./actions";
import RestoranKeuanganView from "./RestoranKeuanganView";
import {
  canonicalizeProvince,
  isSameProvince,
} from "@/lib/indonesia-provinces";
import {
  DELIVERY_FEE_PER_HUB,
  type Address,
  type CartItem,
  type PaymentMethod,
  type Product,
  type ProductSortBy,
  type RestoranClientProps,
  type RestoranTab,
  type ToastMessage,
} from "./_types";
import CatalogFiltersBar from "./_components/katalog/CatalogFiltersBar";
import CatalogProductGrid from "./_components/katalog/CatalogProductGrid";
import CartCheckoutPanel from "./_components/katalog/CartCheckoutPanel";
import AddAddressModal from "./_components/katalog/AddAddressModal";
import DirectFarmerMarketSection from "./_components/katalog/DirectFarmerMarketSection";

export type { BenchmarkItem } from "./_types";

export default function RestoranClient({
  products,
  farmerProducts = [],
  userAddresses,
  benchmarkPrices = [],
  financialData,
}: RestoranClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<RestoranTab>("KATALOG");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedHub, setSelectedHub] = useState<string>("ALL");
  const [onlyMyProvince, setOnlyMyProvince] = useState<boolean>(
    Boolean(userAddresses[0]?.province?.trim())
  );
  const [sortBy, setSortBy] = useState<ProductSortBy>("DEFAULT");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<ToastMessage | null>(null);

  // Alamat & Pembayaran
  const [addresses, setAddresses] = useState<Address[]>(userAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    userAddresses[0]?.id || ""
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("QRIS");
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

  const updateCartAndPersist = (newCart: CartItem[]) => {
    setCart(newCart);
    try {
      localStorage.setItem("agri_cart_restoran", JSON.stringify(newCart));
    } catch (e) {
      console.error("Gagal menyimpan cart", e);
    }
  };

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0] || null;
  const activeProvince = canonicalizeProvince(selectedAddress?.province) || null;
  const isProvinceFilterActive = Boolean(onlyMyProvince && activeProvince);

  const regionProducts = isProvinceFilterActive
    ? products.filter((p) => isSameProvince(p.verifiedBy?.province, activeProvince))
    : products;

  const hubOptions = Array.from(
    new Set(
      regionProducts
        .map((p) => p.verifiedBy?.name)
        .filter((name): name is string => Boolean(name))
    )
  ).sort((a, b) => a.localeCompare(b, "id"));

  const effectiveSelectedHub =
    selectedHub !== "ALL" && hubOptions.includes(selectedHub) ? selectedHub : "ALL";

  const filteredProducts = regionProducts
    .filter((p) => {
      if (effectiveSelectedHub !== "ALL" && (p.verifiedBy?.name || "") !== effectiveSelectedHub) {
        return false;
      }

      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;

      const matchName = p.name.toLowerCase().includes(q);
      const matchStore = p.verifiedBy?.name ? p.verifiedBy.name.toLowerCase().includes(q) : false;
      const matchCity = p.verifiedBy?.city ? p.verifiedBy.city.toLowerCase().includes(q) : false;
      const matchProvince = p.verifiedBy?.province
        ? p.verifiedBy.province.toLowerCase().includes(q)
        : false;
      const matchDesc = p.description ? p.description.toLowerCase().includes(q) : false;
      const matchFarmer = p.user?.name ? p.user.name.toLowerCase().includes(q) : false;

      return matchName || matchStore || matchCity || matchProvince || matchDesc || matchFarmer;
    })
    .sort((a, b) => {
      if (sortBy === "PRICE_ASC") return (a.priceHub || 0) - (b.priceHub || 0);
      if (sortBy === "PRICE_DESC") return (b.priceHub || 0) - (a.priceHub || 0);
      if (sortBy === "RATING_DESC") return (b.averageRating || 0) - (a.averageRating || 0);
      if (sortBy === "STOCK_DESC") return b.stock - a.stock;
      return 0;
    });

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

  const removeFromCart = (productId: string) => {
    const nextCart = cart.filter((item) => item.product.id !== productId);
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

  // Pengelompokan cart berdasarkan Hub (Multi-Vendor breakdown)
  const cartByHub = Object.groupBy(
    cart,
    (item) => item.product.verifiedBy?.name || "Toko Hub Pusat"
  );

  const hubCount = Object.keys(cartByHub).length;
  const deliveryFeeTotal = hubCount * DELIVERY_FEE_PER_HUB;
  const subtotalAmount = cart.reduce(
    (sum, item) => sum + (item.product.priceHub || 0) * item.quantity,
    0
  );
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
      paymentMethod,
    });

    setLoading(false);
    if (res.success) {
      setMessage({ type: "success", text: res.message || "Pesanan berhasil dibuat!" });
      updateCartAndPersist([]);
      router.refresh();
    } else {
      setMessage({ type: "error", text: res.message || "Gagal membuat pesanan." });
    }
  };

  const handleDirectFarmerOrder = async (payload: {
    productId: string;
    quantity: number;
    addressId: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => {
    setLoading(true);
    setMessage(null);

    const res = await placeOrderAction({
      items: [{ productId: payload.productId, quantity: payload.quantity }],
      addressId: payload.addressId || undefined,
      paymentMethod: payload.paymentMethod,
      notes: payload.notes.trim() || undefined,
    });

    setLoading(false);
    if (res.success) {
      setMessage({
        type: "success",
        text: res.message || "Pesanan langsung ke petani berhasil dibuat!",
      });
      router.refresh();
      return true;
    } else {
      setMessage({
        type: "error",
        text: res.message || "Gagal membuat pesanan ke petani.",
      });
      return false;
    }
  };

  const handleCreateAddress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingAddress(true);
    const formData = new FormData(e.currentTarget);
    const res = await addRestaurantAddressAction(formData);
    setSavingAddress(false);

    if (res.success && res.address) {
      const hadNoAddress = addresses.length === 0;
      setAddresses((prev) => [...prev, res.address!]);
      setSelectedAddressId(res.address.id);
      if (hadNoAddress && res.address.province?.trim()) {
        setOnlyMyProvince(true);
      }
      setShowAddressModal(false);
      setMessage({ type: "success", text: "Alamat pengiriman berhasil ditambahkan." });
    } else {
      setMessage({ type: "error", text: res.message || "Gagal menyimpan alamat." });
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
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6 border-b border-[#E5E2DA] pb-4">
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
              {activeTab === "KATALOG"
                ? "Katalog Bahan Baku"
                : activeTab === "PETANI"
                ? "Transaksi Langsung dengan Petani"
                : "Laporan Keuangan & Hitungan Menu Restoran"}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              {activeTab === "KATALOG"
                ? "Produk pangan segar terverifikasi dari Toko Hub mitra."
                : activeTab === "PETANI"
                ? "Beli hasil panen segar langsung dari petani tanpa menunggu pedagang Hub."
                : "Hitung pengeluaran per menu hingga menjadi pendapatan dan pantau laba bersih restoran."}
            </p>
          </div>
          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-auto max-w-full overflow-x-auto flex bg-[#F1EFE9] p-1 rounded-xl border border-[#E5E2DA] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab("KATALOG")}
                className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "KATALOG"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Katalog Bahan
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("PETANI")}
                className={`flex-1 sm:flex-initial whitespace-nowrap text-center px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === "PETANI"
                    ? "bg-white text-[#143628] font-bold shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Transaksi Petani ({farmerProducts.length})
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
                Laporan Keuangan ({financialData.menus.length} Menu)
              </button>
            </div>

            <Link
              href="/restoran/pesanan"
              className="bg-white border border-[#E5E2DA] rounded-xl px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-[#F1EFE9] flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <svg
                className="w-4 h-4 text-stone-500"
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
        ) : activeTab === "PETANI" ? (
          <DirectFarmerMarketSection
            farmerProducts={farmerProducts}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            availableRevenueBalance={availableRevenueBalance}
            loading={loading}
            onSelectAddress={setSelectedAddressId}
            onOpenAddressModal={() => setShowAddressModal(true)}
            onPlaceDirectOrder={handleDirectFarmerOrder}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Kolom Kiri: Pencarian, Filter & Grid Produk (~70%) */}
            <div className="w-full lg:w-[70%] min-w-0">
              <CatalogFiltersBar
                activeProvince={activeProvince}
                onlyMyProvince={onlyMyProvince}
                isProvinceFilterActive={isProvinceFilterActive}
                regionProductCount={regionProducts.length}
                totalProductCount={products.length}
                hubOptions={hubOptions}
                effectiveSelectedHub={effectiveSelectedHub}
                searchQuery={searchQuery}
                sortBy={sortBy}
                onToggleProvince={() => {
                  setOnlyMyProvince((prev) => !prev);
                  setSelectedHub("ALL");
                }}
                onOpenAddressModal={() => setShowAddressModal(true)}
                onSearchChange={setSearchQuery}
                onSelectHub={setSelectedHub}
                onSortChange={setSortBy}
              />

              <CatalogProductGrid
                filteredProducts={filteredProducts}
                regionProductCount={regionProducts.length}
                isProvinceFilterActive={isProvinceFilterActive}
                activeProvince={activeProvince}
                searchQuery={searchQuery}
                effectiveSelectedHub={effectiveSelectedHub}
                benchmarkPrices={benchmarkPrices}
                onAddToCart={addToCart}
                onDisableProvinceFilter={() => {
                  setOnlyMyProvince(false);
                  setSelectedHub("ALL");
                }}
                onResetSearchAndHub={() => {
                  setSearchQuery("");
                  setSelectedHub("ALL");
                }}
              />
            </div>

            {/* Kolom Kanan: Panel Keranjang (~30%, sticky di lg) */}
            <CartCheckoutPanel
              cart={cart}
              cartByHub={cartByHub}
              hubCount={hubCount}
              subtotalAmount={subtotalAmount}
              deliveryFeeTotal={deliveryFeeTotal}
              grandTotal={grandTotal}
              addresses={addresses}
              selectedAddressId={selectedAddressId}
              paymentMethod={paymentMethod}
              availableRevenueBalance={availableRevenueBalance}
              isInsufficientBalance={isInsufficientBalance}
              loading={loading}
              onUpdateQuantity={updateQuantity}
              onRemoveFromCart={removeFromCart}
              onSelectAddress={setSelectedAddressId}
              onOpenAddressModal={() => setShowAddressModal(true)}
              onSelectPaymentMethod={setPaymentMethod}
              onCheckout={handleCheckout}
            />
          </div>
        )}
      </div>

      {/* Sticky Mobile Cart Summary Bar (hindari overlap tombol Agri-AI di kanan bawah) */}
      {activeTab === "KATALOG" && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-4 left-3 right-19 sm:bottom-5 sm:left-4 sm:right-24 z-30">
          <a
            href="#keranjang-restoran"
            className="flex items-center justify-between gap-2.5 bg-[#143628] hover:bg-[#0e271d] text-white px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div className="min-w-0">
              <span className="text-[11px] text-[#E2B563] font-medium block truncate">
                {cart.length} item ({hubCount} Hub)
              </span>
              <span className="text-xs sm:text-sm font-bold truncate block">
                Rp {grandTotal.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-3 py-1.5 rounded-xl shrink-0 whitespace-nowrap">
              Checkout →
            </span>
          </a>
        </div>
      )}

      {/* Modal Tambah Alamat Baru (Native <dialog>) */}
      <AddAddressModal
        isOpen={showAddressModal}
        activeProvince={activeProvince}
        savingAddress={savingAddress}
        onClose={() => setShowAddressModal(false)}
        onSubmit={handleCreateAddress}
      />
    </div>
  );
}
