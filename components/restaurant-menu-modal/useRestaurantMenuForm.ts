"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  evaluateListingProfitability,
  type ProfitGuardResult,
} from "@/lib/profit-guard";
import { evaluateHppMarkupGuard } from "@/lib/price-mitigation";
import { compressImage } from "@/lib/compressImage";
import {
  createRestaurantMenuAction,
  updateRestaurantMenuAction,
} from "@/app/restoran/menu-actions";
import {
  calculateMenuMetrics,
  type MenuPricingModeType,
  type RestaurantIngredientItem,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";
import type { SelectedIngredientRow } from "./MenuIngredientsSection";
import {
  buildInitialMenuFormSnapshot,
  buildMenuExpenseDetails,
  buildUsedIngredientsPayload,
  computeSelectedIngredientsDetail,
} from "./form-helpers";

export interface UseRestaurantMenuFormParams {
  isOpen: boolean;
  onClose: () => void;
  editingMenu: RestaurantMenuItem | null;
  defaultPricingMode: MenuPricingModeType;
  preselectedIngredient: RestaurantIngredientItem | null;
  ingredients: RestaurantIngredientItem[];
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
  onSuccess?: (message: string) => void;
}

export function useRestaurantMenuForm({
  isOpen,
  onClose,
  editingMenu,
  defaultPricingMode,
  preselectedIngredient,
  ingredients,
  onNotify,
  onSuccess,
}: UseRestaurantMenuFormParams) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [modalAlert, setModalAlert] = useState<string | null>(null);
  const [profitGuardAlert, setProfitGuardAlert] =
    useState<ProfitGuardResult | null>(null);

  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState("MAKANAN");
  const [yieldUnit, setYieldUnit] = useState<"porsi" | "pcs" | "potong">("porsi");
  const [pricingMode, setPricingMode] =
    useState<MenuPricingModeType>(defaultPricingMode);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [unitCostInput, setUnitCostInput] = useState("");
  const [portionProduced, setPortionProduced] = useState("1");
  const [targetMarginPercent, setTargetMarginPercent] = useState("30");
  const [sellingPrice, setSellingPrice] = useState("");
  const [menuStock, setMenuStock] = useState("10");
  const [initialSoldCount, setInitialSoldCount] = useState("0");
  const [menuNotes, setMenuNotes] = useState("");
  const [isClearance, setIsClearance] = useState(false);
  const [clearanceNote, setClearanceNote] = useState("");
  const [priceJustification, setPriceJustification] = useState("");
  const [priceProofUrl, setPriceProofUrl] = useState<string | null>(null);
  const [proofUploading, setProofUploading] = useState(false);
  const [selectedIngredients, setSelectedIngredients] = useState<
    SelectedIngredientRow[]
  >([]);

  const [showExpenseBreakdown, setShowExpenseBreakdown] = useState(false);
  const [mainIngredientCost, setMainIngredientCost] = useState("");
  const [spiceCost, setSpiceCost] = useState("");
  const [gasOilCost, setGasOilCost] = useState("");
  const [packagingCost, setPackagingCost] = useState("");
  const [laborOtherCost, setLaborOtherCost] = useState("");

  const sessionKey = isOpen
    ? `${editingMenu?.id || "new"}_${defaultPricingMode}_${preselectedIngredient?.id || "none"}`
    : "closed";
  const [prevSessionKey, setPrevSessionKey] = useState("closed");

  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    if (isOpen) {
      setModalAlert(null);
      setShowExpenseBreakdown(false);
      setPriceJustification("");
      setPriceProofUrl(null);
      const snap = buildInitialMenuFormSnapshot({
        editingMenu,
        defaultPricingMode,
        preselectedIngredient,
      });
      setMenuName(snap.menuName);
      setMenuCategory(snap.menuCategory);
      setYieldUnit(snap.yieldUnit);
      setPricingMode(snap.pricingMode);
      setExpenseAmount(snap.expenseAmount);
      setUnitCostInput(snap.unitCostInput);
      setPortionProduced(snap.portionProduced);
      setTargetMarginPercent(snap.targetMarginPercent);
      setSellingPrice(snap.sellingPrice);
      setMenuStock(snap.menuStock);
      setInitialSoldCount(snap.initialSoldCount);
      setMenuNotes(snap.menuNotes);
      setIsClearance(snap.isClearance);
      setClearanceNote(snap.clearanceNote);
      setSelectedIngredients(snap.selectedIngredients);
      setMainIngredientCost(snap.mainIngredientCost);
      setSpiceCost(snap.spiceCost);
      setGasOilCost(snap.gasOilCost);
      setPackagingCost(snap.packagingCost);
      setLaborOtherCost(snap.laborOtherCost);
    }
  }

  const availableIngredients = useMemo(
    () => ingredients.filter((i) => i.remainingQty > 0),
    [ingredients]
  );

  const selectedIngredientsDetail = useMemo(
    () => computeSelectedIngredientsDetail(selectedIngredients, ingredients),
    [selectedIngredients, ingredients]
  );

  const selectedIngredientTotalCost = useMemo(
    () => selectedIngredientsDetail.reduce((sum, item) => sum + item.totalCost, 0),
    [selectedIngredientsDetail]
  );

  const hasOverStockIngredient = useMemo(
    () => selectedIngredientsDetail.some((item) => item.isOverStock),
    [selectedIngredientsDetail]
  );

  const breakdownSum = useMemo(
    () =>
      Math.max(0, Number(mainIngredientCost) || 0) +
      Math.max(0, Number(spiceCost) || 0) +
      Math.max(0, Number(gasOilCost) || 0) +
      Math.max(0, Number(packagingCost) || 0) +
      Math.max(0, Number(laborOtherCost) || 0),
    [mainIngredientCost, spiceCost, gasOilCost, packagingCost, laborOtherCost]
  );

  const modalPreview = useMemo(() => {
    const exp = Math.max(
      Math.max(0, Number(expenseAmount) || 0),
      selectedIngredientTotalCost
    );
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

  const hppGuardPreview = useMemo(
    () =>
      evaluateHppMarkupGuard({
        sellingPrice: Number(sellingPrice) || 0,
        hppPokok:
          modalPreview.costPerPortion > 0 ? modalPreview.costPerPortion : null,
        isClearance,
        justification: priceJustification,
        proofUrl: priceProofUrl,
        roleLabel: "Restoran",
      }),
    [sellingPrice, modalPreview.costPerPortion, isClearance, priceJustification, priceProofUrl]
  );

  const notify = (msg: { type: "success" | "error"; text: string }) => {
    if (msg.type === "error") setModalAlert(msg.text);
    onNotify?.(msg);
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPriceProofUrl(null);
      return;
    }
    try {
      setProofUploading(true);
      const compressed = await compressImage(file, 800, 800, 0.7);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setPriceProofUrl(reader.result);
        setProofUploading(false);
      };
      reader.onerror = () => setProofUploading(false);
      reader.readAsDataURL(compressed);
    } catch {
      setProofUploading(false);
    }
  };

  const syncIngredientCosts = (
    nextSelected: SelectedIngredientRow[],
    portionsStr = portionProduced
  ) => {
    let ingCostSum = 0;
    for (const row of nextSelected) {
      const ing = ingredients.find((i) => i.id === row.ingredientId);
      const qty = Math.max(0, Number(row.quantityUsed) || 0);
      if (ing && qty > 0) ingCostSum += Math.round(qty * ing.costPerUnit);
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
    const target =
      availableIngredients.find(
        (ing) => !selectedIngredients.some((s) => s.ingredientId === ing.id)
      ) || availableIngredients[0];
    if (!target) {
      notify({
        type: "error",
        text: "Bahan untuk menu tidak ada! Selesaikan pesanan bahan Hub atau tambah stok bahan terlebih dahulu.",
      });
      return;
    }
    setModalAlert(null);
    const defaultQty = target.remainingQty >= 1 ? "1" : String(target.remainingQty);
    const next = [...selectedIngredients, { ingredientId: target.id, quantityUsed: defaultQty }];
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const handleChangeIngredientRow = (idx: number, patch: Partial<SelectedIngredientRow>) => {
    setModalAlert(null);
    const next = selectedIngredients.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const handleRemoveIngredientRow = (idx: number) => {
    const next = selectedIngredients.filter((_, i) => i !== idx);
    setSelectedIngredients(next);
    syncIngredientCosts(next);
  };

  const handleUnitCostChange = (val: string) => {
    setUnitCostInput(val);
    const portions = Math.max(1, Number(portionProduced) || 1);
    setExpenseAmount(String(Math.max(0, Number(val) || 0) * portions));
  };

  const handlePortionProducedChange = (val: string) => {
    setPortionProduced(val);
    if (pricingMode === "BIASA_HITUNG" && unitCostInput !== "") {
      const portions = Math.max(1, Number(val) || 1);
      setExpenseAmount(String(Math.max(0, Number(unitCostInput) || 0) * portions));
    }
  };

  const handleTotalExpenseChange = (val: string) => {
    setExpenseAmount(val);
    const portions = Math.max(1, Number(portionProduced) || 1);
    setUnitCostInput(String(Math.round(Math.max(0, Number(val) || 0) / portions)));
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
    const margin = marginOverride ?? Math.max(0, Number(targetMarginPercent) || 0);
    if (marginOverride !== undefined) setTargetMarginPercent(String(marginOverride));
    if (modalPreview.costPerPortion <= 0) {
      notify({
        type: "error",
        text: "Isi pengeluaran/bahan menu terlebih dahulu untuk menghitung harga jual.",
      });
      return;
    }
    setSellingPrice(String(Math.round(modalPreview.costPerPortion * (1 + margin / 100))));
  };

  const executeSubmitMenu = async (overrideSellingPrice?: number) => {
    setSubmitting(true);
    setProfitGuardAlert(null);

    const finalSellingPrice =
      overrideSellingPrice !== undefined ? overrideSellingPrice : Number(sellingPrice) || 0;

    const details = buildMenuExpenseDetails({
      mainIngredientCost,
      selectedIngredientTotalCost,
      spiceCost,
      gasOilCost,
      packagingCost,
      laborOtherCost,
      targetMarginPercent,
      unitCostInput,
    });
    const usedIngredients = buildUsedIngredientsPayload(
      Boolean(editingMenu),
      selectedIngredientsDetail
    );
    const finalExpenseAmount = Math.max(Number(expenseAmount) || 0, selectedIngredientTotalCost);

    const res = editingMenu
      ? await updateRestaurantMenuAction(editingMenu.id, {
          name: menuName,
          category: menuCategory,
          yieldUnit,
          pricingMode,
          expenseAmount: Number(expenseAmount) || 0,
          expenseDetails: details,
          portionProduced: Number(portionProduced) || 1,
          sellingPrice: finalSellingPrice,
          stock: Math.max(0, Math.floor(Number(menuStock) || 0)),
          notes: menuNotes,
          isClearance,
          clearanceNote: isClearance ? clearanceNote : undefined,
          priceJustification: !isClearance ? priceJustification : undefined,
          priceProofUrl: !isClearance ? priceProofUrl : undefined,
        })
      : await createRestaurantMenuAction({
          name: menuName,
          category: menuCategory,
          yieldUnit,
          pricingMode,
          expenseAmount: finalExpenseAmount,
          expenseDetails: details,
          portionProduced: Number(portionProduced) || 1,
          sellingPrice: finalSellingPrice,
          stock: Math.max(0, Math.floor(Number(menuStock) || 0)),
          initialSoldCount: Number(initialSoldCount) || 0,
          notes: menuNotes,
          usedIngredients,
          priceJustification,
          priceProofUrl,
        });

    setSubmitting(false);
    if (res.success) {
      onNotify?.({ type: "success", text: res.message });
      onSuccess?.(res.message);
      onClose();
      router.refresh();
    } else {
      notify({ type: "error", text: res.message });
    }
  };

  const handleSubmitMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalAlert(null);

    if (!editingMenu) {
      if (availableIngredients.length === 0) {
        notify({
          type: "error",
          text: "Bahan untuk menu tidak ada! Selesaikan pesanan bahan dari Hub atau tambah stok bahan dapur terlebih dahulu.",
        });
        return;
      }
      if (selectedIngredientsDetail.filter((i) => i.quantityUsed > 0).length === 0) {
        notify({
          type: "error",
          text: "Bahan untuk menu belum dipilih. Pilih minimal 1 bahan pokok dari stok restoran sebelum menyimpan menu.",
        });
        return;
      }
      if (hasOverStockIngredient) {
        notify({
          type: "error",
          text: "Jumlah bahan pokok yang dipakai melebihi sisa stok yang tersedia.",
        });
        return;
      }
    }

    if (!isClearance) {
      const evaluation = evaluateListingProfitability({
        unitCost: modalPreview.costPerPortion,
        sellingPrice: Number(sellingPrice) || 0,
        estimatedOpsPct: 15,
        targetNetMarginPct: 30,
        roundStep: 500,
        unitLabel: yieldUnit,
      });
      if (evaluation.needsAdjustment) {
        setProfitGuardAlert(evaluation);
        return;
      }
    }

    await executeSubmitMenu();
  };

  return {
    submitting, modalAlert, setModalAlert, profitGuardAlert, setProfitGuardAlert,
    menuName, setMenuName, menuCategory, setMenuCategory, yieldUnit, setYieldUnit,
    pricingMode, setPricingMode, expenseAmount, unitCostInput, portionProduced,
    targetMarginPercent, setTargetMarginPercent, sellingPrice, setSellingPrice,
    menuStock, setMenuStock, initialSoldCount, setInitialSoldCount, menuNotes, setMenuNotes,
    isClearance, setIsClearance, clearanceNote, setClearanceNote,
    priceJustification, setPriceJustification, priceProofUrl, proofUploading,
    selectedIngredients, showExpenseBreakdown, setShowExpenseBreakdown,
    mainIngredientCost, setMainIngredientCost, spiceCost, setSpiceCost,
    gasOilCost, setGasOilCost, packagingCost, setPackagingCost, laborOtherCost, setLaborOtherCost,
    availableIngredients, selectedIngredientsDetail, selectedIngredientTotalCost,
    breakdownSum, modalPreview, hppGuardPreview,
    handleProofFileChange, handleAddIngredientRow, handleChangeIngredientRow,
    handleRemoveIngredientRow, handleUnitCostChange, handlePortionProducedChange,
    handleTotalExpenseChange, handleApplyBreakdown, handleApplyRecommendedPrice,
    executeSubmitMenu, handleSubmitMenu,
  };
}
