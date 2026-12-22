"use client";

import React, { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AiPricingAdvisorBox from "@/components/AiPricingAdvisorBox";
import ModalDialog from "@/components/ModalDialog";
import ProfitGuardAlert from "@/components/ProfitGuardAlert";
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
  type MenuExpenseDetails,
  type MenuIngredientInput,
  type MenuPricingModeType,
  type RestaurantIngredientItem,
  type RestaurantMenuItem,
} from "@/lib/restaurant-finance";

export interface RestaurantMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMenu?: RestaurantMenuItem | null;
  defaultPricingMode?: MenuPricingModeType;
  preselectedIngredient?: RestaurantIngredientItem | null;
  ingredients: RestaurantIngredientItem[];
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
  onSuccess?: (message: string) => void;
}

export default function RestaurantMenuModal({
  isOpen,
  onClose,
  editingMenu = null,
  defaultPricingMode = "BELUM_BIASA",
  preselectedIngredient = null,
  ingredients,
  onNotify,
  onSuccess,
}: RestaurantMenuModalProps) {
  const router = useRouter();
  const baseId = useId();

  const [submitting, setSubmitting] = useState(false);
  const [modalAlert, setModalAlert] = useState<string | null>(null);
  const [profitGuardAlert, setProfitGuardAlert] = useState<ProfitGuardResult | null>(null);

  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState("MAKANAN");
  const [yieldUnit, setYieldUnit] = useState<"porsi" | "pcs" | "potong">("porsi");
  const [pricingMode, setPricingMode] = useState<MenuPricingModeType>(defaultPricingMode);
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
    Array<{ ingredientId: string; quantityUsed: string }>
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
      if (editingMenu) {
        const det = editingMenu.expenseDetails || {};
        setMenuName(editingMenu.name);
        setMenuCategory(editingMenu.category);
        setYieldUnit(
          editingMenu.yieldUnit === "pcs" || editingMenu.yieldUnit === "potong"
            ? editingMenu.yieldUnit
            : "porsi"
        );
        setPricingMode(editingMenu.pricingMode);
        setExpenseAmount(String(editingMenu.expenseAmount));
        setPortionProduced(String(editingMenu.portionProduced));
        setSellingPrice(String(editingMenu.sellingPrice));
        setMenuStock(String(editingMenu.stock));
        setInitialSoldCount(String(editingMenu.soldCount));
        setMenuNotes(editingMenu.notes || "");
        setIsClearance(Boolean(editingMenu.isClearance));
        setClearanceNote(editingMenu.clearanceNote || "");
        setPriceJustification("");
        setPriceProofUrl(null);
        setSelectedIngredients([]);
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
            : editingMenu.portionProduced > 0
            ? String(Math.round(editingMenu.expenseAmount / editingMenu.portionProduced))
            : String(editingMenu.expenseAmount)
        );
      } else if (preselectedIngredient) {
        const defaultQty =
          preselectedIngredient.remainingQty >= 1
            ? "1"
            : String(preselectedIngredient.remainingQty);
        const ingCost = Math.round(
          (Number(defaultQty) || 0) * preselectedIngredient.costPerUnit
        );
        setMenuName("");
        setMenuCategory("MAKANAN");
        setYieldUnit("potong");
        setPricingMode("BELUM_BIASA");
        setPortionProduced("10");
        setMenuStock("10");
        setInitialSoldCount("0");
        setTargetMarginPercent("30");
        setSellingPrice("");
        setMenuNotes("");
        setIsClearance(false);
        setClearanceNote("");
        setPriceJustification("");
        setPriceProofUrl(null);
        setSelectedIngredients([
          { ingredientId: preselectedIngredient.id, quantityUsed: defaultQty },
        ]);
        setMainIngredientCost(ingCost > 0 ? String(ingCost) : "");
        setExpenseAmount(ingCost > 0 ? String(ingCost) : "");
        setUnitCostInput(ingCost > 0 ? String(Math.round(ingCost / 10)) : "");
        setSpiceCost("");
        setGasOilCost("");
        setPackagingCost("");
        setLaborOtherCost("");
      } else {
        setMenuName("");
        setMenuCategory("MAKANAN");
        setYieldUnit("porsi");
        setPricingMode(defaultPricingMode);
        setExpenseAmount("");
        setUnitCostInput("");
        setPortionProduced("1");
        setTargetMarginPercent("30");
        setSellingPrice("");
        setMenuStock("10");
        setInitialSoldCount("0");
        setMenuNotes("");
        setIsClearance(false);
        setClearanceNote("");
        setPriceJustification("");
        setPriceProofUrl(null);
        setSelectedIngredients([]);
        setMainIngredientCost("");
        setSpiceCost("");
        setGasOilCost("");
        setPackagingCost("");
        setLaborOtherCost("");
      }
    }
  }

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

  const breakdownSum = useMemo(() => {
    return (
      Math.max(0, Number(mainIngredientCost) || 0) +
      Math.max(0, Number(spiceCost) || 0) +
      Math.max(0, Number(gasOilCost) || 0) +
      Math.max(0, Number(packagingCost) || 0) +
      Math.max(0, Number(laborOtherCost) || 0)
    );
  }, [mainIngredientCost, spiceCost, gasOilCost, packagingCost, laborOtherCost]);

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

  const hppGuardPreview = useMemo(() => {
    return evaluateHppMarkupGuard({
      sellingPrice: Number(sellingPrice) || 0,
      hppPokok: modalPreview.costPerPortion > 0 ? modalPreview.costPerPortion : null,
      isClearance,
      justification: priceJustification,
      proofUrl: priceProofUrl,
      roleLabel: "Restoran",
    });
  }, [sellingPrice, modalPreview.costPerPortion, isClearance, priceJustification, priceProofUrl]);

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
        if (typeof reader.result === "string") {
          setPriceProofUrl(reader.result);
        }
        setProofUploading(false);
      };
      reader.onerror = () => setProofUploading(false);
      reader.readAsDataURL(compressed);
    } catch {
      setProofUploading(false);
    }
  };

  const notify = (msg: { type: "success" | "error"; text: string }) => {
    if (msg.type === "error") {
      setModalAlert(msg.text);
    }
    onNotify?.(msg);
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

  const handleChangeIngredientRow = (
    idx: number,
    patch: Partial<{ ingredientId: string; quantityUsed: string }>
  ) => {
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
      notify({
        type: "error",
        text: "Isi minimal satu rincian biaya bahan menu terlebih dahulu.",
      });
      return;
    }
    handleTotalExpenseChange(String(breakdownSum));
    setShowExpenseBreakdown(false);
  };

  const handleApplyRecommendedPrice = (marginOverride?: number) => {
    const margin = marginOverride ?? Math.max(0, Number(targetMarginPercent) || 0);
    if (marginOverride !== undefined) {
      setTargetMarginPercent(String(marginOverride));
    }
    const costPerPortion = modalPreview.costPerPortion;
    if (costPerPortion <= 0) {
      notify({
        type: "error",
        text: "Isi pengeluaran/bahan menu terlebih dahulu untuk menghitung harga jual.",
      });
      return;
    }
    const suggested = Math.round(costPerPortion * (1 + margin / 100));
    setSellingPrice(String(suggested));
  };

  const executeSubmitMenu = async (overrideSellingPrice?: number) => {
    setSubmitting(true);
    setProfitGuardAlert(null);

    const finalSellingPrice =
      overrideSellingPrice !== undefined
        ? overrideSellingPrice
        : Number(sellingPrice) || 0;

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

      const validSelected = selectedIngredientsDetail.filter((item) => item.quantityUsed > 0);
      if (validSelected.length === 0) {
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

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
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
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
            aria-label="Tutup dialog"
          >
            ✕
          </button>
        </div>

        {/* Alert bila bahan untuk menu tidak ada */}
        {!editingMenu && availableIngredients.length === 0 && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3 text-xs space-y-1"
          >
            <p className="font-bold">⚠️ Bahan untuk menu tidak ada!</p>
            <p className="text-[11px] leading-relaxed">
              Belum ada stok bahan pokok yang sampai/tersedia di restoran Anda. Selesaikan pesanan
              bahan baku dari Hub atau tambah stok bahan manual pada panel{" "}
              <strong>Stok Bahan Pokok</strong> terlebih dahulu sebelum membuat menu.
            </p>
          </div>
        )}

        {modalAlert && (
          <div
            role="alert"
            className="bg-rose-600 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
          >
            <span>{modalAlert}</span>
            <button
              type="button"
              onClick={() => setModalAlert(null)}
              className="text-white/80 hover:text-white font-bold cursor-pointer"
              aria-label="Tutup peringatan"
            >
              ✕
            </button>
          </div>
        )}

        <form method="POST" onSubmit={handleSubmitMenu} className="space-y-4">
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
                    Hitung modal per {yieldUnit} &amp; target margin untuk menetapkan harga jual.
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
                    Hitung langsung dari bahan &amp; pengeluaran per menu jadi pendapatan.
                  </span>
                </div>
              </label>
            </div>
          </fieldset>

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
                placeholder="cth: Nasi Goreng Spesial / Ayam Potong"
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

          {/* Bahan Pokok dari Stok yang Dibeli */}
          {!editingMenu ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Bahan Pokok dari Stok Restoran <span className="text-rose-700">*</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Pilih bahan yang sudah sampai di restoran. Stok berkurang otomatis &amp; menjadi
                    acuan HPP.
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
                <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-dashed border-rose-300 rounded-lg px-3 py-2">
                  Bahan untuk menu tidak ada. Selesaikan pesanan Hub atau tambah stok bahan manual
                  terlebih dahulu.
                </p>
              ) : selectedIngredients.length === 0 ? (
                <p className="text-[11px] text-slate-600 bg-white border border-dashed border-slate-300 rounded-lg px-3 py-2">
                  Klik <strong>+ Pakai Bahan Stok</strong> untuk memilih bahan baku yang dipakai
                  membuat menu ini (wajib minimal 1 bahan).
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

          {/* Bagian Pengeluaran / Modal */}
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
                    Modal per {yieldUnit} (Rp)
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
                    Jumlah {yieldUnit} (Batch)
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
                  1. Pengeluaran &amp; Hasil Batch Menu Ini
                </span>
                <button
                  type="button"
                  onClick={() => setShowExpenseBreakdown((v) => !v)}
                  className="text-[11px] font-bold text-[#143628] underline cursor-pointer"
                >
                  {showExpenseBreakdown ? "Tutup Rincian Tambahan" : "Tambah Rincian Biaya Lain"}
                </button>
              </div>

              {showExpenseBreakdown && (
                <div className="bg-white border border-amber-200 rounded-lg p-3 space-y-2.5">
                  <p className="text-[11px] text-slate-600">
                    Masukkan rincian biaya tambahan di luar bahan baku stok (opsional):
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor={`${baseId}-ing-main`}
                        className="block text-[10px] font-medium text-slate-600 mb-0.5"
                      >
                        Bahan Utama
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
                    Total HPP / Pengeluaran Batch (Rp) <span className="text-rose-700">*</span>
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
                    Estimasi Jadi Berapa {yieldUnit}?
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
                </div>
              </div>
            </div>
          )}

          {/* Bagian Harga Jual & AI Gemini */}
          <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 space-y-3">
            <div className="text-xs font-bold text-[#143628]">
              2. Harga Jual per{" "}
              {yieldUnit === "pcs" ? "Pcs" : yieldUnit === "potong" ? "Potong" : "Menu / Porsi"}{" "}
              &amp; Rekomendasi AI
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${baseId}-selling-price`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Harga Jual per {yieldUnit} (Rp / {yieldUnit}){" "}
                  <span className="text-rose-700">*</span>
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
                      <strong>Rp {modalPreview.costPerPortion.toLocaleString("id-ID")}</strong>. Saran
                      (+{targetMarginPercent}%):{" "}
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
                    max="1000000"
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
                      Sudah Terjual Berapa {yieldUnit}?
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
                    <span className="text-[11px] text-slate-600">Terjual Saat Ini</span>
                    <span className="text-sm font-bold text-slate-900">
                      {editingMenu.soldCount} {yieldUnit}
                    </span>
                  </div>
                )}
              </div>
            </div>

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
                  onNotify?.({
                    type: "success",
                    text: `Harga jual diisi Rp ${price.toLocaleString("id-ID")} dari rekomendasi AI (${labelInfo}).`,
                  });
                }
              }}
            />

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
                  <span className="text-slate-600 block text-[11px]">Titik Balik Modal (BEP)</span>
                  <span className="font-bold text-slate-900">
                    {modalPreview.bepPortions > 0
                      ? `${modalPreview.bepPortions} ${yieldUnit} terjual`
                      : "—"}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="bg-slate-50 rounded-md p-2">
                  <span className="text-[10px] text-slate-600 block">
                    Total Pendapatan ({modalPreview.soldInput} {yieldUnit} terjual)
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
                    Jika Semua {modalPreview.portionsInput} {yieldUnit} Laku Terjual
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

          {editingMenu && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isClearance}
                  onChange={(e) => setIsClearance(e.target.checked)}
                  className="mt-0.5 accent-[#143628]"
                />
                <div>
                  <span className="block text-xs font-bold text-amber-900">
                    🏷️ Mode Diskon Tutup Restoran / Cuci Gudang (Anti Food Waste)
                  </span>
                  <span className="block text-[11px] text-amber-800">
                    Jual porsi sisa menjelang tutup di harga hemat (boleh di bawah margin normal untuk tutup biaya bahan). Harga wajib lebih rendah dari harga normal terkunci (Rp{" "}
                    {(
                      (editingMenu.isClearance && editingMenu.normalPriceBeforeClearance) ||
                      editingMenu.sellingPrice
                    ).toLocaleString("id-ID")}
                    ).
                  </span>
                </div>
              </label>
              {isClearance && (
                <input
                  type="text"
                  value={clearanceNote}
                  onChange={(e) => setClearanceNote(e.target.value)}
                  placeholder="cth: Promo tutup restoran mulai jam 20.00 • Stok porsi sisa hari ini"
                  className="w-full border border-amber-300 bg-white rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              )}
            </div>
          )}

          {!isClearance && hppGuardPreview.exceeds25Pct && (
            <div className="rounded-lg border border-rose-300 bg-rose-50/80 p-3 space-y-2 text-xs">
              <p className="font-bold text-rose-900">
                🚨 Margin Jual +{hppGuardPreview.hppMarkupPct}% Melebihi Batas +25% dari HPP Pokok
              </p>
              <p className="text-[11px] text-rose-800">
                Wajib melampirkan <strong>bukti kuat</strong> (catatan detail min. 15 karakter + unggah foto/nota biaya). Notifikasi pengawasan akan dikirim otomatis ke Dashboard Admin; manipulasi harga dapat dikenakan pemblokiran akun &amp; toko.
              </p>
              <input
                type="text"
                required
                minLength={15}
                value={priceJustification}
                onChange={(e) => setPriceJustification(e.target.value)}
                placeholder="cth: Biaya gas, kemasan khusus, dan bahan bumbu premium naik signifikan"
                className="w-full border border-rose-300 bg-white rounded-lg p-2 text-xs outline-none focus:border-rose-600"
              />
              <div>
                <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                  Unggah Foto / Nota Bukti Kuat (Wajib)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProofFileChange}
                  disabled={proofUploading}
                  className="w-full text-[11px] text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-rose-200/80 file:text-rose-900 cursor-pointer"
                />
                {proofUploading && (
                  <span className="text-[10px] text-rose-700 mt-1 block">Mengompres bukti nota...</span>
                )}
                {priceProofUrl && !proofUploading && (
                  <span className="text-[10px] text-emerald-700 font-semibold mt-1 block">
                    ✓ Bukti nota berhasil dilampirkan
                  </span>
                )}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor={`${baseId}-menu-notes`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Catatan / Deskripsi Menu <span className="text-slate-500 font-normal">(Opsional)</span>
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

          {profitGuardAlert && (
            <ProfitGuardAlert
              evaluation={profitGuardAlert}
              loading={submitting}
              onUseRecommendedAndSubmit={() => {
                const rec = profitGuardAlert.recommendedPrice;
                setSellingPrice(String(rec));
                executeSubmitMenu(rec);
              }}
              onApplyRecommendedOnly={() => {
                setSellingPrice(String(profitGuardAlert.recommendedPrice));
                setProfitGuardAlert(null);
              }}
              onKeepCurrentAndSubmit={() => executeSubmitMenu()}
              onDismiss={() => setProfitGuardAlert(null)}
            />
          )}

          <div className="flex gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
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
  );
}
