import type {
  MenuExpenseDetails,
  MenuIngredientInput,
  MenuPricingModeType,
  RestaurantIngredientItem,
  RestaurantMenuItem,
} from "@/lib/restaurant-finance";
import type { SelectedIngredientRow } from "./MenuIngredientsSection";

export function computeSelectedIngredientsDetail(
  selectedIngredients: SelectedIngredientRow[],
  ingredients: RestaurantIngredientItem[]
) {
  return selectedIngredients
    .map((row) => {
      const ing = ingredients.find((i) => i.id === row.ingredientId);
      const qty = Math.max(0, Number(row.quantityUsed) || 0);
      return {
        ingredientId: row.ingredientId,
        ingredient: ing || null,
        name: ing?.name || "Bahan",
        unit: ing?.unit || "unit",
        unitCost: ing?.costPerUnit || 0,
        remainingQty: ing?.remainingQty || 0,
        quantityUsed: qty,
        totalCost: ing ? Math.round(qty * ing.costPerUnit) : 0,
        isOverStock: ing ? qty > ing.remainingQty : false,
      };
    })
    .filter((item) => item.ingredient !== null);
}

export function buildMenuExpenseDetails(params: {
  mainIngredientCost: string;
  selectedIngredientTotalCost: number;
  spiceCost: string;
  gasOilCost: string;
  packagingCost: string;
  laborOtherCost: string;
  targetMarginPercent: string;
  unitCostInput: string;
}): MenuExpenseDetails {
  return {
    mainIngredientCost: Math.max(
      0,
      Number(params.mainIngredientCost) || 0,
      params.selectedIngredientTotalCost
    ),
    spiceCost: Math.max(0, Number(params.spiceCost) || 0),
    gasOilCost: Math.max(0, Number(params.gasOilCost) || 0),
    packagingCost: Math.max(0, Number(params.packagingCost) || 0),
    laborOtherCost: Math.max(0, Number(params.laborOtherCost) || 0),
    targetMarginPercent: Math.max(0, Number(params.targetMarginPercent) || 0),
    unitCostInput: Math.max(0, Number(params.unitCostInput) || 0),
  };
}

export function buildUsedIngredientsPayload(
  isEditing: boolean,
  details: Array<{ ingredientId: string; quantityUsed: number }>
): MenuIngredientInput[] {
  if (isEditing) return [];
  return details
    .filter((item) => item.quantityUsed > 0)
    .map((item) => ({
      ingredientId: item.ingredientId,
      quantityUsed: item.quantityUsed,
    }));
}

export interface MenuFormSnapshot {
  menuName: string;
  menuCategory: string;
  yieldUnit: "porsi" | "pcs" | "potong";
  pricingMode: MenuPricingModeType;
  expenseAmount: string;
  unitCostInput: string;
  portionProduced: string;
  targetMarginPercent: string;
  sellingPrice: string;
  menuStock: string;
  initialSoldCount: string;
  menuNotes: string;
  isClearance: boolean;
  clearanceNote: string;
  selectedIngredients: SelectedIngredientRow[];
  mainIngredientCost: string;
  spiceCost: string;
  gasOilCost: string;
  packagingCost: string;
  laborOtherCost: string;
}

export function buildInitialMenuFormSnapshot(params: {
  editingMenu: RestaurantMenuItem | null;
  defaultPricingMode: MenuPricingModeType;
  preselectedIngredient: RestaurantIngredientItem | null;
}): MenuFormSnapshot {
  const { editingMenu, defaultPricingMode, preselectedIngredient } = params;

  if (editingMenu) {
    const det = editingMenu.expenseDetails || {};
    return {
      menuName: editingMenu.name,
      menuCategory: editingMenu.category,
      yieldUnit:
        editingMenu.yieldUnit === "pcs" || editingMenu.yieldUnit === "potong"
          ? editingMenu.yieldUnit
          : "porsi",
      pricingMode: editingMenu.pricingMode,
      expenseAmount: String(editingMenu.expenseAmount),
      portionProduced: String(editingMenu.portionProduced),
      sellingPrice: String(editingMenu.sellingPrice),
      menuStock: String(editingMenu.stock),
      initialSoldCount: String(editingMenu.soldCount),
      menuNotes: editingMenu.notes || "",
      isClearance: Boolean(editingMenu.isClearance),
      clearanceNote: editingMenu.clearanceNote || "",
      selectedIngredients: [],
      mainIngredientCost: det.mainIngredientCost ? String(det.mainIngredientCost) : "",
      spiceCost: det.spiceCost ? String(det.spiceCost) : "",
      gasOilCost: det.gasOilCost ? String(det.gasOilCost) : "",
      packagingCost: det.packagingCost ? String(det.packagingCost) : "",
      laborOtherCost: det.laborOtherCost ? String(det.laborOtherCost) : "",
      targetMarginPercent:
        det.targetMarginPercent !== undefined ? String(det.targetMarginPercent) : "30",
      unitCostInput: det.unitCostInput
        ? String(det.unitCostInput)
        : editingMenu.portionProduced > 0
        ? String(Math.round(editingMenu.expenseAmount / editingMenu.portionProduced))
        : String(editingMenu.expenseAmount),
    };
  }

  if (preselectedIngredient) {
    const defaultQty =
      preselectedIngredient.remainingQty >= 1
        ? "1"
        : String(preselectedIngredient.remainingQty);
    const ingCost = Math.round(
      (Number(defaultQty) || 0) * preselectedIngredient.costPerUnit
    );
    return {
      menuName: "",
      menuCategory: "MAKANAN",
      yieldUnit: "potong",
      pricingMode: "BELUM_BIASA",
      portionProduced: "10",
      menuStock: "10",
      initialSoldCount: "0",
      targetMarginPercent: "30",
      sellingPrice: "",
      menuNotes: "",
      isClearance: false,
      clearanceNote: "",
      selectedIngredients: [
        { ingredientId: preselectedIngredient.id, quantityUsed: defaultQty },
      ],
      mainIngredientCost: ingCost > 0 ? String(ingCost) : "",
      expenseAmount: ingCost > 0 ? String(ingCost) : "",
      unitCostInput: ingCost > 0 ? String(Math.round(ingCost / 10)) : "",
      spiceCost: "",
      gasOilCost: "",
      packagingCost: "",
      laborOtherCost: "",
    };
  }

  return {
    menuName: "",
    menuCategory: "MAKANAN",
    yieldUnit: "porsi",
    pricingMode: defaultPricingMode,
    expenseAmount: "",
    unitCostInput: "",
    portionProduced: "1",
    targetMarginPercent: "30",
    sellingPrice: "",
    menuStock: "10",
    initialSoldCount: "0",
    menuNotes: "",
    isClearance: false,
    clearanceNote: "",
    selectedIngredients: [],
    mainIngredientCost: "",
    spiceCost: "",
    gasOilCost: "",
    packagingCost: "",
    laborOtherCost: "",
  };
}
