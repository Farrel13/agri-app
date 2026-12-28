"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  cancelMenuOrderAction,
  confirmSandboxMenuPaymentAction,
  type SandboxPaymentMethod,
} from "@/app/menu/actions";
import type { BuyerMenuOrderView } from "@/lib/restaurant-finance";

export default function BuyerMenuOrdersClient({
  orders,
  isRestaurantUser = false,
  restaurantBalance = 0,
}: {
  orders: BuyerMenuOrderView[];
  isRestaurantUser?: boolean;
  restaurantBalance?: number;
}) {
  const router = useRouter();
  const [currentBalance, setCurrentBalance] = useState(restaurantBalance);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [cancellingOrder, setCancellingOrder] =
    useState<BuyerMenuOrderView | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (orders.length === 0) return null;

  const handleSandboxPay = async (
    order: BuyerMenuOrderView,
    simulateFailure = false
  ) => {
    setProcessingId(order.id);
    const method: SandboxPaymentMethod = isRestaurantUser
      ? "SALDO_PENDAPATAN"
      : order.paymentMethod === "TRANSFER_BANK" ||
        order.paymentMethod === "E_WALLET"
      ? order.paymentMethod
      : "QRIS";

    const res = await confirmSandboxMenuPaymentAction({
      orderId: order.id,
      paymentMethod: method,
      simulateFailure,
    });
    setProcessingId(null);
    if (res.success && typeof res.remainingBalance === "number") {
      setCurrentBalance(res.remainingBalance);
    }
    setFeedback({
      type: res.success ? "success" : "error",
      text: res.message,
    });
    router.refresh();
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancellingOrder) return;
    setProcessingId(cancellingOrder.id);
    const res = await cancelMenuOrderAction(cancellingOrder.id);
    setProcessingId(null);
    if (res.success && res.refundedAmount && res.refundedAmount > 0) {
      setCurrentBalance((prev) => prev + res.refundedAmount!);
    }
    setFeedback({
      type: res.success ? "success" : "error",
      text: res.message,
    });
    setCancellingOrder(null);
    router.refresh();
  };

  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Riwayat Pesanan Menu Anda
          </h2>
          <p className="text-xs text-slate-600">
            Pantau status transaksi, selesaikan pembayaran, atau batalkan
            pesanan (stok menu otomatis kembali ke persediaan).
          </p>
        </div>
        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#143628] border border-emerald-200">
          {orders.length} pesanan
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-[#143628] border border-emerald-200"
              : "bg-rose-50 text-rose-700 border border-rose-200"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {orders.map((order) => {
          const isCancelled =
            order.status === "DIBATALKAN" ||
            order.paymentStatus === "GAGAL" ||
            order.paymentStatus === "REFUND";
          const isPaid = !isCancelled && order.paymentStatus === "LUNAS";

          return (
            <div
              key={order.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono font-bold text-slate-500 block">
                    #{order.orderNumber}
                  </span>
                  <Link
                    href={`/menu/${encodeURIComponent(order.restaurant.username)}`}
                    className="text-sm font-bold text-slate-900 hover:text-[#143628]"
                  >
                    {order.restaurant.name}
                  </Link>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    isPaid
                      ? "bg-emerald-50 text-[#143628] border-emerald-200"
                      : isCancelled
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {isPaid
                    ? order.paymentMethod === "SALDO_PENDAPATAN"
                      ? "LUNAS (Saldo Pendapatan)"
                      : "LUNAS (Sandbox)"
                    : isCancelled
                    ? order.paymentStatus === "REFUND"
                      ? "DIBATALKAN (REFUND)"
                      : "DIBATALKAN"
                    : "MENUNGGU PEMBAYARAN"}
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 text-xs">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between text-slate-700"
                  >
                    <span>
                      {item.menuName} x{item.quantity}
                    </span>
                    <span className="font-semibold">
                      Rp {item.subtotal.toLocaleString("id-ID")}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block text-[11px]">
                    Metode: {order.paymentMethod}
                    {order.sandboxRef ? ` (${order.sandboxRef})` : ""}
                  </span>
                  <span className="font-extrabold text-sm text-emerald-700">
                    Total: Rp {order.totalAmount.toLocaleString("id-ID")}
                  </span>
                </div>

                {!isCancelled && (
                  <div className="flex flex-wrap gap-1.5 justify-end">
                    <button
                      type="button"
                      disabled={processingId === order.id}
                      onClick={() => setCancellingOrder(order)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold border border-rose-200 disabled:opacity-50 cursor-pointer"
                    >
                      Batalkan Pesanan
                    </button>
                    {!isPaid && (
                      <button
                        type="button"
                        disabled={
                          processingId === order.id ||
                          (isRestaurantUser &&
                            currentBalance < order.totalAmount)
                        }
                        onClick={() => handleSandboxPay(order, false)}
                        className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {processingId === order.id
                          ? "Memproses..."
                          : isRestaurantUser
                          ? "Bayar (Potong Saldo)"
                          : "Bayar (Sandbox)"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        isOpen={Boolean(cancellingOrder)}
        title="Batalkan Pesanan Menu?"
        description={`Pesanan #${cancellingOrder?.orderNumber || ""} di ${cancellingOrder?.restaurant.name || "restoran"} akan dibatalkan dan seluruh porsi akan dikembalikan otomatis ke stok persediaan menu.`}
        confirmText="Ya, Batalkan & Kembalikan Stok"
        cancelText="Kembali"
        isDanger
        isLoading={Boolean(cancellingOrder && processingId === cancellingOrder.id)}
        onConfirm={handleConfirmCancelOrder}
        onCancel={() => setCancellingOrder(null)}
      />
    </section>
  );
}
