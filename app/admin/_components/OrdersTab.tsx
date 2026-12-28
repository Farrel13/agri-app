"use client";

import { useState } from "react";
import { getOrderStatusInfo } from "@/lib/formatters";
import type { OrderItem } from "../_types";

interface OrdersTabProps {
  orders: OrderItem[];
}

export default function OrdersTab({ orders }: OrdersTabProps) {
  const [searchOrder, setSearchOrder] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("ALL");

  const filteredOrders = orders.filter((ord) => {
    if (orderStatusFilter !== "ALL" && ord.status !== orderStatusFilter) return false;
    const q = searchOrder.toLowerCase().trim();
    if (!q) return true;
    return (
      ord.orderNumber.toLowerCase().includes(q) ||
      ord.buyer.name.toLowerCase().includes(q) ||
      ord.hub.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-4 shadow-2xs">
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs text-emerald-950">
        <strong>Batasan Role Admin (Mode Read-Only):</strong> Tampilan ini bersifat pengawasan pasif.
        Admin tidak diperkenankan mengintervensi, membatalkan, memblokir akun, atau masuk ke ruang negosiasi
        privat antara penjual dan pembeli selama transaksi berlangsung.
      </div>
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <input
          type="text"
          placeholder="Cari no. pesanan, restoran, atau toko hub..."
          value={searchOrder}
          onChange={(e) => setSearchOrder(e.target.value)}
          className="w-full sm:max-w-sm border border-stone-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
        />

        <select
          aria-label="Filter Status Transaksi"
          value={orderStatusFilter}
          onChange={(e) => setOrderStatusFilter(e.target.value)}
          className="border border-stone-300 rounded-xl px-3 py-2 text-xs font-semibold text-stone-700 bg-white outline-none focus:border-[#143628] cursor-pointer"
        >
          <option value="ALL">Semua Status ({orders.length})</option>
          <option value="MENUNGGU_PEMBAYARAN">Menunggu Pembayaran</option>
          <option value="DIPROSES_HUB">Diproses Hub</option>
          <option value="DIKIRIM">Dalam Pengiriman</option>
          <option value="SELESAI">Selesai</option>
          <option value="DIBATALKAN">Dibatalkan</option>
        </select>
      </div>

      <div className="scroll-fade-x cv-auto overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-stone-500 border-b border-stone-200 text-xs font-semibold">
            <tr>
              <th className="p-3">No. Pesanan</th>
              <th className="p-3">Pembeli (Resto)</th>
              <th className="p-3">Pemasok (Hub)</th>
              <th className="p-3">Metode Bayar</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Nilai Transaksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-stone-400">
                  Tidak ada transaksi yang sesuai dengan pencarian atau filter.
                </td>
              </tr>
            ) : (
              filteredOrders.map((ord) => {
                const statusInfo = getOrderStatusInfo(ord.status);
                return (
                  <tr key={ord.id} className="hover:bg-stone-50 transition">
                    <td className="p-3 font-mono font-semibold text-stone-900">#{ord.orderNumber}</td>
                    <td className="p-3 font-medium text-stone-800">{ord.buyer.name}</td>
                    <td className="p-3 font-medium text-stone-800">{ord.hub.name}</td>
                    <td className="p-3 text-stone-500 font-mono">
                      {ord.payment?.method || "-"} ({ord.payment?.status || "PENDING"})
                    </td>
                    <td className="p-3">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${statusInfo.badgeClass}`}>
                        {statusInfo.label}
                      </span>
                    </td>
                    <td className="p-3 text-right font-bold text-stone-900">
                      Rp {ord.finalAmount.toLocaleString("id-ID")}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
