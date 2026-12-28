"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import RestaurantMenuModal from "@/components/RestaurantMenuModal";
import { sanitizePlainText } from "@/lib/security-validators";
import { deleteRestaurantMenuAction } from "@/app/restoran/menu-actions";
import {
  confirmSandboxMenuPaymentAction,
  placeMenuOrderAction,
  type SandboxPaymentMethod,
} from "@/app/menu/actions";
import {
  MENU_CATEGORY_LABELS,
  type MenuPricingModeType,
  type PublicRestaurantMenuItem,
  type RestaurantIngredientItem,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";
import type {
  MenuSortOption,
  PublicMenuClientProps,
  SandboxOrderModalData,
} from "./public-menu/types";
import { usePublicMenuCart } from "./public-menu/usePublicMenuCart";
import PublicMenuHeaderBanner from "./public-menu/PublicMenuHeaderBanner";
import PublicMenuCatalogSection from "./public-menu/PublicMenuCatalogSection";
import PublicMenuCartSidebar from "./public-menu/PublicMenuCartSidebar";
import PublicMenuModals from "./public-menu/PublicMenuModals";

export default function PublicMenuClient({
  restaurant,
  menus,
  allRestaurants = [],
  isLoggedIn = false,
  defaultCustomerName = "",
  isOwner = false,
  ownerMenus = [],
  ownerIngredients = [],
  ownerIngredientUsages = [],
  isRestaurantUser = false,
  restaurantBalance = 0,
}: PublicMenuClientProps) {
  const router = useRouter();
  const baseId = useId();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<MenuSortOption>("POPULAR");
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

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [activeSandboxOrder, setActiveSandboxOrder] =
    useState<SandboxOrderModalData | null>(null);
  const [activeSandboxToken, setActiveSandboxToken] = useState<string>("");
  const [sandboxMethod, setSandboxMethod] = useState<SandboxPaymentMethod>("QRIS");
  const [processingSandboxPay, setProcessingSandboxPay] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [submittingMenu, setSubmittingMenu] = useState(false);
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RestaurantMenuItem | null>(null);
  const [modalPricingMode, setModalPricingMode] =
    useState<MenuPricingModeType>("BELUM_BIASA");
  const [preselectedIngredient, setPreselectedIngredient] =
    useState<RestaurantIngredientItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<PublicRestaurantMenuItem | null>(null);

  const {
    cart,
    customQtyMap,
    setCustomQtyMap,
    updateCartAndPersist,
    addToCart,
    buyAllMenuStock,
    updateQuantity,
    totalPortions,
    totalAmount,
    formattedOrderText,
  } = usePublicMenuCart({
    restaurantUsername: restaurant.username,
    restaurantName: restaurant.name,
    menus,
    customerName,
    tableOrNote,
    onNotify: setFeedback,
  });

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const openCreateMenuModal = (
    defaultMode: MenuPricingModeType = "BELUM_BIASA"
  ) => {
    if (ownerIngredients.filter((i) => i.remainingQty > 0).length === 0) {
      setFeedback({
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

  const openEditMenuModal = (publicMenu: PublicRestaurantMenuItem) => {
    const full = ownerMenus.find((m) => m.id === publicMenu.id);
    setEditingMenu(
      full || {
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
      }
    );
    setPreselectedIngredient(null);
    setIsMenuModalOpen(true);
  };

  const handleConfirmDeleteMenu = async () => {
    if (!isOwner || !deleteTarget) return;
    setSubmittingMenu(true);
    const res = await deleteRestaurantMenuAction(deleteTarget.id);
    setSubmittingMenu(false);
    setDeleteTarget(null);
    setFeedback({ type: res.success ? "success" : "error", text: res.message });
    if (res.success) router.refresh();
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
      items: cart.map((item) => ({
        menuId: item.menu.id,
        quantity: item.quantity,
      })),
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
    } else {
      setFeedback({ type: "error", text: res.message });
    }
    router.refresh();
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
              paymentMethod:
                (res.paymentMethod as SandboxPaymentMethod) || sandboxMethod,
              sandboxRef: res.sandboxRef || prev.sandboxRef,
              paidAt: res.paidAt || new Date().toISOString(),
            }
          : null
      );
      setFeedback({ type: "success", text: res.message });
    } else {
      if (res.paymentFailed) {
        setActiveSandboxOrder((prev) =>
          prev ? { ...prev, paymentStatus: "GAGAL" } : null
        );
      }
      setFeedback({ type: "error", text: res.message });
    }
    router.refresh();
  };

  const filteredMenus = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return menus
      .filter((m) => {
        if (selectedCategory !== "ALL" && m.category !== selectedCategory)
          return false;
        if (!q) return true;
        const catLabel = (
          MENU_CATEGORY_LABELS[m.category] || m.category
        ).toLowerCase();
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
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col">
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] ${
              feedback.type === "success"
                ? "bg-[#143628] text-white"
                : "bg-rose-700 text-white"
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

        <PublicMenuHeaderBanner
          baseId={baseId}
          restaurant={restaurant}
          allRestaurants={allRestaurants}
          menuCount={menus.length}
          isLoggedIn={isLoggedIn}
          isOwner={isOwner}
          currentBalance={currentBalance}
          ownerMenus={ownerMenus}
          ownerIngredients={ownerIngredients}
          ownerIngredientUsages={ownerIngredientUsages}
          onSwitchRestaurant={(username) =>
            router.push(`/menu/${encodeURIComponent(username)}`)
          }
          onCreateMenu={() => openCreateMenuModal()}
          onCreateMenuFromIngredient={openCreateMenuFromIngredient}
          onNotify={setFeedback}
        />

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <PublicMenuCatalogSection
            baseId={baseId}
            restaurantName={restaurant.name}
            totalMenuCount={menus.length}
            filteredMenus={filteredMenus}
            cart={cart}
            isOwner={isOwner}
            ownerIngredientUsages={ownerIngredientUsages}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            sortBy={sortBy}
            onSortChange={setSortBy}
            customQtyMap={customQtyMap}
            onCustomQtyChange={(menuId, value) =>
              setCustomQtyMap((prev) => ({ ...prev, [menuId]: value }))
            }
            onAddToCart={addToCart}
            onBuyAllStock={buyAllMenuStock}
            onCreateMenu={() => openCreateMenuModal()}
            onEditMenu={openEditMenuModal}
            onDeleteMenu={setDeleteTarget}
          />

          <PublicMenuCartSidebar
            baseId={baseId}
            cart={cart}
            totalPortions={totalPortions}
            totalAmount={totalAmount}
            customerName={customerName}
            onCustomerNameChange={setCustomerName}
            tableOrNote={tableOrNote}
            onTableOrNoteChange={setTableOrNote}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            isRestaurantUser={isRestaurantUser}
            isOwner={isOwner}
            currentBalance={currentBalance}
            submittingOrder={submittingOrder}
            onUpdateQuantity={updateQuantity}
            onResetCart={() => updateCartAndPersist([])}
            onPlaceOrder={handlePlaceOrderAndOpenSandbox}
            onOpenSlip={() => setIsSlipOpen(true)}
          />
        </div>
      </main>

      <PublicMenuModals
        baseId={baseId}
        restaurantName={restaurant.name}
        isLoggedIn={isLoggedIn}
        isOwner={isOwner}
        isSlipOpen={isSlipOpen}
        onCloseSlip={() => setIsSlipOpen(false)}
        formattedOrderText={formattedOrderText}
        copied={copied}
        onCopyOrder={handleCopyOrder}
        activeSandboxOrder={activeSandboxOrder}
        onCloseSandboxOrder={() => setActiveSandboxOrder(null)}
        sandboxMethod={sandboxMethod}
        onSandboxMethodChange={setSandboxMethod}
        processingSandboxPay={processingSandboxPay}
        onConfirmSandboxPayment={handleConfirmSandboxPayment}
      />

      {isOwner && (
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
          ingredients={ownerIngredients}
          onNotify={setFeedback}
        />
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
