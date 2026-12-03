"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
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
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  if (orders.length === 0) return null;

  const handleSandboxPay = async (
    order: BuyerMenuOrderView,
    simulateFailure = false,
    overrideMethod?: SandboxPaymentMethod
  ) => {
    setProcessingId(order.id);
    const method: SandboxPaymentMethod =
      overrideMethod ||
      (order.paymentMethod === "TRANSFER_BANK" ||
      order.paymentMethod === "E_WALLET" ||
      order.paymentMethod === "SALDO_PENDAPATAN"
        ? order.paymentMethod
        : "QRIS");

    const res = await confirmSandboxMenuPaymentAction({
      orderId: order.id,
      paymentMethod: method,
      simulateFailure,
    });
    setProcessingId(null);
    setFeedback({
      type: res.success ? "success" : "error",
      text: res.message,
    });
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
            Pantau status transaksi dan selesaikan pembayaran Sandbox yang masih menunggu.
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
          const isPaid = order.paymentStatus === "LUNAS";
          const isFailed = order.paymentStatus === "GAGAL";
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
                      : isFailed
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {isPaid
                    ? order.paymentMethod === "SALDO_PENDAPATAN"
                      ? "LUNAS (Saldo Pendapatan)"
                      : "LUNAS (Sandbox)"
                    : isFailed
                    ? "GAGAL / DIBATALKAN"
                    : "MENUNGGU PEMBAYARAN"}
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 text-xs">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-slate-700">
                    <span>
                      {item.menuName} x{item.quantity}
                    </span>
                    <span className="font-semibold">
                      Rp {item.subtotal.toLocaleString("id-ID")}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block text-[11px]">
                    Metode: {order.paymentMethod}
                    {order.sandboxRef ? ` (${order.sandboxRef})` : ""}
                  </span>
                  <span className="font-extrabold text-sm text-emerald-700">
                    Total: Rp {order.totalAmount.toLocaleString("id-ID")}
                  </span>
                </div>

                {!isPaid && !isFailed && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={processingId === order.id}
                      onClick={() => handleSandboxPay(order, true)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold border border-rose-200 disabled:opacity-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    {isRestaurantUser && restaurantBalance >= order.totalAmount && (
                      <button
                        type="button"
                        disabled={processingId === order.id}
                        onClick={() => handleSandboxPay(order, false, "SALDO_PENDAPATAN")}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Pakai Saldo Menu
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={processingId === order.id}
                      onClick={() => handleSandboxPay(order, false)}
                      className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {processingId === order.id ? "Memproses..." : "Bayar (Sandbox)"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
