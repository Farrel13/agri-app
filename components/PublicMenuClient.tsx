"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";
import { sanitizePlainText } from "@/lib/security-validators";
import {
  createRestaurantMenuAction,
  deleteRestaurantMenuAction,
  updateRestaurantMenuAction,
} from "@/app/restoran/menu-actions";
import {
  confirmSandboxMenuPaymentAction,
  placeMenuOrderAction,
  type SandboxPaymentMethod,
} from "@/app/menu/actions";
import {
  MENU_CATEGORY_BADGES,
  MENU_CATEGORY_LABELS,
  type PublicRestaurantMenuItem,
  type PublicRestaurantProfile,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";

interface PublicCartItem {
  menu: PublicRestaurantMenuItem;
  quantity: number;
}

interface SandboxOrderModalData {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paymentMethod: SandboxPaymentMethod;
  paymentStatus: string;
  sandboxRef: string | null;
  customerName: string;
  tableOrNote: string | null;
  paidAt?: string | null;
  items: Array<{
    id: string;
    menuName: string;
    quantity: number;
    subtotal: number;
  }>;
}

interface PublicMenuClientProps {
  restaurant: PublicRestaurantProfile;
  menus: PublicRestaurantMenuItem[];
  allRestaurants?: PublicRestaurantProfile[];
  isLoggedIn?: boolean;
  defaultCustomerName?: string;
  isOwner?: boolean;
  ownerMenus?: RestaurantMenuItem[];
  isRestaurantUser?: boolean;
  restaurantBalance?: number;
}

const CATEGORIES = ["ALL", "MAKANAN", "MINUMAN", "CAMILAN", "PAKET", "LAINNYA"] as const;

export default function PublicMenuClient({
  restaurant,
  menus,
  allRestaurants = [],
  isLoggedIn = false,
  defaultCustomerName = "",
  isOwner = false,
  ownerMenus = [],
  isRestaurantUser = false,
  restaurantBalance = 0,
}: PublicMenuClientProps) {
  const router = useRouter();
  const baseId = useId();
  const cartStorageKey = `agri_app_public_menu_cart_${restaurant.username}`;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"POPULAR" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC">(
    "POPULAR"
  );
  const [cart, setCart] = useState<PublicCartItem[]>([]);
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [tableOrNote, setTableOrNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<SandboxPaymentMethod>(
    isRestaurantUser ? "SALDO_PENDAPATAN" : "QRIS"
  );
  const [currentBalance, setCurrentBalance] = useState<number>(restaurantBalance);
  const [prevBalanceProp, setPrevBalanceProp] = useState<number>(restaurantBalance);
  const [isSlipOpen, setIsSlipOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (restaurantBalance !== prevBalanceProp) {
    setPrevBalanceProp(restaurantBalance);
    setCurrentBalance(restaurantBalance);
  }

  // State Checkout & Sandbox Payment Modal
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeSandboxOrder, setActiveSandboxOrder] = useState<SandboxOrderModalData | null>(
    null
  );
  const [activeSandboxToken, setActiveSandboxToken] = useState<string>("");
  const [sandboxMethod, setSandboxMethod] = useState<SandboxPaymentMethod>("QRIS");
  const [processingSandboxPay, setProcessingSandboxPay] = useState(false);

  // State CRUD khusus pemilik restoran yang sedang login
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [submittingMenu, setSubmittingMenu] = useState(false);
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RestaurantMenuItem | null>(null);
  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState("MAKANAN");
  const [menuSellingPrice, setMenuSellingPrice] = useState("");
  const [menuExpenseAmount, setMenuExpenseAmount] = useState("0");
  const [menuPortionProduced, setMenuPortionProduced] = useState("1");
  const [menuStock, setMenuStock] = useState("10");
  const [menuNotes, setMenuNotes] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PublicRestaurantMenuItem | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const openCreateMenuModal = () => {
    setEditingMenu(null);
    setMenuName("");
    setMenuCategory("MAKANAN");
    setMenuSellingPrice("");
    setMenuExpenseAmount("0");
    setMenuPortionProduced("1");
    setMenuStock("10");
    setMenuNotes("");
    setIsMenuModalOpen(true);
  };

  const openEditMenuModal = (publicMenu: PublicRestaurantMenuItem) => {
    const full = ownerMenus.find((m) => m.id === publicMenu.id);
    if (full) {
      setEditingMenu(full);
      setMenuName(full.name);
      setMenuCategory(full.category);
      setMenuSellingPrice(String(full.sellingPrice));
      setMenuExpenseAmount(String(full.expenseAmount));
      setMenuPortionProduced(String(full.portionProduced));
      setMenuStock(String(full.stock));
      setMenuNotes(full.notes || "");
    } else {
      setEditingMenu({
        id: publicMenu.id,
        name: publicMenu.name,
        category: publicMenu.category,
        yieldUnit: publicMenu.yieldUnit || "porsi",
        pricingMode: "BELUM_BIASA",
        expenseAmount: 0,
        expenseDetails: null,
        portionProduced: 1,
        sellingPrice: publicMenu.sellingPrice,
        stock: publicMenu.stock,
        soldCount: publicMenu.soldCount,
        notes: publicMenu.notes,
        createdAt: publicMenu.createdAt,
        updatedAt: publicMenu.createdAt,
      });
      setMenuName(publicMenu.name);
      setMenuCategory(publicMenu.category);
      setMenuSellingPrice(String(publicMenu.sellingPrice));
      setMenuExpenseAmount("0");
      setMenuPortionProduced("1");
      setMenuStock(String(publicMenu.stock));
      setMenuNotes(publicMenu.notes || "");
    }
    setIsMenuModalOpen(true);
  };

  const handleSubmitMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSubmittingMenu(true);

    const parsedStock = Math.max(0, Math.floor(Number(menuStock) || 0));

    const res = editingMenu
      ? await updateRestaurantMenuAction(editingMenu.id, {
          name: menuName,
          category: menuCategory,
          pricingMode: editingMenu.pricingMode,
          expenseAmount: Math.max(0, Number(menuExpenseAmount) || 0),
          expenseDetails: editingMenu.expenseDetails ?? undefined,
          portionProduced: Math.max(1, Number(menuPortionProduced) || 1),
          sellingPrice: Number(menuSellingPrice) || 0,
          stock: parsedStock,
          notes: menuNotes,
        })
      : await createRestaurantMenuAction({
          name: menuName,
          category: menuCategory,
          pricingMode: "BELUM_BIASA",
          expenseAmount: Math.max(0, Number(menuExpenseAmount) || 0),
          portionProduced: Math.max(1, Number(menuPortionProduced) || 1),
          sellingPrice: Number(menuSellingPrice) || 0,
          stock: parsedStock,
          notes: menuNotes,
        });

    setSubmittingMenu(false);
    if (res.success) {
      setFeedback({ type: "success", text: res.message });
      setIsMenuModalOpen(false);
      router.refresh();
    } else {
      setFeedback({ type: "error", text: res.message });
    }
  };

  const handleConfirmDeleteMenu = async () => {
    if (!isOwner || !deleteTarget) return;
    setSubmittingMenu(true);
    const res = await deleteRestaurantMenuAction(deleteTarget.id);
    setSubmittingMenu(false);
    setDeleteTarget(null);
    if (res.success) {
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } else {
      setFeedback({ type: "error", text: res.message });
    }
  };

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
    if (menu.stock <= 0) {
      setFeedback({
        type: "error",
        text: `Stok "${menu.name}" sedang habis (0 porsi).`,
      });
      return;
    }
    const existing = cart.find((c) => c.menu.id === menu.id);
    if (existing && existing.quantity >= menu.stock) {
      setFeedback({
        type: "error",
        text: `Jumlah maksimal stok tersedia untuk "${menu.name}" adalah ${menu.stock} porsi.`,
      });
      return;
    }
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
    const target = cart.find((c) => c.menu.id === menuId);
    const maxAllowed = target ? Math.max(1, target.menu.stock) : 100;
    const clamped = Math.min(100, maxAllowed, Math.floor(nextQty));
    updateCartAndPersist(
      cart.map((c) => (c.menu.id === menuId ? { ...c, quantity: clamped } : c))
    );
  };

  const handlePlaceOrderAndOpenSandbox = async () => {
    if (cart.length === 0) return;
    const safeName = sanitizePlainText(customerName, 80);
    if (safeName.length < 2) {
      setFeedback({
        type: "error",
        text: "Isi Nama Pemesan (min. 2 karakter) terlebih dahulu sebelum membayar.",
      });
      return;
    }

    const effectiveMethod: SandboxPaymentMethod = isRestaurantUser
      ? "SALDO_PENDAPATAN"
      : paymentMethod;

    if (effectiveMethod === "SALDO_PENDAPATAN" && currentBalance < totalAmount) {
      setFeedback({
        type: "error",
        text: `Saldo pendapatan penjualan menu (Rp ${currentBalance.toLocaleString("id-ID")}) tidak mencukupi untuk total Rp ${totalAmount.toLocaleString("id-ID")}.`,
      });
      return;
    }

    setSubmittingOrder(true);
    const res = await placeMenuOrderAction({
      restaurantUsername: restaurant.username,
      items: cart.map((item) => ({ menuId: item.menu.id, quantity: item.quantity })),
      customerName: safeName,
      tableOrNote,
      paymentMethod: effectiveMethod,
    });
    setSubmittingOrder(false);

    if (res.success && res.order) {
      if (typeof res.remainingBalance === "number") {
        setCurrentBalance(res.remainingBalance);
      } else if (effectiveMethod === "SALDO_PENDAPATAN") {
        setCurrentBalance((prev) => Math.max(0, prev - res.order!.totalAmount));
      }
      updateCartAndPersist([]);
      setActiveSandboxOrder({
        id: res.order.id,
        orderNumber: res.order.orderNumber,
        totalAmount: res.order.totalAmount,
        paymentMethod: res.order.paymentMethod,
        paymentStatus: res.order.paymentStatus,
        sandboxRef: res.order.sandboxRef,
        customerName: res.order.customerName,
        tableOrNote: res.order.tableOrNote,
        paidAt: res.order.paidAt || null,
        items: res.order.items.map((i) => ({
          id: i.id,
          menuName: i.menuName,
          quantity: i.quantity,
          subtotal: i.subtotal,
        })),
      });
      setActiveSandboxToken(res.paymentToken || "");
      setSandboxMethod(res.order.paymentMethod);
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } else {
      setFeedback({ type: "error", text: res.message });
      router.refresh();
    }
  };

  const handleConfirmSandboxPayment = async (simulateFailure = false) => {
    if (!activeSandboxOrder) return;
    setProcessingSandboxPay(true);
    const res = await confirmSandboxMenuPaymentAction({
      orderId: activeSandboxOrder.id,
      paymentMethod: sandboxMethod,
      paymentToken: activeSandboxToken,
      simulateFailure,
    });
    setProcessingSandboxPay(false);

    if (res.success) {
      setActiveSandboxOrder((prev) =>
        prev
          ? {
              ...prev,
              paymentStatus: "LUNAS",
              paymentMethod: (res.paymentMethod as SandboxPaymentMethod) || sandboxMethod,
              sandboxRef: res.sandboxRef || prev.sandboxRef,
              paidAt: res.paidAt || new Date().toISOString(),
            }
          : null
      );
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    } else {
      if (res.paymentFailed) {
        setActiveSandboxOrder((prev) =>
          prev ? { ...prev, paymentStatus: "GAGAL" } : null
        );
      }
      setFeedback({ type: "error", text: res.message });
      router.refresh();
    }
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

  const formattedOrderText = useMemo(() => {
    const safeName = sanitizePlainText(customerName, 80);
    const safeNote = sanitizePlainText(tableOrNote, 120);
    const lines = [
      `Pesanan Menu — ${restaurant.name}`,
      safeName ? `Pemesan: ${safeName}` : null,
      safeNote ? `Meja/Catatan: ${safeNote}` : null,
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
      {/* Header Publik (tampil jika belum login; jika sudah login memakai Navbar utama) */}
      {!isLoggedIn && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg font-extrabold text-[#143628] tracking-tight truncate">
                {restaurant.name}
              </span>
              <span className="hidden sm:inline-block text-[11px] bg-emerald-50 text-[#143628] font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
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
                    className="border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#143628]"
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
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 px-2.5 py-0.5 rounded-full">
              Etalase Menu • @{restaurant.username}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {restaurant.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-xl">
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
                    <option key={r.id} value={r.username} className="text-slate-900 bg-white">
                      {r.name} ({r.menuCount} menu)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-xl px-4 py-3 text-left sm:text-right">
              <span className="text-[11px] text-emerald-200 font-semibold block">
                Menu Tersedia
              </span>
              <span className="text-2xl font-black text-white">
                {menus.length} <span className="text-xs font-medium">pilihan</span>
              </span>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={openCreateMenuModal}
                className="px-4 py-3 rounded-xl bg-white hover:bg-emerald-50 text-[#143628] text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
              >
                + Tambah Menu Dijual
              </button>
            )}
          </div>
        </section>

        {isOwner && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs">
            <div className="text-[#143628] space-y-0.5">
              <div>
                <strong>Mode Pemilik Restoran:</strong> Tambah, ubah harga/deskripsi, atau hapus menu langsung dari etalase publik ini. Perubahan otomatis tersinkron dengan{" "}
                <Link href="/restoran/keuangan" className="underline font-bold">
                  Laporan Keuangan
                </Link>
                .
              </div>
              <div>
                Saldo Pendapatan Menu Tersedia:{" "}
                <strong>Rp {currentBalance.toLocaleString("id-ID")}</strong> — setiap pembayaran menu oleh akun restoran langsung memotong saldo pendapatan ini.
              </div>
            </div>
            <button
              type="button"
              onClick={openCreateMenuModal}
              className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white font-semibold shrink-0 cursor-pointer"
            >
              + Tambah Menu Baru
            </button>
          </div>
        )}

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
                    placeholder={`Cari menu di ${restaurant.name}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    className="pl-10 pr-8 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 w-full focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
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
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as "POPULAR" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC"
                      )
                    }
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
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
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
                  {menus.length === 0
                    ? "Belum ada menu yang dipublikasikan oleh restoran ini"
                    : "Menu tidak ditemukan"}
                </p>
                <p className="text-xs text-slate-600">
                  {menus.length === 0
                    ? isOwner
                      ? "Tambahkan menu pertama Anda untuk mulai dijual kepada pembeli di etalase publik."
                      : "Pemilik restoran dapat menambahkan daftar menu melalui dashboard pengelola."
                    : "Coba kata kunci lain atau pilih kategori Semua Menu."}
                </p>
                {menus.length === 0 && isOwner && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={openCreateMenuModal}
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
                    MENU_CATEGORY_BADGES[menu.category] || MENU_CATEGORY_BADGES.LAINNYA;
                  const inCartQty = cart.find((c) => c.menu.id === menu.id)?.quantity || 0;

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
                                Habis ({menu.stock} {menu.yieldUnit || "porsi"})
                              </span>
                            ) : menu.stock <= 5 ? (
                              <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                                Sisa {menu.stock} {menu.yieldUnit || "porsi"}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold bg-emerald-50 text-[#143628] border border-emerald-200 px-2 py-0.5 rounded-full">
                                Stok: {menu.stock} {menu.yieldUnit || "porsi"}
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
                            Sajian segar dari dapur {restaurant.name}.
                          </p>
                        )}

                        <div className="pt-1 flex items-baseline gap-1">
                          <span className="text-lg font-extrabold text-emerald-700">
                            Rp {menu.sellingPrice.toLocaleString("id-ID")}
                          </span>
                          <span className="text-xs font-medium text-slate-600">
                            / {menu.yieldUnit || "porsi"}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={menu.stock <= 0 || inCartQty >= menu.stock}
                          onClick={() => addToCart(menu)}
                          className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition shadow-xs ${
                            menu.stock <= 0 || inCartQty >= menu.stock
                              ? "bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed"
                              : "bg-[#143628] hover:bg-[#0e271d] text-white cursor-pointer active:scale-[0.99]"
                          }`}
                        >
                          {menu.stock <= 0
                            ? "Stok Menu Habis"
                            : inCartQty >= menu.stock
                            ? `Maksimal Stok (${menu.stock} porsi)`
                            : inCartQty > 0
                            ? `+ Tambah Lagi (${inCartQty} dipilih)`
                            : "+ Pilih Menu Ini"}
                        </button>

                        {isOwner && (
                          <div className="flex gap-1.5 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => openEditMenuModal(menu)}
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                            >
                              Edit Menu
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(menu)}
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

          {/* Keranjang Ringkasan Pesanan Pelanggan */}
          <aside
            id="ringkasan-pesanan"
            className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-20 scroll-mt-20"
          >
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <span className="font-bold text-slate-900 text-sm">Pesanan Anda</span>
                <span className="bg-emerald-50 text-[#143628] border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {totalPortions} porsi
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Daftar pesanan masih kosong
                  </p>
                  <p className="text-[11px] text-slate-600 max-w-52 mx-auto">
                    Pilih menu di sebelah kiri untuk membuat daftar pesanan yang siap ditunjukkan ke kasir.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div
                        key={item.menu.id}
                        className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0 gap-2"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.menu.name}
                          </p>
                          <p className="text-[11px] text-emerald-700 font-bold">
                            Rp {(item.menu.sellingPrice * item.quantity).toLocaleString("id-ID")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.menu.id, item.quantity - 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                            aria-label={`Kurangi ${item.menu.name}`}
                          >
                            -
                          </button>
                          <span className="w-7 text-center text-xs font-bold text-slate-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= item.menu.stock}
                            onClick={() => updateQuantity(item.menu.id, item.quantity + 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-slate-700 cursor-pointer"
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
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Nama Pemesan <span className="text-rose-700">*</span>
                      </label>
                      <input
                        id={`${baseId}-cust-name`}
                        type="text"
                        maxLength={80}
                        autoComplete="name"
                        placeholder="cth: Andi"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${baseId}-cust-note`}
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Nomor Meja / Catatan
                      </label>
                      <input
                        id={`${baseId}-cust-note`}
                        type="text"
                        maxLength={120}
                        placeholder="cth: Meja 5, tidak pedas"
                        value={tableOrNote}
                        onChange={(e) => setTableOrNote(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                      />
                    </div>
                    {isRestaurantUser ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Pembayaran Otomatis Akun Restoran
                          </span>
                          <span className="text-[11px] font-bold text-[#143628]">
                            Saldo: Rp {currentBalance.toLocaleString("id-ID")}
                          </span>
                        </div>
                        <div
                          className={`rounded-xl p-2.5 text-[11px] border ${
                            currentBalance < totalAmount
                              ? "bg-rose-50 border-rose-200 text-rose-700"
                              : "bg-amber-50 border-amber-200 text-amber-900"
                          }`}
                        >
                          {currentBalance < totalAmount ? (
                            <span>
                              Saldo pendapatan (Rp {currentBalance.toLocaleString("id-ID")}) tidak mencukupi untuk total Rp {totalAmount.toLocaleString("id-ID")}. Catat penjualan menu terlebih dahulu.
                            </span>
                          ) : isOwner ? (
                            <span>
                              Setiap bayar oleh akun restoran langsung memotong{" "}
                              <strong>Saldo Pendapatan</strong> Anda (Rp{" "}
                              {totalAmount.toLocaleString("id-ID")}, sisa Rp{" "}
                              {(currentBalance - totalAmount).toLocaleString("id-ID")}) sebagai{" "}
                              <strong>Konsumsi Sendiri</strong>.
                            </span>
                          ) : (
                            <span>
                              Setiap bayar oleh akun restoran langsung memotong{" "}
                              <strong>Saldo Pendapatan</strong> Anda (Rp{" "}
                              {totalAmount.toLocaleString("id-ID")}, sisa Rp{" "}
                              {(currentBalance - totalAmount).toLocaleString("id-ID")}).
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor={`${baseId}-pay-method`}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Metode Pembayaran
                        </label>
                        <select
                          id={`${baseId}-pay-method`}
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as SandboxPaymentMethod)
                          }
                          className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white text-slate-900 outline-none focus:border-[#143628]"
                        >
                          <option value="QRIS">QRIS (Sandbox Instan)</option>
                          <option value="TRANSFER_BANK">Transfer Bank Virtual Account (Sandbox)</option>
                          <option value="E_WALLET">E-Wallet / Dompet Digital (Sandbox)</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center font-bold text-base border-t border-slate-100 pt-3">
                    <span className="text-slate-900">Total Pembayaran</span>
                    <span className="text-emerald-700">
                      Rp {totalAmount.toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={
                        submittingOrder ||
                        (isRestaurantUser && currentBalance < totalAmount)
                      }
                      onClick={handlePlaceOrderAndOpenSandbox}
                      className="w-full py-2.5 px-3 bg-[#143628] hover:bg-[#0e271d] disabled:opacity-50 text-white rounded-xl font-bold text-xs sm:text-sm transition shadow-xs cursor-pointer"
                    >
                      {submittingOrder
                        ? "Memproses Pesanan..."
                        : isRestaurantUser
                        ? isOwner
                          ? "Bayar Konsumsi Sendiri (Potong Saldo)"
                          : "Bayar & Potong Saldo Pendapatan"
                        : "Beli & Bayar (Sandbox)"}
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => updateCartAndPersist([])}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsSlipOpen(true)}
                        className="flex-1 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition cursor-pointer"
                      >
                        Lihat Slip Teks
                      </button>
                    </div>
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
              <span className="text-[11px] text-emerald-200 font-medium block">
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
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2 id={`${baseId}-slip-title`} className="font-bold text-slate-900 text-base">
              Ringkasan Pesanan — {restaurant.name}
            </h2>
            <button
              type="button"
              onClick={() => setIsSlipOpen(false)}
              className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <pre className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
            {formattedOrderText}
          </pre>

          <p className="text-[11px] text-slate-600">
            Tunjukkan ringkasan ini ke kasir {restaurant.name} atau salin teks pesanan untuk dikirim via WhatsApp.
          </p>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsSlipOpen(false)}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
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

      {/* Modal Simulasi Pembayaran Sandbox */}
      <ModalDialog
        isOpen={Boolean(activeSandboxOrder)}
        onClose={() => {
          if (!processingSandboxPay) setActiveSandboxOrder(null);
        }}
        titleId={`${baseId}-sandbox-pay-title`}
        maxWidthClass="max-w-md"
      >
        {activeSandboxOrder && (
          <div className="space-y-4">
            <div className="flex justify-between items-start border-b border-slate-200 pb-3 gap-2">
              <div>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 mb-1">
                  Mode Sandbox • Simulasi Pembayaran
                </span>
                <h2
                  id={`${baseId}-sandbox-pay-title`}
                  className="font-bold text-slate-900 text-base"
                >
                  Pembayaran #{activeSandboxOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                disabled={processingSandboxPay}
                onClick={() => setActiveSandboxOrder(null)}
                className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Restoran</span>
                <span className="font-bold text-slate-900">{restaurant.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pemesan</span>
                <span className="font-semibold text-slate-900">
                  {activeSandboxOrder.customerName}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2 space-y-1">
                {activeSandboxOrder.items.map((it) => (
                  <div key={it.id} className="flex justify-between text-slate-700">
                    <span>
                      {it.menuName} x{it.quantity}
                    </span>
                    <span className="font-semibold">
                      Rp {it.subtotal.toLocaleString("id-ID")}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm font-extrabold">
                <span className="text-slate-900">Total Tagihan</span>
                <span className="text-emerald-700">
                  Rp {activeSandboxOrder.totalAmount.toLocaleString("id-ID")}
                </span>
              </div>
            </div>

            {activeSandboxOrder.paymentStatus === "LUNAS" ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-2">
                <p className="text-sm font-extrabold text-[#143628]">
                  {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN"
                    ? "Pembayaran Saldo Pendapatan Lunas ✓"
                    : "Pembayaran Sandbox Lunas ✓"}
                </p>
                <p className="text-xs text-slate-700">
                  Metode:{" "}
                  <strong>
                    {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN"
                      ? "Saldo Pendapatan Menu"
                      : activeSandboxOrder.paymentMethod}
                  </strong>{" "}
                  • Ref:{" "}
                  <code className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                    {activeSandboxOrder.sandboxRef}
                  </code>
                </p>
                <p className="text-[11px] text-slate-600">
                  {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN" && isOwner
                    ? "Konsumsi sendiri telah memotong saldo pendapatan & stok menu Anda."
                    : "Pesanan Anda sudah tercatat ke dapur & laporan pendapatan restoran."}
                </p>
                <div className="flex gap-2 pt-2">
                  {isLoggedIn && (
                    <Link
                      href="/menu"
                      className="flex-1 py-2 px-3 rounded-xl bg-white border border-emerald-300 text-[#143628] text-xs font-bold hover:bg-emerald-100/50 transition"
                    >
                      Lihat Riwayat Pesanan
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveSandboxOrder(null)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            ) : activeSandboxOrder.paymentStatus === "GAGAL" ? (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-center space-y-2">
                <p className="text-sm font-bold text-rose-700">
                  Simulasi Pembayaran Dibatalkan / Gagal
                </p>
                <p className="text-xs text-slate-600">
                  Stok porsi yang dipesan telah dikembalikan ke etalase restoran.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSandboxOrder(null)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor={`${baseId}-sandbox-modal-method`}
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pilih Channel Sandbox
                  </label>
                  <select
                    id={`${baseId}-sandbox-modal-method`}
                    value={sandboxMethod}
                    onChange={(e) =>
                      setSandboxMethod(e.target.value as SandboxPaymentMethod)
                    }
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white text-slate-900 outline-none focus:border-[#143628]"
                  >
                    <option value="QRIS">QRIS Sandbox</option>
                    <option value="TRANSFER_BANK">Transfer Bank (Virtual Account Sandbox)</option>
                    <option value="E_WALLET">E-Wallet Sandbox</option>
                  </select>
                </div>

                <div className="border border-dashed border-slate-300 rounded-xl p-3.5 bg-white text-center space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700 uppercase">
                    {sandboxMethod === "QRIS"
                      ? "QRIS Sandbox Preview"
                      : sandboxMethod === "TRANSFER_BANK"
                      ? "Nomor Virtual Account Sandbox"
                      : "Akun E-Wallet Sandbox"}
                  </p>
                  <p className="font-mono text-sm font-extrabold text-[#143628] tracking-wide">
                    {activeSandboxOrder.sandboxRef || "SBX-PAYMENT-READY"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Simulasi aman tanpa dana sungguhan. Klik tombol di bawah untuk menguji status LUNAS atau GAGAL.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={processingSandboxPay}
                    onClick={() => handleConfirmSandboxPayment(true)}
                    className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Simulasi Gagal
                  </button>
                  <button
                    type="button"
                    disabled={processingSandboxPay}
                    onClick={() => handleConfirmSandboxPayment(false)}
                    className="flex-1 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {processingSandboxPay
                      ? "Memverifikasi..."
                      : "Simulasi Bayar Lunas (Sandbox)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDialog>

      {/* Modal Tambah / Edit Menu Khusus Pemilik Restoran */}
      {isOwner && (
        <ModalDialog
          isOpen={isMenuModalOpen}
          onClose={() => setIsMenuModalOpen(false)}
          titleId={`${baseId}-owner-menu-title`}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h2 id={`${baseId}-owner-menu-title`} className="font-bold text-slate-900 text-sm sm:text-base">
                {editingMenu ? `Edit Menu: ${editingMenu.name}` : "Tambah Menu untuk Dijual"}
              </h2>
              <button
                type="button"
                onClick={() => setIsMenuModalOpen(false)}
                className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleSubmitMenu} className="space-y-3.5">
              <div>
                <label htmlFor={`${baseId}-owner-menu-name`} className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Menu <span className="text-rose-700">*</span>
                </label>
                <input
                  id={`${baseId}-owner-menu-name`}
                  type="text"
                  required
                  maxLength={100}
                  placeholder="cth: Nasi Goreng Kampung / Es Teh Manis"
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none focus:border-[#143628]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`${baseId}-owner-menu-cat`} className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    id={`${baseId}-owner-menu-cat`}
                    value={menuCategory}
                    onChange={(e) => setMenuCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 bg-white outline-none focus:border-[#143628]"
                  >
                    <option value="MAKANAN">Makanan Berat</option>
                    <option value="MINUMAN">Minuman</option>
                    <option value="CAMILAN">Camilan / Snack</option>
                    <option value="PAKET">Paket Hemat</option>
                    <option value="LAINNYA">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label htmlFor={`${baseId}-owner-menu-price`} className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga Jual / Porsi (Rp) <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id={`${baseId}-owner-menu-price`}
                    type="number"
                    required
                    min={1}
                    max={100000000}
                    placeholder="cth: 22000"
                    value={menuSellingPrice}
                    onChange={(e) => setMenuSellingPrice(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor={`${baseId}-owner-menu-exp`} className="block text-xs font-semibold text-slate-700 mb-1">
                    Modal / Pengeluaran (Rp)
                  </label>
                  <input
                    id={`${baseId}-owner-menu-exp`}
                    type="number"
                    min={0}
                    max={1000000000}
                    placeholder="0"
                    value={menuExpenseAmount}
                    onChange={(e) => setMenuExpenseAmount(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-owner-menu-portions`} className="block text-xs font-semibold text-slate-700 mb-1">
                    Porsi Batch
                  </label>
                  <input
                    id={`${baseId}-owner-menu-portions`}
                    type="number"
                    min={1}
                    max={100000}
                    value={menuPortionProduced}
                    onChange={(e) => setMenuPortionProduced(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-owner-menu-stock`} className="block text-xs font-semibold text-slate-700 mb-1">
                    Stok Tersedia (Porsi)
                  </label>
                  <input
                    id={`${baseId}-owner-menu-stock`}
                    type="number"
                    min={0}
                    max={100000}
                    value={menuStock}
                    onChange={(e) => setMenuStock(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`${baseId}-owner-menu-notes`} className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Menu <span className="text-slate-500 font-normal">(Ditampilkan ke pembeli)</span>
                </label>
                <textarea
                  id={`${baseId}-owner-menu-notes`}
                  rows={2}
                  maxLength={250}
                  placeholder="cth: Dimasak dengan bumbu rempah pilihan, telur mata sapi, dan kerupuk."
                  value={menuNotes}
                  onChange={(e) => setMenuNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsMenuModalOpen(false)}
                  className="flex-1 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingMenu}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#143628] hover:bg-[#0e271d] rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  {submittingMenu
                    ? "Menyimpan..."
                    : editingMenu
                    ? "Simpan Perubahan"
                    : "Terbitkan ke Etalase"}
                </button>
              </div>
            </form>
          </div>
        </ModalDialog>
      )}

      {isOwner && (
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          title="Hapus Menu dari Etalase?"
          description={`Menu "${deleteTarget?.name}" akan dihapus permanen dari etalase publik dan laporan keuangan restoran Anda.`}
          confirmText="Hapus Menu"
          isDanger
          isLoading={submittingMenu}
          onConfirm={handleConfirmDeleteMenu}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
