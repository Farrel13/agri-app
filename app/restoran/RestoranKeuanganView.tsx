"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteExpenseAction } from "@/app/actions/expense";
import ConfirmDialog from "@/components/ConfirmDialog";
import RestaurantIngredientSection from "@/components/RestaurantIngredientSection";
import RestaurantMenuModal from "@/components/RestaurantMenuModal";
import type {
  MenuPricingModeType,
  RestaurantExpenseItem,
  RestaurantIngredientItem,
  RestaurantMenuItem,
  RestaurantMenuSaleItem,
  RestaurantSelfConsumptionItem,
} from "@/lib/restaurant-finance";
import {
  deleteMenuSaleAction,
  deleteRestaurantMenuAction,
  deleteSelfConsumptionAction,
} from "./menu-actions";
import {
  computeAllMenusTotals,
  computeEffectiveBalance,
  computeFilteredFinancial,
} from "./_keuangan/calculations";
import type {
  KeuanganTimeFilter,
  NotifyPayload,
  RestoranKeuanganViewProps,
} from "./_keuangan/types";
import AddExpenseModal from "./_components/keuangan/AddExpenseModal";
import CashflowHistorySection from "./_components/keuangan/CashflowHistorySection";
import KeuanganSummaryCards from "./_components/keuangan/KeuanganSummaryCards";
import MenuMetricsSection from "./_components/keuangan/MenuMetricsSection";
import RecordSaleModal from "./_components/keuangan/RecordSaleModal";
import SelfConsumptionModal from "./_components/keuangan/SelfConsumptionModal";

export default function RestoranKeuanganView({
  menus,
  menuSales,
  selfConsumptions = [],
  balanceMenuOrders = [],
  balanceSummary,
  hubOrders,
  expenses,
  ingredients = [],
  menuIngredientUsages = [],
  onNotify,
}: RestoranKeuanganViewProps) {
  const router = useRouter();

  const [timeFilter, setTimeFilter] = useState<KeuanganTimeFilter>("SEMUA");
  const [localMsg, setLocalMsg] = useState<NotifyPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal Tambah / Edit Menu Restoran (via RestaurantMenuModal)
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RestaurantMenuItem | null>(null);
  const [modalPricingMode, setModalPricingMode] = useState<MenuPricingModeType>("BELUM_BIASA");
  const [preselectedIngredient, setPreselectedIngredient] =
    useState<RestaurantIngredientItem | null>(null);

  // Modal Catat Penjualan Menu, Konsumsi Sendiri, & Pengeluaran Operasional
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleTargetMenu, setSaleTargetMenu] = useState<RestaurantMenuItem | null>(null);
  const [isSelfConsumeModalOpen, setIsSelfConsumeModalOpen] = useState(false);
  const [selfConsumeTargetMenu, setSelfConsumeTargetMenu] = useState<RestaurantMenuItem | null>(null);
  const [isAddingExpense, setIsAddingExpense] = useState(false);

  // Dialog Konfirmasi Hapus
  const [deleteMenuTarget, setDeleteMenuTarget] = useState<RestaurantMenuItem | null>(null);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<RestaurantExpenseItem | null>(null);
  const [deleteSaleTarget, setDeleteSaleTarget] = useState<RestaurantMenuSaleItem | null>(null);
  const [deleteConsumptionTarget, setDeleteConsumptionTarget] =
    useState<RestaurantSelfConsumptionItem | null>(null);

  const notify = (payload: NotifyPayload) => {
    if (onNotify) {
      onNotify(payload);
    } else {
      setLocalMsg(payload);
    }
  };

  useEffect(() => {
    if (!localMsg) return;
    const t = setTimeout(() => setLocalMsg(null), 5000);
    return () => clearTimeout(t);
  }, [localMsg]);

  const filteredFinancial = useMemo(
    () =>
      computeFilteredFinancial({
        menuSales,
        selfConsumptions,
        balanceMenuOrders,
        menus,
        hubOrders,
        expenses,
        ingredients,
        timeFilter,
      }),
    [menuSales, selfConsumptions, balanceMenuOrders, menus, hubOrders, expenses, ingredients, timeFilter]
  );

  const effectiveBalance = useMemo(
    () =>
      computeEffectiveBalance({
        balanceSummary,
        menuSales,
        selfConsumptions,
      }),
    [balanceSummary, menuSales, selfConsumptions]
  );

  const allMenusTotals = useMemo(() => computeAllMenusTotals(menus), [menus]);

  const openCreateMenuFromIngredient = (ing: RestaurantIngredientItem) => {
    setEditingMenu(null);
    setModalPricingMode("BELUM_BIASA");
    setPreselectedIngredient(ing);
    setIsMenuModalOpen(true);
  };

  const openCreateMenuModal = (defaultMode: MenuPricingModeType = "BELUM_BIASA") => {
    if (ingredients.filter((i) => i.remainingQty > 0).length === 0) {
      notify({
        type: "error",
        text: "Bahan untuk menu tidak ada! Selesaikan pesanan bahan dari Hub atau tambah stok bahan terlebih dahulu.",
      });
    }
    setEditingMenu(null);
    setPreselectedIngredient(null);
    setModalPricingMode(defaultMode);
    setIsMenuModalOpen(true);
  };

  const openEditMenuModal = (menu: RestaurantMenuItem) => {
    setPreselectedIngredient(null);
    setEditingMenu(menu);
    setModalPricingMode(menu.pricingMode);
    setIsMenuModalOpen(true);
  };

  const openSaleModalForMenu = (menu?: RestaurantMenuItem) => {
    setSaleTargetMenu(menu || menus[0] || null);
    setIsSaleModalOpen(true);
  };

  const openSelfConsumeModalForMenu = (menu?: RestaurantMenuItem) => {
    setSelfConsumeTargetMenu(menu || menus.find((m) => m.stock > 0) || menus[0] || null);
    setIsSelfConsumeModalOpen(true);
  };

  const handleConfirmDeleteMenu = async () => {
    if (!deleteMenuTarget) return;
    setSubmitting(true);
    const res = await deleteRestaurantMenuAction(deleteMenuTarget.id);
    setSubmitting(false);
    setDeleteMenuTarget(null);
    if (res.success) {
      notify({ type: "success", text: res.message });
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const handleConfirmDeleteExpense = async () => {
    if (!deleteExpenseTarget) return;
    setSubmitting(true);
    const res = await deleteExpenseAction(deleteExpenseTarget.id);
    setSubmitting(false);
    setDeleteExpenseTarget(null);
    if (res.success) {
      notify({ type: "success", text: res.message });
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const handleConfirmDeleteSale = async () => {
    if (!deleteSaleTarget) return;
    setSubmitting(true);
    const res = await deleteMenuSaleAction(deleteSaleTarget.id);
    setSubmitting(false);
    setDeleteSaleTarget(null);
    if (res.success) {
      notify({ type: "success", text: res.message });
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const handleConfirmDeleteConsumption = async () => {
    if (!deleteConsumptionTarget) return;
    setSubmitting(true);
    const res = await deleteSelfConsumptionAction(deleteConsumptionTarget.id);
    setSubmitting(false);
    setDeleteConsumptionTarget(null);
    if (res.success) {
      notify({ type: "success", text: res.message });
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback lokal jika komponen dipakai standalone di /restoran/keuangan */}
      {localMsg && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] ${
            localMsg.type === "success" ? "bg-[#143628] text-white" : "bg-rose-700 text-white"
          }`}
        >
          <span className="flex-1">{localMsg.text}</span>
          <button
            type="button"
            onClick={() => setLocalMsg(null)}
            className="opacity-85 hover:opacity-100 font-bold cursor-pointer"
            aria-label="Tutup pesan"
          >
            ✕
          </button>
        </div>
      )}

      <KeuanganSummaryCards
        timeFilter={timeFilter}
        onTimeFilterChange={setTimeFilter}
        hasMenus={menus.length > 0}
        filteredFinancial={filteredFinancial}
        effectiveBalance={effectiveBalance}
        onOpenCreateMenu={openCreateMenuModal}
        onOpenSaleModal={() => openSaleModalForMenu()}
        onOpenSelfConsumeModal={() => openSelfConsumeModalForMenu()}
        onOpenAddExpense={() => setIsAddingExpense(true)}
      />

      <RestaurantIngredientSection
        ingredients={ingredients}
        usages={menuIngredientUsages}
        menus={menus}
        onCreateMenuFromIngredient={openCreateMenuFromIngredient}
        onNotify={notify}
      />

      <MenuMetricsSection
        menus={menus}
        allMenusTotals={allMenusTotals}
        onOpenCreateMenu={openCreateMenuModal}
        onOpenSaleModal={openSaleModalForMenu}
        onOpenSelfConsumeModal={openSelfConsumeModalForMenu}
        onEditMenu={openEditMenuModal}
        onDeleteMenu={setDeleteMenuTarget}
      />

      <CashflowHistorySection
        filteredFinancial={filteredFinancial}
        hasMenus={menus.length > 0}
        onOpenSaleModal={() => openSaleModalForMenu()}
        onOpenAddExpense={() => setIsAddingExpense(true)}
        onOpenSelfConsumeModal={() => openSelfConsumeModalForMenu()}
        onDeleteSale={setDeleteSaleTarget}
        onDeleteExpense={setDeleteExpenseTarget}
        onDeleteConsumption={setDeleteConsumptionTarget}
      />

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
        ingredients={ingredients}
        onNotify={notify}
      />

      <RecordSaleModal
        isOpen={isSaleModalOpen}
        initialMenu={saleTargetMenu}
        menus={menus}
        onClose={() => setIsSaleModalOpen(false)}
        onNotify={notify}
        onSuccess={() => router.refresh()}
      />

      <SelfConsumptionModal
        isOpen={isSelfConsumeModalOpen}
        initialMenu={selfConsumeTargetMenu}
        menus={menus}
        availableBalance={effectiveBalance.availableBalance}
        onClose={() => setIsSelfConsumeModalOpen(false)}
        onNotify={notify}
        onSuccess={() => router.refresh()}
      />

      <AddExpenseModal
        isOpen={isAddingExpense}
        onClose={() => setIsAddingExpense(false)}
        onNotify={notify}
        onSuccess={() => router.refresh()}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteMenuTarget)}
        title="Hapus Menu Restoran?"
        description={`Menu "${deleteMenuTarget?.name}" beserta riwayat hitungannya akan dihapus dari laporan keuangan restoran.`}
        confirmText="Hapus Menu"
        isDanger
        isLoading={submitting}
        onConfirm={handleConfirmDeleteMenu}
        onCancel={() => setDeleteMenuTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteExpenseTarget)}
        title="Hapus Catatan Pengeluaran?"
        description={`Pengeluaran "${deleteExpenseTarget?.title}" sebesar Rp ${(
          deleteExpenseTarget?.amount || 0
        ).toLocaleString("id-ID")} akan dihapus.`}
        confirmText="Hapus Pengeluaran"
        isDanger
        isLoading={submitting}
        onConfirm={handleConfirmDeleteExpense}
        onCancel={() => setDeleteExpenseTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteSaleTarget)}
        title="Hapus Riwayat Penjualan Menu?"
        description={`Catatan penjualan ${deleteSaleTarget?.portionsSold} porsi "${deleteSaleTarget?.menuName}" (Rp ${(
          deleteSaleTarget?.totalRevenue || 0
        ).toLocaleString("id-ID")}) akan dihapus.`}
        confirmText="Hapus Penjualan"
        isDanger
        isLoading={submitting}
        onConfirm={handleConfirmDeleteSale}
        onCancel={() => setDeleteSaleTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteConsumptionTarget)}
        title="Hapus Catatan Konsumsi Sendiri?"
        description={`Catatan konsumsi ${deleteConsumptionTarget?.portions} porsi "${deleteConsumptionTarget?.menuName}" (Rp ${(
          deleteConsumptionTarget?.totalAmount || 0
        ).toLocaleString("id-ID")}) akan dihapus dan saldo serta stok porsi akan dikembalikan.`}
        confirmText="Hapus Konsumsi"
        isDanger
        isLoading={submitting}
        onConfirm={handleConfirmDeleteConsumption}
        onCancel={() => setDeleteConsumptionTarget(null)}
      />
    </div>
  );
}
