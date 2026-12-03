"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addExpenseAction, deleteExpenseAction } from "@/app/actions/expense";
import AiPricingAdvisorBox from "@/components/AiPricingAdvisorBox";
import ConfirmDialog from "@/components/ConfirmDialog";
import RestaurantIngredientSection from "@/components/RestaurantIngredientSection";
import {
  calculateMenuMetrics,
  MENU_CATEGORY_LABELS,
  type BuyerMenuOrderView,
  type MenuExpenseDetails,
  type MenuIngredientInput,
  type MenuPricingModeType,
  type RestaurantBalanceSummary,
  type RestaurantExpenseItem,
  type RestaurantHubOrderItem,
  type RestaurantIngredientItem,
  type RestaurantMenuIngredientUsageItem,
  type RestaurantMenuItem,
  type RestaurantMenuSaleItem,
  type RestaurantSelfConsumptionItem,
} from "@/lib/restaurant-finance";
import {
  createRestaurantMenuAction,
  deleteMenuSaleAction,
  deleteRestaurantMenuAction,
  deleteSelfConsumptionAction,
  recordMenuSaleAction,
  recordSelfConsumptionAction,
  updateRestaurantMenuAction,
} from "./menu-actions";

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  titleId: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

function ModalDialog({
  isOpen,
  onClose,
  titleId,
  maxWidthClass = "max-w-lg",
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
      }}
      className={`m-auto bg-white rounded-2xl border border-slate-200 shadow-xl w-[calc(100%-2rem)] ${maxWidthClass} max-h-[90vh] overflow-y-auto overscroll-contain p-5 backdrop:bg-black/40 backdrop:backdrop-blur-[2px] fixed inset-0`}
    >
      {children}
    </dialog>
  );
}

interface RestoranKeuanganViewProps {
  menus: RestaurantMenuItem[];
  menuSales: RestaurantMenuSaleItem[];
  selfConsumptions?: RestaurantSelfConsumptionItem[];
  balanceMenuOrders?: BuyerMenuOrderView[];
  balanceSummary?: RestaurantBalanceSummary;
  hubOrders: RestaurantHubOrderItem[];
  expenses: RestaurantExpenseItem[];
  ingredients?: RestaurantIngredientItem[];
  menuIngredientUsages?: RestaurantMenuIngredientUsageItem[];
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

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
  const baseId = useId();

  const [timeFilter, setTimeFilter] = useState<"SEMUA" | "BULAN_INI" | "HARI_INI">("SEMUA");
  const [localMsg, setLocalMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // Modal Tambah / Edit Menu Restoran
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RestaurantMenuItem | null>(null);
  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState("MAKANAN");
  const [yieldUnit, setYieldUnit] = useState<"porsi" | "pcs" | "potong">("porsi");
  const [pricingMode, setPricingMode] = useState<MenuPricingModeType>("BELUM_BIASA");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [unitCostInput, setUnitCostInput] = useState("");
  const [portionProduced, setPortionProduced] = useState("1");
  const [targetMarginPercent, setTargetMarginPercent] = useState("30");
  const [sellingPrice, setSellingPrice] = useState("");
  const [menuStock, setMenuStock] = useState("10");
  const [initialSoldCount, setInitialSoldCount] = useState("0");
  const [menuNotes, setMenuNotes] = useState("");
  const [selectedIngredients, setSelectedIngredients] = useState<
    Array<{ ingredientId: string; quantityUsed: string }>
  >([]);

  // Rincian belanja bahan per menu (kalkulator bantu untuk BELUM_BIASA)
  const [showExpenseBreakdown, setShowExpenseBreakdown] = useState(false);
  const [mainIngredientCost, setMainIngredientCost] = useState("");
  const [spiceCost, setSpiceCost] = useState("");
  const [gasOilCost, setGasOilCost] = useState("");
  const [packagingCost, setPackagingCost] = useState("");
  const [laborOtherCost, setLaborOtherCost] = useState("");

  // Modal Catat Penjualan Menu
  const [saleTargetMenu, setSaleTargetMenu] = useState<RestaurantMenuItem | null>(null);
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleMenuId, setSaleMenuId] = useState("");
  const [salePortions, setSalePortions] = useState("1");
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saleNotes, setSaleNotes] = useState("");

  // Modal Catat Konsumsi Sendiri (Dari Saldo Pendapatan)
  const [isSelfConsumeModalOpen, setIsSelfConsumeModalOpen] = useState(false);
  const [selfConsumeMenuId, setSelfConsumeMenuId] = useState("");
  const [selfConsumePortions, setSelfConsumePortions] = useState("1");
  const [selfConsumeDate, setSelfConsumeDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selfConsumeNotes, setSelfConsumeNotes] = useState("");

  // Modal Catat Pengeluaran Operasional
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseCost, setExpenseCost] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("BAHAN_DAPUR");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");

  // Dialog Konfirmasi Hapus
  const [deleteMenuTarget, setDeleteMenuTarget] = useState<RestaurantMenuItem | null>(null);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<RestaurantExpenseItem | null>(null);
  const [deleteSaleTarget, setDeleteSaleTarget] = useState<RestaurantMenuSaleItem | null>(null);
  const [deleteConsumptionTarget, setDeleteConsumptionTarget] =
    useState<RestaurantSelfConsumptionItem | null>(null);

  const notify = (payload: { type: "success" | "error"; text: string }) => {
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

  // Filter data keuangan berdasarkan periode waktu (Semua Waktu / Bulan Ini / Hari Ini)
  const filteredFinancial = useMemo(() => {
    const now = new Date();
    const isSameDay = (d: Date) =>
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();

    const isSameMonth = (d: Date) =>
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

    const datePasses = (dateInput: string) => {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return true;
      if (timeFilter === "HARI_INI") return isSameDay(d);
      if (timeFilter === "BULAN_INI") return isSameMonth(d);
      return true;
    };

    const sales = menuSales.filter((s) => datePasses(s.soldAt));
    const periodConsumptions = selfConsumptions.filter((c) => datePasses(c.consumedAt));
    const periodBalanceMenuOrders = balanceMenuOrders.filter((o) =>
      datePasses(o.paidAt || o.createdAt)
    );
    const periodMenus = menus.filter((m) => datePasses(m.createdAt));
    const orders = hubOrders.filter((o) => datePasses(o.createdAt));
    const manualExpenses = expenses.filter((e) => datePasses(e.date));

    const totalRevenue = sales.reduce((sum, s) => sum + s.totalRevenue, 0);
    const totalSoldPortions = sales.reduce((sum, s) => sum + s.portionsSold, 0);
    const totalSelfConsumptionAmount = periodConsumptions.reduce((sum, c) => sum + c.totalAmount, 0);
    const totalSelfConsumptionPortions = periodConsumptions.reduce((sum, c) => sum + c.portions, 0);
    const totalExternalMenuOrderAmount = periodBalanceMenuOrders.reduce(
      (sum, o) => sum + o.totalAmount,
      0
    );
    const totalMenuExpense = periodMenus.reduce((sum, m) => sum + m.expenseAmount, 0);
    const totalHubOrderExpense = orders.reduce((sum, o) => sum + o.finalAmount, 0);
    const totalManualExpense = manualExpenses.reduce((sum, e) => sum + e.amount, 0);

    const totalExpense = totalMenuExpense + totalHubOrderExpense + totalManualExpense;
    const netProfit = totalRevenue - totalExpense;
    const profitMarginPercent =
      totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;

    return {
      sales,
      periodConsumptions,
      periodBalanceMenuOrders,
      periodMenus,
      orders,
      manualExpenses,
      totalRevenue,
      totalSoldPortions,
      totalSelfConsumptionAmount,
      totalSelfConsumptionPortions,
      totalExternalMenuOrderAmount,
      totalMenuExpense,
      totalHubOrderExpense,
      totalManualExpense,
      totalExpense,
      netProfit,
      profitMarginPercent,
    };
  }, [menuSales, selfConsumptions, balanceMenuOrders, menus, hubOrders, expenses, timeFilter]);

  const effectiveBalance = useMemo<RestaurantBalanceSummary>(() => {
    if (balanceSummary) return balanceSummary;
    const totalMenuSalesRevenue = menuSales.reduce((sum, s) => sum + s.totalRevenue, 0);
    const totalSelfConsumption = selfConsumptions.reduce((sum, c) => sum + c.totalAmount, 0);
    return {
      totalMenuSalesRevenue,
      totalSelfConsumption,
      totalHubOrderPaidByBalance: 0,
      totalExternalMenuOrderPaidByBalance: 0,
      totalBalanceUsed: totalSelfConsumption,
      availableBalance: Math.max(0, totalMenuSalesRevenue - totalSelfConsumption),
    };
  }, [balanceSummary, menuSales, selfConsumptions]);

  // Hitungan agregat seluruh menu (Pengeluaran Menu -> Pendapatan Menu)
  const allMenusTotals = useMemo(() => {
    let totalMenuExpense = 0;
    let totalActualRevenue = 0;
    let totalProjectedRevenue = 0;
    let totalSoldPortions = 0;

    for (const m of menus) {
      const calc = calculateMenuMetrics({
        expenseAmount: m.expenseAmount,
        sellingPrice: m.sellingPrice,
        portionProduced: m.portionProduced,
        soldCount: m.soldCount,
      });
      totalMenuExpense += m.expenseAmount;
      totalActualRevenue += calc.actualRevenue;
      totalProjectedRevenue += calc.projectedRevenue;
      totalSoldPortions += m.soldCount;
    }

    const totalActualNet = totalActualRevenue - totalMenuExpense;
    const totalActualRoi =
      totalMenuExpense > 0
        ? Math.round((totalActualNet / totalMenuExpense) * 1000) / 10
        : 0;
    const totalProjectedNet = totalProjectedRevenue - totalMenuExpense;

    return {
      totalMenuExpense,
      totalActualRevenue,
      totalProjectedRevenue,
      totalSoldPortions,
      totalActualNet,
      totalActualRoi,
      totalProjectedNet,
    };
  }, [menus]);

  // Kalkulasi rincian belanja menu di dalam modal
  const breakdownSum = useMemo(() => {
    return (
      Math.max(0, Number(mainIngredientCost) || 0) +
      Math.max(0, Number(spiceCost) || 0) +
      Math.max(0, Number(gasOilCost) || 0) +
      Math.max(0, Number(packagingCost) || 0) +
      Math.max(0, Number(laborOtherCost) || 0)
    );
  }, [mainIngredientCost, spiceCost, gasOilCost, packagingCost, laborOtherCost]);

  const availableIngredients = useMemo(
    () => ingredients.filter((i) => i.remainingQty > 0),
    [ingredients]
  );

  const selectedIngredientsDetail = useMemo(() => {
    return selectedIngredients
      .map((row) => {
        const ing = ingredients.find((i) => i.id === row.ingredientId);
        const qty = Math.max(0, Number(row.quantityUsed) || 0);
        const totalCost = ing ? Math.round(qty * ing.costPerUnit) : 0;
        const isOverStock = ing ? qty > ing.remainingQty : false;
        return {
          ingredientId: row.ingredientId,
          ingredient: ing || null,
          name: ing?.name || "Bahan",
          unit: ing?.unit || "unit",
          unitCost: ing?.costPerUnit || 0,
          remainingQty: ing?.remainingQty || 0,
          quantityUsed: qty,
          totalCost,
          isOverStock,
        };
      })
      .filter((item) => item.ingredient !== null);
  }, [selectedIngredients, ingredients]);

  const selectedIngredientTotalCost = useMemo(
    () => selectedIngredientsDetail.reduce((sum, item) => sum + item.totalCost, 0),
    [selectedIngredientsDetail]
  );

  const hasOverStockIngredient = useMemo(
    () => selectedIngredientsDetail.some((item) => item.isOverStock),
    [selectedIngredientsDetail]
  );

  // Live preview hitungan menu di dalam modal (Pengeluaran -> Pendapatan)
  const modalPreview = useMemo(() => {
    const rawExp = Math.max(0, Number(expenseAmount) || 0);
    const exp = Math.max(rawExp, selectedIngredientTotalCost);
    const sell = Math.max(0, Number(sellingPrice) || 0);
    const portions = Math.max(1, Number(portionProduced) || 1);
    const sold = editingMenu
      ? editingMenu.soldCount
      : Math.max(0, Number(initialSoldCount) || 0);
    const margin = Math.max(0, Number(targetMarginPercent) || 0);

    return {
      ...calculateMenuMetrics({
        expenseAmount: exp,
        sellingPrice: sell,
        portionProduced: portions,
        soldCount: sold,
        targetMarginPercent: margin,
      }),
      expenseInput: exp,
      sellingInput: sell,
      portionsInput: portions,
      soldInput: sold,
    };
  }, [
    expenseAmount,
    selectedIngredientTotalCost,
    sellingPrice,
    portionProduced,
    initialSoldCount,
    targetMarginPercent,
    editingMenu,
  ]);

  const resetMenuForm = () => {
    setEditingMenu(null);
    setMenuName("");
    setMenuCategory("MAKANAN");
    setYieldUnit("porsi");
    setPricingMode("BELUM_BIASA");
    setExpenseAmount("");
    setUnitCostInput("");
    setPortionProduced("1");
    setTargetMarginPercent("30");
    setSellingPrice("");
    setMenuStock("10");
    setInitialSoldCount("0");
    setMenuNotes("");
    setSelectedIngredients([]);
    setShowExpenseBreakdown(false);
    setMainIngredientCost("");
    setSpiceCost("");
    setGasOilCost("");
    setPackagingCost("");
    setLaborOtherCost("");
  };

  const syncIngredientCosts = (
    nextSelected: Array<{ ingredientId: string; quantityUsed: string }>,
    portionsStr = portionProduced
  ) => {
    let ingCostSum = 0;
    for (const row of nextSelected) {
      const ing = ingredients.find((i) => i.id === row.ingredientId);
      const qty = Math.max(0, Number(row.quantityUsed) || 0);
      if (ing && qty > 0) {
        ingCostSum += Math.round(qty * ing.costPerUnit);
      }
    }
    const extraNonMainCost =
      Math.max(0, Number(spiceCost) || 0) +
      Math.max(0, Number(gasOilCost) || 0) +
      Math.max(0, Number(packagingCost) || 0) +
      Math.max(0, Number(laborOtherCost) || 0);
    setMainIngredientCost(ingCostSum > 0 ? String(ingCostSum) : "");
    const nextTotalExp = ingCostSum + extraNonMainCost;
    setExpenseAmount(nextTotalExp > 0 ? String(nextTotalExp) : "");
    const portions = Math.max(1, Number(portionsStr) || 1);
    setUnitCostInput(nextTotalExp > 0 ? String(Math.round(nextTotalExp / portions)) : "");
  };

  const handleAddIngredientRow = () => {
    const unused = availableIngredients.find(
      (ing) => !selectedIngredients.some((s) => s.ingredientId === ing.id)
    );
    const target = unused || availableIngredients[0];
    if (!target) {
      notify({
        type: "error",
        text: "Belum ada stok bahan tersedia. Pesanan bahan Hub berstatus SELESAI otomatis masuk ke stok.",
      });
      return;
    }
    const defaultQty = target.remainingQty >= 1 ? "1" : String(target.remainingQty);
    const next = [...selectedIngredients, { ingredientId: target.id, quantityUsed: defaultQty }];
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const handleChangeIngredientRow = (
    idx: number,
    patch: Partial<{ ingredientId: string; quantityUsed: string }>
  ) => {
    const next = selectedIngredients.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const handleRemoveIngredientRow = (idx: number) => {
    const next = selectedIngredients.filter((_, i) => i !== idx);
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const openCreateMenuFromIngredient = (ing: RestaurantIngredientItem) => {
    resetMenuForm();
    setPricingMode("BELUM_BIASA");
    setYieldUnit("potong");
    setPortionProduced("10");
    setMenuStock("10");
    const defaultQty = ing.remainingQty >= 1 ? "1" : String(ing.remainingQty);
    const next = [{ ingredientId: ing.id, quantityUsed: defaultQty }];
    setSelectedIngredients(next);
    const ingCost = Math.round((Number(defaultQty) || 0) * ing.costPerUnit);
    setMainIngredientCost(ingCost > 0 ? String(ingCost) : "");
    setExpenseAmount(ingCost > 0 ? String(ingCost) : "");
    setUnitCostInput(ingCost > 0 ? String(Math.round(ingCost / 10)) : "");
    setIsMenuModalOpen(true);
  };

  const openCreateMenuModal = (defaultMode: MenuPricingModeType = "BELUM_BIASA") => {
    resetMenuForm();
    setPricingMode(defaultMode);
    setIsMenuModalOpen(true);
  };

  const openEditMenuModal = (menu: RestaurantMenuItem) => {
    setEditingMenu(menu);
    setMenuName(menu.name);
    setMenuCategory(menu.category);
    setYieldUnit(
      menu.yieldUnit === "pcs" || menu.yieldUnit === "potong" ? menu.yieldUnit : "porsi"
    );
    setPricingMode(menu.pricingMode);
    setExpenseAmount(String(menu.expenseAmount));
    setPortionProduced(String(menu.portionProduced));
    setSellingPrice(String(menu.sellingPrice));
    setMenuStock(String(menu.stock));
    setInitialSoldCount(String(menu.soldCount));
    setMenuNotes(menu.notes || "");
    setSelectedIngredients([]);

    const det = menu.expenseDetails || {};
    setMainIngredientCost(det.mainIngredientCost ? String(det.mainIngredientCost) : "");
    setSpiceCost(det.spiceCost ? String(det.spiceCost) : "");
    setGasOilCost(det.gasOilCost ? String(det.gasOilCost) : "");
    setPackagingCost(det.packagingCost ? String(det.packagingCost) : "");
    setLaborOtherCost(det.laborOtherCost ? String(det.laborOtherCost) : "");
    setTargetMarginPercent(
      det.targetMarginPercent !== undefined ? String(det.targetMarginPercent) : "30"
    );
    setUnitCostInput(
      det.unitCostInput
        ? String(det.unitCostInput)
        : menu.portionProduced > 0
        ? String(Math.round(menu.expenseAmount / menu.portionProduced))
        : String(menu.expenseAmount)
    );
    setShowExpenseBreakdown(false);
    setIsMenuModalOpen(true);
  };

  const handleUnitCostChange = (val: string) => {
    setUnitCostInput(val);
    const unitNum = Math.max(0, Number(val) || 0);
    const portions = Math.max(1, Number(portionProduced) || 1);
    setExpenseAmount(String(unitNum * portions));
  };

  const handlePortionProducedChange = (val: string) => {
    setPortionProduced(val);
    if (pricingMode === "BIASA_HITUNG" && unitCostInput !== "") {
      const unitNum = Math.max(0, Number(unitCostInput) || 0);
      const portions = Math.max(1, Number(val) || 1);
      setExpenseAmount(String(unitNum * portions));
    }
  };

  const handleTotalExpenseChange = (val: string) => {
    setExpenseAmount(val);
    const totalNum = Math.max(0, Number(val) || 0);
    const portions = Math.max(1, Number(portionProduced) || 1);
    setUnitCostInput(String(Math.round(totalNum / portions)));
  };

  const handleApplyBreakdown = () => {
    if (breakdownSum <= 0) {
      notify({ type: "error", text: "Isi minimal satu rincian biaya bahan menu terlebih dahulu." });
      return;
    }
    handleTotalExpenseChange(String(breakdownSum));
    setShowExpenseBreakdown(false);
  };

  const handleApplyRecommendedPrice = (marginOverride?: number) => {
    const margin = marginOverride ?? (Math.max(0, Number(targetMarginPercent) || 0));
    if (marginOverride !== undefined) {
      setTargetMarginPercent(String(marginOverride));
    }
    const costPerPortion = modalPreview.costPerPortion;
    if (costPerPortion <= 0) {
      notify({ type: "error", text: "Isi pengeluaran menu terlebih dahulu untuk menghitung harga jual." });
      return;
    }
    const suggested = Math.round(costPerPortion * (1 + margin / 100));
    setSellingPrice(String(suggested));
  };

  const handleSubmitMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMenu && hasOverStockIngredient) {
      notify({
        type: "error",
        text: "Jumlah bahan pokok yang dipakai melebihi sisa stok yang tersedia.",
      });
      return;
    }
    setSubmitting(true);

    const details: MenuExpenseDetails = {
      mainIngredientCost: Math.max(
        0,
        Number(mainIngredientCost) || 0,
        selectedIngredientTotalCost
      ),
      spiceCost: Math.max(0, Number(spiceCost) || 0),
      gasOilCost: Math.max(0, Number(gasOilCost) || 0),
      packagingCost: Math.max(0, Number(packagingCost) || 0),
      laborOtherCost: Math.max(0, Number(laborOtherCost) || 0),
      targetMarginPercent: Math.max(0, Number(targetMarginPercent) || 0),
      unitCostInput: Math.max(0, Number(unitCostInput) || 0),
    };

    const usedIngredients: MenuIngredientInput[] = !editingMenu
      ? selectedIngredientsDetail
          .filter((item) => item.quantityUsed > 0)
          .map((item) => ({
            ingredientId: item.ingredientId,
            quantityUsed: item.quantityUsed,
          }))
      : [];

    const finalExpenseAmount = Math.max(
      Number(expenseAmount) || 0,
      selectedIngredientTotalCost
    );

    const res = editingMenu
      ? await updateRestaurantMenuAction(editingMenu.id, {
          name: menuName,
          category: menuCategory,
          yieldUnit,
          pricingMode,
          expenseAmount: Number(expenseAmount) || 0,
          expenseDetails: details,
          portionProduced: Number(portionProduced) || 1,
          sellingPrice: Number(sellingPrice) || 0,
          stock: Math.max(0, Math.floor(Number(menuStock) || 0)),
          notes: menuNotes,
        })
      : await createRestaurantMenuAction({
          name: menuName,
          category: menuCategory,
          yieldUnit,
          pricingMode,
          expenseAmount: finalExpenseAmount,
          expenseDetails: details,
          portionProduced: Number(portionProduced) || 1,
          sellingPrice: Number(sellingPrice) || 0,
          stock: Math.max(0, Math.floor(Number(menuStock) || 0)),
          initialSoldCount: Number(initialSoldCount) || 0,
          notes: menuNotes,
          usedIngredients,
        });

    setSubmitting(false);
    if (res.success) {
      notify({ type: "success", text: res.message });
      setIsMenuModalOpen(false);
      resetMenuForm();
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const openSaleModalForMenu = (menu?: RestaurantMenuItem) => {
    const target = menu || menus[0] || null;
    setSaleTargetMenu(target);
    setSaleMenuId(target?.id || "");
    setSalePortions("1");
    setSaleDate(new Date().toISOString().slice(0, 10));
    setSaleNotes("");
    setIsSaleModalOpen(true);
  };

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleMenuId) return;
    setSubmitting(true);

    const res = await recordMenuSaleAction({
      menuId: saleMenuId,
      portionsSold: Number(salePortions) || 0,
      soldAt: saleDate,
      notes: saleNotes,
    });

    setSubmitting(false);
    if (res.success) {
      notify({ type: "success", text: res.message });
      setIsSaleModalOpen(false);
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const res = await addExpenseAction({
      title: expenseTitle,
      amount: Number(expenseCost) || 0,
      category: expenseCategory,
      date: expenseDate,
      notes: expenseNotes,
    });

    setSubmitting(false);
    if (res.success) {
      notify({ type: "success", text: res.message });
      setIsAddingExpense(false);
      setExpenseTitle("");
      setExpenseCost("");
      setExpenseNotes("");
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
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

  const openSelfConsumeModalForMenu = (menu?: RestaurantMenuItem) => {
    const target = menu || menus.find((m) => m.stock > 0) || menus[0] || null;
    setSelfConsumeMenuId(target?.id || "");
    setSelfConsumePortions("1");
    setSelfConsumeDate(new Date().toISOString().slice(0, 10));
    setSelfConsumeNotes("");
    setIsSelfConsumeModalOpen(true);
  };

  const handleRecordSelfConsumption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfConsumeMenuId) return;
    setSubmitting(true);

    const res = await recordSelfConsumptionAction({
      menuId: selfConsumeMenuId,
      portions: Number(selfConsumePortions) || 0,
      consumedAt: selfConsumeDate,
      notes: selfConsumeNotes,
    });

    setSubmitting(false);
    if (res.success) {
      notify({ type: "success", text: res.message });
      setIsSelfConsumeModalOpen(false);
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

  const selectedSaleMenu = useMemo(
    () => menus.find((m) => m.id === saleMenuId) || saleTargetMenu,
    [menus, saleMenuId, saleTargetMenu]
  );

  const selectedSelfConsumeMenu = useMemo(
    () => menus.find((m) => m.id === selfConsumeMenuId) || menus[0] || null,
    [menus, selfConsumeMenuId]
  );

  const selfConsumePortionNum = Math.max(0, Math.floor(Number(selfConsumePortions) || 0));
  const selfConsumeCost =
    (selectedSelfConsumeMenu?.sellingPrice || 0) * selfConsumePortionNum;
  const selfConsumeInsufficientBalance =
    selfConsumeCost > effectiveBalance.availableBalance;
  const selfConsumeInsufficientStock =
    Boolean(selectedSelfConsumeMenu) &&
    selfConsumePortionNum > (selectedSelfConsumeMenu?.stock ?? 0);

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

      {/* Header Bar: Filter Periode & Tombol Aksi */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-600 mr-1">Periode:</span>
          {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setTimeFilter(filter)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                timeFilter === filter
                  ? "bg-[#143628] text-white shadow-2xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {filter === "SEMUA" ? "Semua Waktu" : filter === "BULAN_INI" ? "Bulan Ini" : "Hari Ini"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
          <button
            type="button"
            onClick={() => openCreateMenuModal("BELUM_BIASA")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
          >
            <span>+</span> Tambah Menu &amp; Hitungannya
          </button>

          {menus.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => openSaleModalForMenu()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#143628] border border-emerald-300 text-xs font-bold rounded-lg transition cursor-pointer"
              >
                <span>+</span> Catat Penjualan Menu
              </button>
              <button
                type="button"
                onClick={() => openSelfConsumeModalForMenu()}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-lg transition cursor-pointer"
              >
                Konsumsi Sendiri (Saldo)
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsAddingExpense(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition cursor-pointer"
          >
            <span>+</span> Catat Pengeluaran Dapur
          </button>
        </div>
      </div>

      {/* 3 Kartu Ringkasan Keuangan (Sama dengan Petani & Hub) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* 1. Total Pendapatan & Saldo Tersedia */}
        <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-700 shadow-2xs relative overflow-hidden">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              1. Pendapatan &amp; Saldo
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
              ↑ Saldo Tersedia
            </span>
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-2">
            Rp{" "}
            {(timeFilter === "SEMUA"
              ? effectiveBalance.availableBalance
              : Math.max(
                  0,
                  filteredFinancial.totalRevenue -
                    filteredFinancial.totalSelfConsumptionAmount -
                    filteredFinancial.totalExternalMenuOrderAmount
                )
            ).toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
            <span>
              Omzet Penjualan ({filteredFinancial.totalSoldPortions} porsi):{" "}
              <strong className="text-emerald-800">
                Rp {filteredFinancial.totalRevenue.toLocaleString("id-ID")}
              </strong>
            </span>
            {effectiveBalance.totalBalanceUsed > 0 && (
              <span>
                Terpakai Beli/Konsumsi:{" "}
                <strong className="text-amber-800">
                  -Rp{" "}
                  {(timeFilter === "SEMUA"
                    ? effectiveBalance.totalBalanceUsed
                    : filteredFinancial.totalSelfConsumptionAmount +
                      filteredFinancial.totalExternalMenuOrderAmount
                  ).toLocaleString("id-ID")}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* 2. Total Pengeluaran */}
        <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-slate-500 shadow-2xs relative overflow-hidden">
          <div className="flex justify-between items-start gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              2. Total Pengeluaran
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
              ↓ Biaya
            </span>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            Rp {filteredFinancial.totalExpense.toLocaleString("id-ID")}
          </p>
          <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
            <span>
              Pengeluaran Menu:{" "}
              <strong className="text-slate-800">
                Rp {filteredFinancial.totalMenuExpense.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Belanja Bahan Hub:{" "}
              <strong className="text-slate-800">
                Rp {filteredFinancial.totalHubOrderExpense.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Operasional Dapur:{" "}
              <strong className="text-slate-800">
                Rp {filteredFinancial.totalManualExpense.toLocaleString("id-ID")}
              </strong>
            </span>
          </div>
        </div>

        {/* 3. Untung Bersih (Laba Restoran) - State-aware */}
        <div
          className={`finance-card p-5 rounded-xl border-2 shadow-xs relative overflow-hidden ${
            filteredFinancial.netProfit >= 0
              ? "bg-emerald-50/40 border-[#143628]"
              : "bg-rose-50/50 border-rose-700"
          }`}
        >
          <div className="flex justify-between items-start gap-2">
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                filteredFinancial.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
              }`}
            >
              3. Untung Bersih (Laba)
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                filteredFinancial.netProfit >= 0
                  ? "bg-emerald-100 text-[#143628] border-emerald-300"
                  : "bg-rose-100 text-rose-800 border-rose-300"
              }`}
            >
              {filteredFinancial.netProfit >= 0 ? "Margin" : "Defisit"} {filteredFinancial.profitMarginPercent}%
            </span>
          </div>
          <p
            className={`text-2xl font-black mt-2 ${
              filteredFinancial.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
            }`}
          >
            Rp {filteredFinancial.netProfit.toLocaleString("id-ID")}
          </p>
          <p
            className={`text-xs font-medium mt-1 ${
              filteredFinancial.netProfit >= 0 ? "text-slate-700" : "text-rose-800"
            }`}
          >
            Pendapatan bersih restoran / warung makan Anda
          </p>
        </div>
      </div>

      {/* Kartu Saldo Pendapatan Penjualan Menu & Konsumsi Sendiri */}
      <div className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Saldo Pendapatan Penjualan Menu
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-emerald-100 border border-white/20">
              Bisa untuk Konsumsi Sendiri &amp; Bayar Pesanan
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white">
            Rp {effectiveBalance.availableBalance.toLocaleString("id-ID")}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
            <span>
              Total Penjualan:{" "}
              <strong className="text-emerald-200">
                +Rp {effectiveBalance.totalMenuSalesRevenue.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Konsumsi Sendiri:{" "}
              <strong className="text-amber-200">
                -Rp {effectiveBalance.totalSelfConsumption.toLocaleString("id-ID")}
              </strong>
            </span>
            <span>
              Bayar Pesanan Bahan/Menu:{" "}
              <strong className="text-amber-200">
                -Rp{" "}
                {(
                  effectiveBalance.totalHubOrderPaidByBalance +
                  effectiveBalance.totalExternalMenuOrderPaidByBalance
                ).toLocaleString("id-ID")}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {menus.length > 0 && (
            <button
              type="button"
              onClick={() => openSelfConsumeModalForMenu()}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-[#143628] text-xs font-bold shadow-xs transition cursor-pointer"
            >
              Konsumsi Sendiri dari Saldo
            </button>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* SEKSI STOK BAHAN POKOK & ACUAN HPP (OTOMATIS DARI HUB)     */}
      {/* ========================================================= */}
      <RestaurantIngredientSection
        ingredients={ingredients}
        usages={menuIngredientUsages}
        menus={menus}
        onCreateMenuFromIngredient={openCreateMenuFromIngredient}
        onNotify={notify}
      />

      {/* ========================================================= */}
      {/* SEKSI KHUSUS RESTORAN: HITUNGAN PER MENU                  */}
      {/* (Biasa Menghitung Harga Jual vs Tidak Biasa / Belum Pernah) */}
      {/* ========================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2
              id={`${baseId}-menu-table-heading`}
              className="text-sm sm:text-base font-bold text-slate-900 flex flex-wrap items-center gap-2"
            >
              <span> Hitungan Keuangan per Menu Restoran / Warung Makan</span>
              <span className="text-[10px] bg-emerald-50 text-[#143628] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                Pengeluaran → Pendapatan
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCreateMenuModal("BIASA_HITUNG")}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 transition cursor-pointer"
            >
              + Mode Biasa Hitung Harga
            </button>
            <button
              type="button"
              onClick={() => openCreateMenuModal("BELUM_BIASA")}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#0e271d] transition cursor-pointer"
            >
              + Mode Dari Pengeluaran
            </button>
          </div>
        </div>

        {/* Banner Ringkasan Konversi Total Pengeluaran Menu -> Total Pendapatan Menu */}
        {menus.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <span className="text-[11px] font-semibold text-slate-600 block">
                Total Semua Pengeluaran Menu
              </span>
              <span className="text-base font-extrabold text-slate-900">
                Rp {allMenusTotals.totalMenuExpense.toLocaleString("id-ID")}
              </span>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-600 block">
                Total Semua Pendapatan (Terjual {allMenusTotals.totalSoldPortions} porsi)
              </span>
              <span className="text-base font-extrabold text-emerald-700">
                Rp {allMenusTotals.totalActualRevenue.toLocaleString("id-ID")}
              </span>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-600 block">
                Total Dari Pengeluaran → Pendapatan
              </span>
              <span
                className={`text-base font-extrabold ${
                  allMenusTotals.totalActualNet >= 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {allMenusTotals.totalActualNet >= 0 ? "+" : ""}Rp{" "}
                {allMenusTotals.totalActualNet.toLocaleString("id-ID")}
              </span>
              <span className="text-[10px] text-slate-600 block">
                ({allMenusTotals.totalActualRoi >= 0 ? "+" : ""}
                {allMenusTotals.totalActualRoi}% dari pengeluaran menu)
              </span>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-600 block">
                Estimasi Jika Semua Porsi Laku
              </span>
              <span className="text-base font-bold text-slate-800">
                Rp {allMenusTotals.totalProjectedRevenue.toLocaleString("id-ID")}
              </span>
              <span className="text-[10px] text-slate-600 block">
                Potensi selisih: {allMenusTotals.totalProjectedNet >= 0 ? "+" : ""}Rp{" "}
                {allMenusTotals.totalProjectedNet.toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        )}

        {/* Tabel Rincian per Menu */}
        {menus.length === 0 ? (
          <div className="text-center py-10 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
            <p className="text-sm font-bold text-slate-900">
              Belum ada menu restoran atau warung makan yang dicatat
            </p>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              Tambahkan menu seperti <em>Nasi Goreng, Ayam Geprek, Soto Ayam, atau Es Teh</em>. Pilih
              apakah Anda sudah biasa menghitung harga jual ke pembeli, atau belum pernah — sistem akan
              otomatis menghitung dari pengeluaran per menu menjadi pendapatan.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => openCreateMenuModal("BELUM_BIASA")}
                className="px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg transition cursor-pointer"
              >
                + Tambah Menu Pertama
              </button>
            </div>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={`${baseId}-menu-table-heading`}
            className="overflow-x-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-[#143628]"
          >
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th scope="col" className="p-3 font-semibold">
                    Menu &amp; Cara Hitung
                  </th>
                  <th scope="col" className="p-3 font-semibold text-right">
                    Pengeluaran per Menu
                  </th>
                  <th scope="col" className="p-3 font-semibold text-right">
                    Harga Jual per Menu
                  </th>
                  <th scope="col" className="p-3 font-semibold text-center">
                    Porsi Terjual
                  </th>
                  <th scope="col" className="p-3 font-semibold text-right">
                    Total Pengeluaran → Pendapatan
                  </th>
                  <th scope="col" className="p-3 font-semibold text-center">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {menus.map((menu) => {
                  const calc = calculateMenuMetrics({
                    expenseAmount: menu.expenseAmount,
                    sellingPrice: menu.sellingPrice,
                    portionProduced: menu.portionProduced,
                    soldCount: menu.soldCount,
                  });

                  return (
                    <tr key={menu.id} className="hover:bg-slate-50/70 transition">
                      <th scope="row" className="p-3 font-normal text-left align-top">
                        <div className="font-bold text-slate-900 text-sm">{menu.name}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                            {MENU_CATEGORY_LABELS[menu.category] || menu.category}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              menu.pricingMode === "BIASA_HITUNG"
                                ? "bg-sky-50 text-sky-900 border-sky-200"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            {menu.pricingMode === "BIASA_HITUNG"
                              ? "Biasa Hitung Harga Jual"
                              : "Dari Pengeluaran & Harga Jual"}
                          </span>
                        </div>
                        {menu.notes && (
                          <p className="text-[11px] text-slate-600 mt-1 line-clamp-1">{menu.notes}</p>
                        )}
                      </th>

                      <td className="p-3 text-right align-top">
                        <div className="font-bold text-slate-900">
                          Rp {menu.expenseAmount.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {menu.portionProduced} {menu.yieldUnit || "porsi"} (≈ Rp{" "}
                          {calc.costPerPortion.toLocaleString("id-ID")}/{menu.yieldUnit || "porsi"})
                        </div>
                      </td>

                      <td className="p-3 text-right align-top">
                        <div className="font-bold text-slate-900">
                          Rp {menu.sellingPrice.toLocaleString("id-ID")} / {menu.yieldUnit || "porsi"}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Balik modal: {calc.bepPortions} {menu.yieldUnit || "porsi"}
                        </div>
                        <div className="text-[10px] text-emerald-700 font-medium">
                          Margin/{menu.yieldUnit || "porsi"}: Rp {calc.profitPerPortion.toLocaleString("id-ID")} (
                          {calc.unitMarginPercent}%)
                        </div>
                      </td>

                      <td className="p-3 text-center align-top">
                        <div className="font-extrabold text-slate-900 text-sm">
                          {menu.soldCount} {menu.yieldUnit || "porsi"}
                        </div>
                        <div
                          className={`text-[10px] font-bold mt-0.5 ${
                            menu.stock <= 0 ? "text-rose-700" : "text-slate-600"
                          }`}
                        >
                          {menu.stock <= 0 ? `Habis (${menu.stock})` : `Stok: ${menu.stock}`}
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1 mt-1">
                          <button
                            type="button"
                            onClick={() => openSaleModalForMenu(menu)}
                            className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-[#143628] text-[10px] font-bold border border-emerald-300 transition cursor-pointer"
                          >
                            + Catat Terjual
                          </button>
                          <button
                            type="button"
                            onClick={() => openSelfConsumeModalForMenu(menu)}
                            className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-300 transition cursor-pointer"
                            title="Konsumsi sendiri dari saldo pendapatan penjualan menu"
                          >
                            Konsumsi Sendiri
                          </button>
                        </div>
                      </td>

                      <td className="p-3 text-right align-top">
                        <div className="font-extrabold text-emerald-700 text-sm">
                          Rp {calc.actualRevenue.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Dari Rp {menu.expenseAmount.toLocaleString("id-ID")} → Rp{" "}
                          {calc.actualRevenue.toLocaleString("id-ID")}
                        </div>
                        <div
                          className={`text-[11px] font-bold mt-0.5 ${
                            calc.actualNetFromExpense >= 0 ? "text-[#143628]" : "text-rose-700"
                          }`}
                        >
                          {calc.actualNetFromExpense >= 0 ? "Untung +" : "Selisih "}Rp{" "}
                          {calc.actualNetFromExpense.toLocaleString("id-ID")} (
                          {calc.revenueMultiplier}x)
                        </div>
                        {menu.soldCount === 0 && menu.portionProduced > 1 && (
                          <div className="text-[10px] text-slate-600 mt-0.5">
                            Proyeksi {menu.portionProduced} porsi: Rp{" "}
                            {calc.projectedRevenue.toLocaleString("id-ID")}
                          </div>
                        )}
                      </td>

                      <td className="p-3 text-center align-top">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditMenuModal(menu)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteMenuTarget(menu)}
                            className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-bold text-slate-900">
                <tr>
                  <td className="p-3">Total Semua Menu ({menus.length} menu)</td>
                  <td className="p-3 text-right text-slate-900">
                    Rp {allMenusTotals.totalMenuExpense.toLocaleString("id-ID")}
                  </td>
                  <td className="p-3 text-right text-slate-500 font-medium">—</td>
                  <td className="p-3 text-center">{allMenusTotals.totalSoldPortions} porsi</td>
                  <td className="p-3 text-right">
                    <div className="text-emerald-700">
                      Rp {allMenusTotals.totalActualRevenue.toLocaleString("id-ID")}
                    </div>
                    <div
                      className={`text-[11px] ${
                        allMenusTotals.totalActualNet >= 0 ? "text-[#143628]" : "text-rose-700"
                      }`}
                    >
                      Bersih: {allMenusTotals.totalActualNet >= 0 ? "+" : ""}Rp{" "}
                      {allMenusTotals.totalActualNet.toLocaleString("id-ID")}
                    </div>
                  </td>
                  <td className="p-3" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* ARUS KAS: RIWAYAT PENJUALAN MENU & PENGELUARAN DAPUR      */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tabel Pemasukan dari Penjualan Menu */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-emerald-700 font-bold">↑</span> Riwayat Penjualan Menu
            </h3>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.sales.length} catatan
            </span>
          </div>

          {filteredFinancial.sales.length === 0 ? (
            <div className="text-center py-8 text-slate-600 text-xs">
              Belum ada penjualan menu yang dicatat pada periode ini.
              {menus.length > 0 && (
                <>
                  {" "}
                  Klik{" "}
                  <button
                    type="button"
                    onClick={() => openSaleModalForMenu()}
                    className="text-[#143628] font-bold underline cursor-pointer"
                  >
                    + Catat Penjualan Menu
                  </button>{" "}
                  untuk menambah pemasukan.
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancial.sales.map((sale) => (
                <div
                  key={sale.id}
                  className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900">
                      {sale.menuName}{" "}
                      <span className="text-slate-600 font-normal">({sale.portionsSold} porsi)</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {new Date(sale.soldAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      • Rp {sale.sellingPrice.toLocaleString("id-ID")}/porsi
                      {sale.notes ? ` • ${sale.notes}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-bold text-emerald-700 text-right">
                      + Rp {sale.totalRevenue.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteSaleTarget(sale)}
                      className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus catatan penjualan ini"
                      aria-label={`Hapus penjualan ${sale.menuName}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabel Catatan Pengeluaran Operasional Dapur */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-slate-600 font-bold">↓</span> Pengeluaran Operasional Dapur
            </h3>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.manualExpenses.length} catatan
            </span>
          </div>

          {filteredFinancial.manualExpenses.length === 0 ? (
            <div className="text-center py-8 text-slate-600 text-xs">
              Belum ada catatan pengeluaran operasional dapur. Klik{" "}
              <button
                type="button"
                onClick={() => setIsAddingExpense(true)}
                className="text-[#143628] font-bold underline cursor-pointer"
              >
                + Catat Pengeluaran Dapur
              </button>{" "}
              untuk mencatat gas, listrik, gaji, atau sewa.
            </div>
          ) : (
            <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
              {filteredFinancial.manualExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span>{exp.title}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-200 text-slate-700">
                        {exp.category === "BAHAN_DAPUR"
                          ? "Bahan Dapur"
                          : exp.category === "OPERASIONAL"
                          ? "Operasional & Gaji"
                          : exp.category === "LOGISTIK"
                          ? "Gas / Logistik"
                          : "Lainnya"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {new Date(exp.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {exp.notes ? ` • ${exp.notes}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-bold text-slate-900 text-right">
                      - Rp {exp.amount.toLocaleString("id-ID")}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteExpenseTarget(exp)}
                      className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                      title="Hapus pengeluaran ini"
                      aria-label={`Hapus pengeluaran ${exp.title}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Riwayat Konsumsi Sendiri (Dipotong dari Saldo Pendapatan Menu) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span className="text-amber-700 font-bold">↘</span> Riwayat Konsumsi Sendiri (Saldo Pendapatan)
            </h3>
            <p className="text-[11px] text-slate-500">
              Porsi menu yang dikonsumsi sendiri oleh pemilik/staf restoran — mengurangi stok dan saldo pendapatan penjualan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.periodConsumptions.length} catatan ({filteredFinancial.totalSelfConsumptionPortions} porsi • Rp{" "}
              {filteredFinancial.totalSelfConsumptionAmount.toLocaleString("id-ID")})
            </span>
            {menus.length > 0 && (
              <button
                type="button"
                onClick={() => openSelfConsumeModalForMenu()}
                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold cursor-pointer"
              >
                + Catat Konsumsi
              </button>
            )}
          </div>
        </div>

        {filteredFinancial.periodConsumptions.length === 0 ? (
          <div className="text-center py-6 text-slate-600 text-xs">
            Belum ada catatan konsumsi sendiri pada periode ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.periodConsumptions.map((c) => (
              <div
                key={c.id}
                className="p-2.5 rounded-lg border border-amber-100 bg-amber-50/40 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {c.menuName}{" "}
                    <span className="text-slate-600 font-normal">({c.portions} porsi)</span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {new Date(c.consumedAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    • Rp {c.unitPrice.toLocaleString("id-ID")}/porsi
                    {c.notes ? ` • ${c.notes}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="font-bold text-amber-900 text-right">
                    - Rp {c.totalAmount.toLocaleString("id-ID")}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteConsumptionTarget(c)}
                    className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                    title="Hapus catatan konsumsi sendiri ini"
                    aria-label={`Hapus konsumsi sendiri ${c.menuName}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Riwayat Pembelian Menu dari Restoran Lain (Otomatis Potong Saldo Pendapatan) */}
      {filteredFinancial.periodBalanceMenuOrders.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <span className="text-amber-700 font-bold">↘</span> Pembelian Menu Restoran (Potong Saldo Pendapatan)
              </h3>
              <p className="text-[11px] text-slate-500">
                Pembelian menu dari etalase restoran lain menggunakan saldo pendapatan penjualan menu.
              </p>
            </div>
            <span className="text-xs text-slate-600 font-medium">
              {filteredFinancial.periodBalanceMenuOrders.length} pesanan (Rp{" "}
              {filteredFinancial.totalExternalMenuOrderAmount.toLocaleString("id-ID")})
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.periodBalanceMenuOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-2.5 rounded-lg border border-amber-100 bg-amber-50/40 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    #{ord.orderNumber} • {ord.restaurant.name}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {ord.items.map((it) => `${it.menuName} x${it.quantity}`).join(", ")}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {new Date(ord.paidAt || ord.createdAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    {ord.tableOrNote ? ` • ${ord.tableOrNote}` : ""}
                  </div>
                </div>
                <div className="font-bold text-amber-900 shrink-0 text-right">
                  - Rp {ord.totalAmount.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Riwayat Belanja Bahan Baku ke Toko Hub (otomatis dari transaksi Order) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex justify-between items-center border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <span className="text-slate-600 font-bold" aria-hidden="true"></span> Belanja Bahan Baku dari Toko Hub
          </h3>
          <span className="text-xs text-slate-600 font-medium">
            {filteredFinancial.orders.length} pesanan (Rp{" "}
            {filteredFinancial.totalHubOrderExpense.toLocaleString("id-ID")})
          </span>
        </div>

        {filteredFinancial.orders.length === 0 ? (
          <div className="text-center py-6 text-slate-600 text-xs">
            Belum ada pesanan bahan baku lunas ke Toko Hub pada periode ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredFinancial.orders.map((ord) => (
              <div
                key={ord.id}
                className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    #{ord.orderNumber} • {ord.hubName}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate" title={ord.itemsSummary}>
                    {ord.itemsSummary}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {new Date(ord.createdAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    • Status: {ord.status}
                  </div>
                </div>
                <div className="font-bold text-slate-900 shrink-0 text-right">
                  - Rp {ord.finalAmount.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL TAMBAH / EDIT MENU & HITUNGANNYA                    */}
      {/* ========================================================= */}
      <ModalDialog
        isOpen={isMenuModalOpen}
        onClose={() => setIsMenuModalOpen(false)}
        titleId={`${baseId}-menu-modal-title`}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2 id={`${baseId}-menu-modal-title`} className="font-bold text-slate-900 text-sm sm:text-base">
              {editingMenu
                ? `Edit Menu & Hitungan: ${editingMenu.name}`
                : "Tambah Menu Restoran / Warung Makan"}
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

          <form method="POST" onSubmit={handleSubmitMenu} className="space-y-4">
            {/* Pilihan Kebiasaan Restoran / Warung Makan */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-bold text-slate-800 mb-1">
                Kebiasaan Menghitung Harga Jual di Tempat Makan Anda:
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  htmlFor={`${baseId}-mode-biasa`}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                    pricingMode === "BIASA_HITUNG"
                      ? "bg-sky-50 border-sky-600 ring-1 ring-sky-200"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <input
                    id={`${baseId}-mode-biasa`}
                    type="radio"
                    name="pricingMode"
                    value="BIASA_HITUNG"
                    checked={pricingMode === "BIASA_HITUNG"}
                    onChange={() => setPricingMode("BIASA_HITUNG")}
                    className="mt-0.5 accent-[#143628]"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block">
                      Biasa Menghitung Harga Jual
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Sudah terbiasa hitung modal &amp; menetapkan harga jual per porsi untuk pembeli.
                    </span>
                  </div>
                </label>

                <label
                  htmlFor={`${baseId}-mode-belum`}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                    pricingMode === "BELUM_BIASA"
                      ? "bg-amber-50 border-amber-600 ring-1 ring-amber-200"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <input
                    id={`${baseId}-mode-belum`}
                    type="radio"
                    name="pricingMode"
                    value="BELUM_BIASA"
                    checked={pricingMode === "BELUM_BIASA"}
                    onChange={() => setPricingMode("BELUM_BIASA")}
                    className="mt-0.5 accent-[#143628]"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block">
                      Tidak Biasa / Belum Pernah
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Hitung langsung dari pengeluaran per menu &amp; harga jual per menu jadi pendapatan.
                    </span>
                  </div>
                </label>
              </div>
            </fieldset>

            {/* Nama Menu & Kategori */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor={`${baseId}-menu-name`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Menu <span className="text-rose-700">*</span>
                </label>
                <input
                  id={`${baseId}-menu-name`}
                  type="text"
                  required
                  placeholder="cth: Nasi Goreng Spesial / Soto Ayam"
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-menu-cat`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Kategori Menu
                </label>
                <select
                  id={`${baseId}-menu-cat`}
                  value={menuCategory}
                  onChange={(e) => setMenuCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                >
                  <option value="MAKANAN">Makanan Berat</option>
                  <option value="MINUMAN">Minuman</option>
                  <option value="CAMILAN">Camilan / Snack</option>
                  <option value="PAKET">Paket Hemat</option>
                  <option value="LAINNYA">Lainnya</option>
                </select>
              </div>
            </div>

            {/* Satuan Hasil Jual (Per Porsi / Per Pcs / Per Potong) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label
                  htmlFor={`${baseId}-yield-unit`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Satuan Hitungan Jual
                </label>
                <select
                  id={`${baseId}-yield-unit`}
                  value={yieldUnit}
                  onChange={(e) =>
                    setYieldUnit(
                      e.target.value === "pcs" || e.target.value === "potong"
                        ? e.target.value
                        : "porsi"
                    )
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-semibold"
                >
                  <option value="porsi">Per Porsi (porsi)</option>
                  <option value="pcs">Per Pcs (pcs)</option>
                  <option value="potong">Per Potong (potong)</option>
                </select>
              </div>
              <div className="sm:col-span-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                HPP &amp; saran harga AI akan dihitung per{" "}
                <strong className="text-slate-900">{yieldUnit}</strong> (HPP saat ini:{" "}
                <strong className="text-[#143628]">
                  Rp {modalPreview.costPerPortion.toLocaleString("id-ID")}/{yieldUnit}
                </strong>
                ).
              </div>
            </div>

            {/* Ambil Bahan Pokok dari Stok yang Dibeli (Auto Potong Stok & Acuan HPP) */}
            {!editingMenu ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Bahan Pokok dari Stok yang Dibeli (Potong Stok Otomatis → Acuan HPP)
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Pilih bahan yang dipakai untuk batch ini. Stok bahan berkurang otomatis &amp;
                      biayanya masuk ke HPP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddIngredientRow}
                    disabled={availableIngredients.length === 0}
                    className="px-2.5 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] disabled:bg-slate-300 text-white text-[11px] font-semibold transition cursor-pointer shrink-0"
                  >
                    + Pakai Bahan Stok
                  </button>
                </div>

                {availableIngredients.length === 0 ? (
                  <p className="text-[11px] text-slate-500 bg-white border border-dashed border-slate-300 rounded-lg px-3 py-2">
                    Belum ada stok bahan tersedia dari pesanan Hub yang selesai. Anda tetap bisa
                    mengisi biaya manual di bawah.
                  </p>
                ) : selectedIngredients.length === 0 ? (
                  <p className="text-[11px] text-slate-600 bg-white border border-dashed border-slate-300 rounded-lg px-3 py-2">
                    Klik <strong>+ Pakai Bahan Stok</strong> jika menu ini memakai bahan yang sudah
                    Anda beli (ayam, beras, minyak, dll).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedIngredients.map((row, idx) => {
                      const ing = ingredients.find((i) => i.id === row.ingredientId);
                      const qty = Math.max(0, Number(row.quantityUsed) || 0);
                      const lineCost = ing ? Math.round(qty * ing.costPerUnit) : 0;
                      const isOver = ing ? qty > ing.remainingQty : false;

                      return (
                        <div
                          key={`${row.ingredientId}-${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white border border-slate-200 rounded-lg p-2"
                        >
                          <div className="sm:col-span-6">
                            <select
                              aria-label={`Pilih bahan ${idx + 1}`}
                              value={row.ingredientId}
                              onChange={(e) =>
                                handleChangeIngredientRow(idx, { ingredientId: e.target.value })
                              }
                              className="w-full border border-slate-300 rounded-md p-1.5 text-xs bg-white"
                            >
                              {availableIngredients.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.name} — sisa {opt.remainingQty} {opt.unit} (Rp{" "}
                                  {opt.costPerUnit.toLocaleString("id-ID")}/{opt.unit})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3 flex items-center gap-1">
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              aria-label={`Jumlah bahan ${idx + 1}`}
                              value={row.quantityUsed}
                              onChange={(e) =>
                                handleChangeIngredientRow(idx, { quantityUsed: e.target.value })
                              }
                              className={`w-full border rounded-md p-1.5 text-xs ${
                                isOver ? "border-rose-500 bg-rose-50" : "border-slate-300 bg-white"
                              }`}
                            />
                            <span className="text-[11px] font-medium text-slate-600 shrink-0">
                              {ing?.unit || ""}
                            </span>
                          </div>

                          <div className="sm:col-span-2 text-right">
                            <span className="text-xs font-bold text-slate-900">
                              Rp {lineCost.toLocaleString("id-ID")}
                            </span>
                            {isOver && (
                              <span className="block text-[10px] font-semibold text-rose-700">
                                Melebihi sisa ({ing?.remainingQty})
                              </span>
                            )}
                          </div>

                          <div className="sm:col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveIngredientRow(idx)}
                              className="px-2 py-1 rounded text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                              aria-label="Hapus baris bahan"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap justify-between items-center text-xs pt-1 px-1">
                      <span className="text-slate-600">
                        Total HPP Bahan Baku Terpilih ({selectedIngredientsDetail.length} bahan):
                      </span>
                      <span className="font-extrabold text-[#143628]">
                        Rp {selectedIngredientTotalCost.toLocaleString("id-ID")}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-600">
                Untuk menambah pemakaian bahan stok dapur pada menu yang sudah ada, gunakan tombol{" "}
                <strong>Pakai ke Menu</strong> pada panel Stok Bahan Pokok.
              </div>
            )}

            {/* Bagian Pengeluaran per Menu */}
            {pricingMode === "BIASA_HITUNG" ? (
              <div className="bg-sky-50/50 border border-sky-200 rounded-xl p-3.5 space-y-3">
                <div className="text-xs font-bold text-sky-900">
                  1. Hitungan Modal &amp; Pengeluaran Menu (Mode Biasa Menghitung)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor={`${baseId}-unit-cost`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Modal per Porsi (Rp)
                    </label>
                    <input
                      id={`${baseId}-unit-cost`}
                      type="number"
                      min="0"
                      placeholder="cth: 10000"
                      value={unitCostInput}
                      onChange={(e) => handleUnitCostChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${baseId}-portions-biasa`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Jumlah Porsi (Batch)
                    </label>
                    <input
                      id={`${baseId}-portions-biasa`}
                      type="number"
                      min="1"
                      required
                      value={portionProduced}
                      onChange={(e) => handlePortionProducedChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${baseId}-total-exp-biasa`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Total Pengeluaran Menu (Rp) <span className="text-rose-700">*</span>
                    </label>
                    <input
                      id={`${baseId}-total-exp-biasa`}
                      type="number"
                      min="0"
                      required
                      placeholder="cth: 200000"
                      value={expenseAmount}
                      onChange={(e) => handleTotalExpenseChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                  </div>
                </div>

                {/* Bantu Hitung Harga Jual dengan Target Margin */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-sky-200/70">
                  <label
                    htmlFor={`${baseId}-target-margin`}
                    className="text-[11px] font-semibold text-sky-900"
                  >
                    Bantu Hitung Harga Jual (+Margin %):
                  </label>
                  <input
                    id={`${baseId}-target-margin`}
                    type="number"
                    min="0"
                    max="1000"
                    value={targetMarginPercent}
                    onChange={(e) => setTargetMarginPercent(e.target.value)}
                    className="w-16 border border-sky-300 rounded-md px-2 py-1 text-xs bg-white"
                  />
                  {[20, 30, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleApplyRecommendedPrice(pct)}
                      className="px-2 py-1 rounded bg-white border border-slate-300 hover:bg-sky-100 text-[11px] font-semibold text-slate-800 cursor-pointer"
                    >
                      +{pct}%
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleApplyRecommendedPrice()}
                    className="px-2.5 py-1 rounded bg-[#143628] hover:bg-[#0e271d] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Hitung Harga Jual
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5 space-y-3">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-xs font-bold text-amber-900">
                    1. Pengeluaran untuk Menu Ini
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExpenseBreakdown((v) => !v)}
                    className="text-[11px] font-bold text-[#143628] underline cursor-pointer"
                  >
                    {showExpenseBreakdown ? "Tutup Rincian Belanja" : "Bantu Rinci Belanja Bahan"}
                  </button>
                </div>

                {showExpenseBreakdown && (
                  <div className="bg-white border border-amber-200 rounded-lg p-3 space-y-2.5">
                    <p className="text-[11px] text-slate-600">
                      Masukkan perkiraan biaya belanja bahan untuk membuat menu ini (opsional):
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div>
                        <label
                          htmlFor={`${baseId}-ing-main`}
                          className="block text-[10px] font-medium text-slate-600 mb-0.5"
                        >
                          Bahan Utama (Ayam/Beras/Sayur)
                        </label>
                        <input
                          id={`${baseId}-ing-main`}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={mainIngredientCost}
                          onChange={(e) => setMainIngredientCost(e.target.value)}
                          className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${baseId}-ing-spice`}
                          className="block text-[10px] font-medium text-slate-600 mb-0.5"
                        >
                          Bumbu &amp; Pelengkap
                        </label>
                        <input
                          id={`${baseId}-ing-spice`}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={spiceCost}
                          onChange={(e) => setSpiceCost(e.target.value)}
                          className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${baseId}-ing-gas`}
                          className="block text-[10px] font-medium text-slate-600 mb-0.5"
                        >
                          Minyak &amp; Gas Masak
                        </label>
                        <input
                          id={`${baseId}-ing-gas`}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={gasOilCost}
                          onChange={(e) => setGasOilCost(e.target.value)}
                          className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${baseId}-ing-pack`}
                          className="block text-[10px] font-medium text-slate-600 mb-0.5"
                        >
                          Kemasan / Bungkus
                        </label>
                        <input
                          id={`${baseId}-ing-pack`}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={packagingCost}
                          onChange={(e) => setPackagingCost(e.target.value)}
                          className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${baseId}-ing-other`}
                          className="block text-[10px] font-medium text-slate-600 mb-0.5"
                        >
                          Tenaga / Lainnya
                        </label>
                        <input
                          id={`${baseId}-ing-other`}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={laborOtherCost}
                          onChange={(e) => setLaborOtherCost(e.target.value)}
                          className="w-full border border-slate-300 rounded-md p-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
                      <span className="text-xs font-semibold text-slate-700">
                        Total Rincian: Rp {breakdownSum.toLocaleString("id-ID")}
                      </span>
                      <button
                        type="button"
                        onClick={handleApplyBreakdown}
                        className="px-2.5 py-1 rounded bg-[#143628] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Pakai Total Ini
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`${baseId}-total-exp-belum`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Total Pengeluaran per Menu (Rp) <span className="text-rose-700">*</span>
                    </label>
                    <input
                      id={`${baseId}-total-exp-belum`}
                      type="number"
                      min="0"
                      required
                      placeholder="cth: 150000"
                      value={expenseAmount}
                      onChange={(e) => handleTotalExpenseChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${baseId}-portions-belum`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Estimasi Jadi Berapa Porsi?
                    </label>
                    <input
                      id={`${baseId}-portions-belum`}
                      type="number"
                      min="1"
                      required
                      value={portionProduced}
                      onChange={(e) => handlePortionProducedChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                    <span className="text-[10px] text-slate-600">
                      Isi perkiraan jumlah porsi (atau biarkan 1 jika hitung borongan).
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bagian Harga Jual per Menu & Hitung Pengeluaran Jadi Pendapatan */}
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 space-y-3">
              <div className="text-xs font-bold text-[#143628]">
                2. Harga Jual per {yieldUnit === "pcs" ? "Pcs" : yieldUnit === "potong" ? "Potong" : "Menu / Porsi"} &amp; Rekomendasi AI
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`${baseId}-selling-price`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Harga Jual per {yieldUnit} (Rp / {yieldUnit}) <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id={`${baseId}-selling-price`}
                    type="number"
                    min="1"
                    required
                    placeholder="cth: 18000"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white font-semibold"
                  />
                  {modalPreview.costPerPortion > 0 && (
                    <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap items-center gap-1.5">
                      <span>
                        HPP/{yieldUnit} ≈{" "}
                        <strong>Rp {modalPreview.costPerPortion.toLocaleString("id-ID")}</strong>.
                        Saran (+{targetMarginPercent}%):{" "}
                        <strong>
                          Rp {modalPreview.recommendedSellingPrice.toLocaleString("id-ID")}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApplyRecommendedPrice()}
                        className="px-1.5 py-0.5 rounded bg-[#143628] text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Pakai
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor={`${baseId}-menu-stock`}
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Stok di Etalase ({yieldUnit})
                    </label>
                    <input
                      id={`${baseId}-menu-stock`}
                      type="number"
                      min="0"
                      max="100000"
                      value={menuStock}
                      onChange={(e) => setMenuStock(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                    />
                  </div>
                  {!editingMenu ? (
                    <div>
                      <label
                        htmlFor={`${baseId}-initial-sold`}
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Sudah Terjual Berapa Porsi?
                      </label>
                      <input
                        id={`${baseId}-initial-sold`}
                        type="number"
                        min="0"
                        value={initialSoldCount}
                        onChange={(e) => setInitialSoldCount(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col justify-center bg-white/80 rounded-lg p-2 border border-emerald-200">
                      <span className="text-[11px] text-slate-600">Porsi Terjual Saat Ini</span>
                      <span className="text-sm font-bold text-slate-900">
                        {editingMenu.soldCount} porsi
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Asisten AI Google Gemini untuk Rekomendasi Harga Jual per Pcs/Potong & per Menu */}
              <AiPricingAdvisorBox
                menuName={menuName}
                category={menuCategory}
                yieldUnit={yieldUnit}
                portionProduced={modalPreview.portionsInput}
                ingredients={selectedIngredientsDetail.map((item) => ({
                  name: item.name,
                  quantityUsed: item.quantityUsed,
                  unit: item.unit,
                  unitCost: item.unitCost,
                  totalCost: item.totalCost,
                }))}
                extraCost={Math.max(0, modalPreview.expenseInput - selectedIngredientTotalCost)}
                totalBatchHpp={modalPreview.expenseInput}
                hppPerUnit={modalPreview.costPerPortion}
                onSelectPrice={(price, labelInfo) => {
                  setSellingPrice(String(price));
                  if (labelInfo) {
                    notify({
                      type: "success",
                      text: `Harga jual diisi Rp ${price.toLocaleString("id-ID")} dari rekomendasi AI (${labelInfo}).`,
                    });
                  }
                }}
              />

              {/* Box Hasil Hitungan Pengeluaran Jadi Pendapatan */}
              <div className="bg-white rounded-lg border border-emerald-200 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-[#143628] text-[11px] uppercase tracking-wide">
                  Simulasi Pengeluaran → Pendapatan Menu Ini
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-slate-600 block text-[11px]">Total Pengeluaran Menu</span>
                    <span className="font-bold text-slate-900">
                      Rp {modalPreview.expenseInput.toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-600 block text-[11px]">
                      Titik Balik Modal (BEP)
                    </span>
                    <span className="font-bold text-slate-900">
                      {modalPreview.bepPortions > 0
                        ? `${modalPreview.bepPortions} porsi terjual`
                        : "—"}
                    </span>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="bg-slate-50 rounded-md p-2">
                    <span className="text-[10px] text-slate-600 block">
                      Total Pendapatan ({modalPreview.soldInput} porsi terjual)
                    </span>
                    <span className="font-extrabold text-emerald-700 text-sm">
                      Rp {modalPreview.actualRevenue.toLocaleString("id-ID")}
                    </span>
                    <span
                      className={`block text-[11px] font-semibold ${
                        modalPreview.actualNetFromExpense >= 0 ? "text-[#143628]" : "text-rose-700"
                      }`}
                    >
                      Dari pengeluaran: {modalPreview.actualNetFromExpense >= 0 ? "+" : ""}Rp{" "}
                      {modalPreview.actualNetFromExpense.toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="bg-emerald-50/70 rounded-md p-2">
                    <span className="text-[10px] text-slate-600 block">
                      Jika Semua {modalPreview.portionsInput} Porsi Laku Terjual
                    </span>
                    <span className="font-extrabold text-emerald-700 text-sm">
                      Rp {modalPreview.projectedRevenue.toLocaleString("id-ID")}
                    </span>
                    <span
                      className={`block text-[11px] font-semibold ${
                        modalPreview.projectedNetFromExpense >= 0
                          ? "text-[#143628]"
                          : "text-rose-700"
                      }`}
                    >
                      Potensi bersih: {modalPreview.projectedNetFromExpense >= 0 ? "+" : ""}Rp{" "}
                      {modalPreview.projectedNetFromExpense.toLocaleString("id-ID")} (
                      {modalPreview.projectedRoiPercent}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor={`${baseId}-menu-notes`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Catatan Menu <span className="text-slate-500 font-normal">(Opsional)</span>
              </label>
              <input
                id={`${baseId}-menu-notes`}
                type="text"
                placeholder="cth: Pakai bahan kol & tomat dari Sentra Hub Cisarua"
                value={menuNotes}
                onChange={(e) => setMenuNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsMenuModalOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? "Menyimpan..."
                  : editingMenu
                  ? "Simpan Perubahan Menu"
                  : "Simpan Menu & Hitungannya"}
              </button>
            </div>
          </form>
        </div>
      </ModalDialog>

      {/* ========================================================= */}
      {/* MODAL CATAT PENJUALAN MENU (PORSI TERJUAL)                */}
      {/* ========================================================= */}
      <ModalDialog
        isOpen={isSaleModalOpen}
        onClose={() => setIsSaleModalOpen(false)}
        titleId={`${baseId}-sale-modal-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2 id={`${baseId}-sale-modal-title`} className="font-bold text-slate-900 text-sm">
              Catat Penjualan Menu (Pemasukan)
            </h2>
            <button
              type="button"
              onClick={() => setIsSaleModalOpen(false)}
              className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <form method="POST" onSubmit={handleRecordSale} className="space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-sale-menu`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Pilih Menu Restoran
              </label>
              <select
                id={`${baseId}-sale-menu`}
                required
                value={saleMenuId}
                onChange={(e) => setSaleMenuId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
              >
                {menus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — Rp {m.sellingPrice.toLocaleString("id-ID")}/porsi
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${baseId}-sale-portions`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Jumlah Porsi Terjual
                </label>
                <input
                  id={`${baseId}-sale-portions`}
                  type="number"
                  required
                  min="1"
                  max="100000"
                  value={salePortions}
                  onChange={(e) => setSalePortions(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-sale-date`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tanggal Penjualan
                </label>
                <input
                  id={`${baseId}-sale-date`}
                  type="date"
                  required
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                />
              </div>
            </div>

            {selectedSaleMenu && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs flex justify-between items-center">
                <span className="text-slate-700">Total Pendapatan Masuk:</span>
                <span className="font-extrabold text-emerald-700 text-sm">
                  + Rp{" "}
                  {(
                    (selectedSaleMenu.sellingPrice || 0) * Math.max(0, Number(salePortions) || 0)
                  ).toLocaleString("id-ID")}
                </span>
              </div>
            )}

            <div>
              <label
                htmlFor={`${baseId}-sale-notes`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Catatan <span className="text-slate-500 font-normal">(Opsional)</span>
              </label>
              <input
                id={`${baseId}-sale-notes`}
                type="text"
                placeholder="cth: Penjualan makan siang / GoFood / makan di tempat"
                value={saleNotes}
                onChange={(e) => setSaleNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsSaleModalOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Menyimpan..." : "Simpan Penjualan"}
              </button>
            </div>
          </form>
        </div>
      </ModalDialog>

      {/* ========================================================= */}
      {/* MODAL KONSUMSI SENDIRI (DARI SALDO PENDAPATAN MENU)       */}
      {/* ========================================================= */}
      <ModalDialog
        isOpen={isSelfConsumeModalOpen}
        onClose={() => setIsSelfConsumeModalOpen(false)}
        titleId={`${baseId}-self-consume-modal-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2 id={`${baseId}-self-consume-modal-title`} className="font-bold text-slate-900 text-sm">
              Konsumsi Sendiri (Saldo Pendapatan Menu)
            </h2>
            <button
              type="button"
              onClick={() => setIsSelfConsumeModalOpen(false)}
              className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#143628]">Saldo Pendapatan Tersedia:</span>
            <span className="font-extrabold text-sm text-[#143628]">
              Rp {effectiveBalance.availableBalance.toLocaleString("id-ID")}
            </span>
          </div>

          <form method="POST" onSubmit={handleRecordSelfConsumption} className="space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-self-consume-menu`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Pilih Menu untuk Dikonsumsi Sendiri
              </label>
              <select
                id={`${baseId}-self-consume-menu`}
                required
                value={selfConsumeMenuId}
                onChange={(e) => setSelfConsumeMenuId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
              >
                {menus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — Rp {m.sellingPrice.toLocaleString("id-ID")}/porsi (Stok: {m.stock})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${baseId}-self-consume-portions`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Jumlah Porsi
                </label>
                <input
                  id={`${baseId}-self-consume-portions`}
                  type="number"
                  required
                  min="1"
                  max={Math.max(1, selectedSelfConsumeMenu?.stock ?? 100000)}
                  value={selfConsumePortions}
                  onChange={(e) => setSelfConsumePortions(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-self-consume-date`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tanggal Konsumsi
                </label>
                <input
                  id={`${baseId}-self-consume-date`}
                  type="date"
                  required
                  value={selfConsumeDate}
                  onChange={(e) => setSelfConsumeDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                />
              </div>
            </div>

            {selectedSelfConsumeMenu && (
              <div
                className={`rounded-lg p-2.5 text-xs space-y-1 border ${
                  selfConsumeInsufficientBalance || selfConsumeInsufficientStock
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <div className="flex justify-between items-center">
                  <span>Total Potong Saldo Pendapatan:</span>
                  <span className="font-extrabold text-sm">
                    - Rp {selfConsumeCost.toLocaleString("id-ID")}
                  </span>
                </div>
                {selfConsumeInsufficientStock ? (
                  <p className="text-[11px] font-semibold">
                    Stok menu tersisa {selectedSelfConsumeMenu.stock} porsi (tidak mencukupi).
                  </p>
                ) : selfConsumeInsufficientBalance ? (
                  <p className="text-[11px] font-semibold">
                    Saldo pendapatan belum mencukupi (tersedia Rp{" "}
                    {effectiveBalance.availableBalance.toLocaleString("id-ID")}). Catat penjualan menu terlebih dahulu.
                  </p>
                ) : (
                  <p className="text-[11px]">
                    Sisa Saldo Setelah Konsumsi:{" "}
                    <strong>
                      Rp{" "}
                      {(effectiveBalance.availableBalance - selfConsumeCost).toLocaleString(
                        "id-ID"
                      )}
                    </strong>
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor={`${baseId}-self-consume-notes`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Catatan <span className="text-slate-500 font-normal">(Opsional)</span>
              </label>
              <input
                id={`${baseId}-self-consume-notes`}
                type="text"
                placeholder="cth: Makan siang pemilik / makan malam staf dapur"
                value={selfConsumeNotes}
                onChange={(e) => setSelfConsumeNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsSelfConsumeModalOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  selfConsumePortionNum <= 0 ||
                  selfConsumeInsufficientBalance ||
                  selfConsumeInsufficientStock
                }
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Menyimpan..." : "Potong Saldo & Konsumsi"}
              </button>
            </div>
          </form>
        </div>
      </ModalDialog>

      {/* ========================================================= */}
      {/* MODAL CATAT PENGELUARAN OPERASIONAL DAPUR                */}
      {/* ========================================================= */}
      <ModalDialog
        isOpen={isAddingExpense}
        onClose={() => setIsAddingExpense(false)}
        titleId={`${baseId}-exp-modal-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2 id={`${baseId}-exp-modal-title`} className="font-bold text-slate-900 text-sm">
              Catat Pengeluaran Operasional Dapur
            </h2>
            <button
              type="button"
              onClick={() => setIsAddingExpense(false)}
              className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
              Pilih Cepat Pengeluaran Restoran / Warung:
            </span>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "Gas LPG & Minyak Goreng", cat: "LOGISTIK" },
                { label: "Belanja Bumbu Pasar", cat: "BAHAN_DAPUR" },
                { label: "Gaji Karyawan / Pelayan", cat: "OPERASIONAL" },
                { label: "Listrik, Air & Kebersihan", cat: "OPERASIONAL" },
                { label: "Kemasan Box / Plastik", cat: "BAHAN_DAPUR" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setExpenseTitle(item.label);
                    setExpenseCategory(item.cat);
                  }}
                  className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  + {item.label}
                </button>
              ))}
            </div>
          </div>

          <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-exp-title`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Keterangan Pengeluaran
              </label>
              <input
                id={`${baseId}-exp-title`}
                type="text"
                required
                placeholder="cth: Beli Gas LPG 12kg / Gaji Juru Masak"
                value={expenseTitle}
                onChange={(e) => setExpenseTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${baseId}-exp-amount`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Jumlah Biaya (Rp)
                </label>
                <input
                  id={`${baseId}-exp-amount`}
                  type="number"
                  required
                  min="100"
                  placeholder="cth: 150000"
                  value={expenseCost}
                  onChange={(e) => setExpenseCost(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-exp-cat`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Kategori
                </label>
                <select
                  id={`${baseId}-exp-cat`}
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
                >
                  <option value="BAHAN_DAPUR">Bahan Dapur &amp; Kemasan</option>
                  <option value="OPERASIONAL">Operasional, Sewa &amp; Gaji</option>
                  <option value="LOGISTIK">Gas, BBM &amp; Logistik</option>
                  <option value="LAINNYA">Lain-lain</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={`${baseId}-exp-date`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Tanggal Pengeluaran
              </label>
              <input
                id={`${baseId}-exp-date`}
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628] bg-white"
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-exp-notes`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Catatan Tambahan <span className="text-slate-500 font-normal">(Opsional)</span>
              </label>
              <input
                id={`${baseId}-exp-notes`}
                type="text"
                placeholder="cth: Nota pembelian warung gas"
                value={expenseNotes}
                onChange={(e) => setExpenseNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsAddingExpense(false)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Menyimpan..." : "Simpan Pengeluaran"}
              </button>
            </div>
          </form>
        </div>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus Menu */}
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

      {/* Dialog Konfirmasi Hapus Pengeluaran */}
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

      {/* Dialog Konfirmasi Hapus Riwayat Penjualan Menu */}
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

      {/* Dialog Konfirmasi Hapus Catatan Konsumsi Sendiri */}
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
