"use server";

import type { RestaurantMenuInput } from "./_menu-services/helpers";
import { executeCreateRestaurantMenu } from "./_menu-services/create-menu";
import {
  executeUpdateRestaurantMenu,
  executeDeleteRestaurantMenu,
} from "./_menu-services/update-delete-menu";
import {
  executeRecordMenuSale,
  executeDeleteMenuSale,
  executeRecordSelfConsumption,
  executeDeleteSelfConsumption,
} from "./_menu-services/sales-consumption";
import {
  executeAddIngredientUsageToMenu,
  executeDeleteMenuIngredientUsage,
  executeAddManualIngredient,
} from "./_menu-services/ingredients";

export type { RestaurantMenuInput } from "./_menu-services/helpers";

export async function createRestaurantMenuAction(input: RestaurantMenuInput) {
  return executeCreateRestaurantMenu(input);
}

export async function updateRestaurantMenuAction(
  menuId: string,
  input: Omit<RestaurantMenuInput, "initialSoldCount">
) {
  return executeUpdateRestaurantMenu(menuId, input);
}

export async function deleteRestaurantMenuAction(menuId: string) {
  return executeDeleteRestaurantMenu(menuId);
}

export async function recordMenuSaleAction(input: {
  menuId: string;
  portionsSold: number;
  soldAt?: string;
  notes?: string;
}) {
  return executeRecordMenuSale(input);
}

export async function deleteMenuSaleAction(saleId: string) {
  return executeDeleteMenuSale(saleId);
}

export async function recordSelfConsumptionAction(input: {
  menuId: string;
  portions: number;
  consumedAt?: string;
  notes?: string;
}) {
  return executeRecordSelfConsumption(input);
}

export async function deleteSelfConsumptionAction(consumptionId: string) {
  return executeDeleteSelfConsumption(consumptionId);
}

export async function addIngredientUsageToMenuAction(input: {
  menuId: string;
  ingredientId: string;
  quantityUsed: number;
  addedStock?: number;
  notes?: string;
}) {
  return executeAddIngredientUsageToMenu(input);
}

export async function deleteMenuIngredientUsageAction(usageId: string) {
  return executeDeleteMenuIngredientUsage(usageId);
}

export async function addManualIngredientAction(input: {
  name: string;
  unit: string;
  purchasedQty: number;
  costPerUnit: number;
}) {
  return executeAddManualIngredient(input);
}
