"use server";

import {
  executePlaceMenuOrder,
  type PlaceMenuOrderInput,
} from "./_services/place-order";
import {
  executeConfirmSandboxMenuPayment,
  type ConfirmSandboxPaymentInput,
} from "./_services/sandbox-payment";
import { executeCancelMenuOrder } from "./_services/cancel-order";

export type { SandboxPaymentMethod } from "./_services/helpers";

export async function placeMenuOrderAction(input: PlaceMenuOrderInput) {
  return executePlaceMenuOrder(input);
}

export async function confirmSandboxMenuPaymentAction(
  input: ConfirmSandboxPaymentInput
) {
  return executeConfirmSandboxMenuPayment(input);
}

export async function cancelMenuOrderAction(orderId: string) {
  return executeCancelMenuOrder(orderId);
}
