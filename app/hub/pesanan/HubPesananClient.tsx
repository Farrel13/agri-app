"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  dispatchOrderAction,
  updateOrderStatusAction,
  verifyOrderPaymentAction,
} from "./actions";
import { getOrderStatusInfo } from "@/lib/formatters";
import ModalDialog from "@/components/ModalDialog";
import ConfirmDialog from "@/components/ConfirmDialog";

interface OrderItem {
  id: string;
  quantity: number;
  pricePerUnit: number;
  subtotal: number;
  product: {
    id: string;
    name: string;
    unit: string;
    priceFarmer: number;
    originPriceFarmer?: number | null;
  };
}

interface OrderData {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: number;
  deliveryFee: number;
  finalAmount: number;
  notes?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
  vehicleNumber?: string | null;
  estimatedArrival?: string | null;
  createdAt: Date | string;
  buyer: { id: string; name: string; email?: string | null };
  deliveryAddress?: {
    label: string;
    recipientName: string;
    phoneNumber: string;
    street: string;
    city: string;
  } | null;
  payment?: {
    method: string;
    status: string;
    amount: number;
  } | null;
  items: OrderItem[];
  orderCost: number;
  orderProfit: number;
}

interface HubPesananClientProps {
  initialOrders: OrderData[];
  financialStats?: {
    totalOrders: number;
    completedOrdersCount: number;
    totalRevenue: number;
    totalFarmerCost: number;
    netProfit: number;
    profitMarginPercent: number;
  };
}

export default function HubPesananClient({
  initialOrders,
}: HubPesananClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderData[]>(initialOrders);
  const [prevInitialOrders, setPrevInitialOrders] = useState<OrderData[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; success: boolean } | null>(null);

  if (initialOrders !== prevInitialOrders) {
    setPrevInitialOrders(initialOrders);
    setOrders(initialOrders);
  }

  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => setMsg(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [msg]);

  // Ringkasan Finansial Reaktif secara Real-Time berdasarkan state pesanan aktif
  const stats = useMemo(() => {
    let totalRevenue = 0;
    let totalFarmerCost = 0;
    let completedOrdersCount = 0;
    let cancelledOrdersCount = 0;

    for (const ord of orders) {
      if (ord.status === "SELESAI") {
        completedOrdersCount++;
      }
      if (ord.status === "DIBATALKAN") {
        cancelledOrdersCount++;
        continue;
      }

      // Hitung omzet jika sudah lunas atau dalam proses pemenuhan hub / dikirim / selesai
      const isCounted =
        ord.payment?.status === "LUNAS" || ["DIPROSES_HUB", "DIKIRIM", "SELESAI"].includes(ord.status);

      if (isCounted) {
        let orderCost = 0;
        let orderRevenue = 0;
        for (const it of ord.items) {
          orderRevenue += it.subtotal;
          const unitCost = it.product?.originPriceFarmer ?? it.product?.priceFarmer ?? 0;
          orderCost += it.quantity * unitCost;
        }
        totalRevenue += orderRevenue;
        totalFarmerCost += orderCost;
      }
    }

    const netProfit = totalRevenue - totalFarmerCost;
    const profitMarginPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    return {
      totalOrders: orders.length - cancelledOrdersCount,
      completedOrdersCount,
      cancelledOrdersCount,
      totalRevenue,
      totalFarmerCost,
      netProfit,
      profitMarginPercent: Math.round(profitMarginPercent * 10) / 10,
    };
  }, [orders]);

  // State Modal Pengiriman & Kurir
  const [dispatchingOrder, setDispatchingOrder] = useState<OrderData | null>(null);
  const [courierName, setCourierName] = useState("");
  const [courierPhone, setCourierPhone] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [estimatedArrival, setEstimatedArrival] = useState("45 Menit");
  const [isSubmittingDispatch, setIsSubmittingDispatch] = useState(false);

  // State Modal Cetak Surat Jalan & Konfirmasi Batal
  const [printOrder, setPrintOrder] = useState<OrderData | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<OrderData | null>(null);

  const handleConfirmCancelOrder = async () => {
    if (!cancellingOrder) return;
    try {
      setLoadingId(cancellingOrder.id);
      setMsg(null);
      const res = await updateOrderStatusAction(cancellingOrder.id, "DIBATALKAN");
      if (res.success) {
        setMsg({ text: res.message, success: true });
        setOrders((prev) =>
          prev.map((o) =>
            o.id === cancellingOrder.id
              ? {
                  ...o,
                  status: "DIBATALKAN",
                  orderCost: 0,
                  orderProfit: 0,
                  payment: o.payment
                    ? {
                        ...o.payment,
                        status: o.payment.status === "LUNAS" ? "REFUND" : "GAGAL",
                      }
                    : o.payment,
                }
              : o
          )
        );
        router.refresh();
      } else {
        setMsg({ text: res.message, success: false });
      }
    } catch (err) {
      console.error("Gagal membatalkan pesanan:", err);
      setMsg({ text: "Terjadi gangguan saat membatalkan pesanan.", success: false });
    } finally {
      setLoadingId(null);
      setCancellingOrder(null);
    }
  };

  const handleVerifyPayment = async (orderId: string) => {
    try {
      setLoadingId(orderId);
      setMsg(null);
      const res = await verifyOrderPaymentAction(orderId);

      if (res.success) {
        setMsg({ text: res.message, success: true });
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? { ...o, status: "DIPROSES_HUB", payment: { ...o.payment!, status: "LUNAS" } }
              : o
          )
        );
      } else {
        setMsg({ text: res.message, success: false });
      }
    } catch (err) {
      console.error("Gagal verifikasi pembayaran:", err);
      setMsg({ text: "Terjadi gangguan saat memverifikasi pembayaran.", success: false });
    } finally {
      setLoadingId(null);
    }
  };

  const handleSubmitDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchingOrder) return;

    setIsSubmittingDispatch(true);
    setMsg(null);

    const formData = new FormData();
    formData.append("orderId", dispatchingOrder.id);
    formData.append("courierName", courierName || "Kurir Internal Hub");
    formData.append("courierPhone", courierPhone || "-");
    formData.append("vehicleNumber", vehicleNumber || "B 1234 XYZ");
    formData.append("estimatedArrival", estimatedArrival || "45 Menit");

    const res = await dispatchOrderAction(formData);
    setIsSubmittingDispatch(false);

    if (res.success) {
      setMsg({ text: res.message, success: true });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === dispatchingOrder.id
            ? {
                ...o,
                status: "DIKIRIM",
                courierName,
                courierPhone,
                vehicleNumber,
                estimatedArrival,
              }
            : o
        )
      );
      setDispatchingOrder(null);
    } else {
      setMsg({ text: res.message, success: false });
    }
  };

  const filteredOrders =
    statusFilter === "ALL" ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-stone-900">
            Pesanan Masuk dan Laporan Margin Hub
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Pantau pendapatan, kelola kurir, dan verifikasi pembayaran.
          </p>
        </div>

        <Link
          href="/hub"
          className="bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold px-4 py-2 rounded-xl transition"
        >
          Etalase dan Verifikasi Panen
        </Link>
      </div>

      {msg && (
        <div
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] animate-in fade-in duration-150 ${
            msg.success
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{msg.text}</span>
          <button
            type="button"
            onClick={() => setMsg(null)}
            className="opacity-80 hover:opacity-100 p-1 text-xs font-bold cursor-pointer"
            title="Tutup"
          >
            ✕
          </button>
        </div>
      )}

      {/* Ringkasan Finansial / Margin Hub */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-medium text-stone-500 block">
            Omzet Penjualan
          </span>
          <p className="text-base sm:text-xl font-bold text-stone-900 mt-1 break-words">
            Rp {stats.totalRevenue.toLocaleString("id-ID")}
          </p>
          <span className="text-xs text-stone-400 mt-0.5 block">Dari pesanan aktif &amp; terverifikasi</span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-medium text-stone-500 block">
            Modal Beli Petani
          </span>
          <p className="text-base sm:text-xl font-bold text-stone-900 mt-1 break-words">
            Rp {stats.totalFarmerCost.toLocaleString("id-ID")}
          </p>
          <span className="text-xs text-stone-400 mt-0.5 block">Kewajiban bayar ke petani</span>
        </div>

        <div className="bg-[#EBF1EC] p-3.5 sm:p-4 rounded-xl border border-[#C5D7CA] shadow-2xs min-w-0">
          <span className="text-xs font-semibold text-[#143628] block">
            Laba Bersih Hub
          </span>
          <p className="text-base sm:text-xl font-extrabold text-[#143628] mt-1 break-words">
            Rp {stats.netProfit.toLocaleString("id-ID")}
          </p>
          <span className="text-xs text-[#143628]/75 mt-0.5 block">
            Margin: {stats.profitMarginPercent}%
          </span>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
          <span className="text-xs font-medium text-stone-500 block">
            Total Transaksi
          </span>
          <p className="text-base sm:text-xl font-bold text-stone-900 mt-1 break-words">{stats.totalOrders} Pesanan</p>
          <span className="text-xs text-stone-400 mt-0.5 block">
            {stats.completedOrdersCount} Selesai
            {stats.cancelledOrdersCount > 0 ? ` • ${stats.cancelledOrdersCount} Dibatalkan` : " Diterima"}
          </span>
        </div>
      </div>

      {/* Filter Status Pesanan */}
      {orders.length > 0 && (
        <div className="w-full sm:w-fit max-w-full overflow-x-auto flex flex-nowrap sm:flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-stone-200">
          {[
            { key: "ALL", label: "Semua" },
            { key: "MENUNGGU_PEMBAYARAN", label: "Menunggu Bayar" },
            { key: "DIPROSES_HUB", label: "Siap Kirim" },
            { key: "DIKIRIM", label: "Dikirim" },
            { key: "SELESAI", label: "Selesai" },
            { key: "DIBATALKAN", label: "Dibatalkan" },
          ].map((tab) => {
            const count =
              tab.key === "ALL"
                ? orders.length
                : orders.filter((o) => o.status === tab.key).length;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-[#143628] text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-50"
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="bg-white p-8 text-center rounded-2xl border border-dashed border-stone-300">
          <h3 className="font-semibold text-stone-800">
            {orders.length === 0 ? "Belum Ada Pesanan Masuk" : "Tidak Ada Pesanan dengan Status Ini"}
          </h3>
          <p className="text-xs text-stone-400 mt-1">
            {orders.length === 0
              ? "Pesanan dari restoran akan muncul di sini."
              : "Pilih filter status lain untuk melihat pesanan masuk."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const isCancelled = ord.status === "DIBATALKAN";
            const isRefunded = isCancelled && ord.payment?.status === "REFUND";
            const isPendingPayment =
              ord.status === "MENUNGGU_PEMBAYARAN" && ord.payment?.status !== "LUNAS";
            const canDispatch = ord.status === "DIPROSES_HUB";
            const statusInfo = getOrderStatusInfo(ord.status);

            return (
              <div
                key={ord.id}
                className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs"
              >
                {/* Header Card */}
                <div className="flex flex-wrap justify-between items-center gap-3 border-b border-stone-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-stone-900 text-sm">#{ord.orderNumber}</span>
                      <span className="bg-stone-50 text-stone-700 text-xs px-2.5 py-0.5 rounded-full border border-stone-200 font-medium">
                        {ord.buyer?.name}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${statusInfo.badgeClass}`}
                      >
                        {statusInfo.label}
                      </span>
                      {isRefunded && (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          Dana Dikembalikan (REFUND) • Omzet Dikurangi
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-stone-400">
                      Waktu Pesan: {new Date(ord.createdAt).toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setPrintOrder(ord)}
                      className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium rounded-md transition cursor-pointer"
                    >
                      Surat Jalan
                    </button>

                    {isPendingPayment && (
                      <button
                        onClick={() => handleVerifyPayment(ord.id)}
                        disabled={loadingId === ord.id}
                        className="px-3 py-1.5 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-medium rounded-md transition disabled:opacity-50"
                      >
                        Konfirmasi Lunas
                      </button>
                    )}

                    {canDispatch && (
                      <button
                        onClick={() => {
                          setDispatchingOrder(ord);
                          setCourierName("");
                          setCourierPhone("");
                          setVehicleNumber("");
                        }}
                        className="px-3 py-1.5 bg-stone-800 hover:bg-stone-900 text-white text-xs font-medium rounded-md transition"
                      >
                        Kirim via Kurir
                      </button>
                    )}

                    {(ord.status === "MENUNGGU_PEMBAYARAN" || ord.status === "DIPROSES_HUB") && (
                      <button
                        type="button"
                        disabled={loadingId === ord.id}
                        onClick={() => setCancellingOrder(ord)}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-md transition disabled:opacity-50 cursor-pointer"
                      >
                        Batalkan Pesanan
                      </button>
                    )}
                  </div>
                </div>

                {/* Info Alamat & Kurir */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs border border-stone-100 p-3 rounded-md">
                  <div>
                    <span className="text-stone-400 font-medium text-xs block">
                      Tujuan Antar
                    </span>
                    <p className="font-medium text-stone-800 mt-0.5">
                      {ord.deliveryAddress?.label || "Dapur Restoran"} ({ord.deliveryAddress?.recipientName})
                    </p>
                    <p className="text-stone-500 text-xs">
                      {ord.deliveryAddress?.street}, {ord.deliveryAddress?.city}
                    </p>
                    <p className="text-stone-500 text-xs">
                      Kontak: {ord.deliveryAddress?.phoneNumber}
                    </p>
                  </div>

                  <div>
                    <span className="text-stone-400 font-medium text-xs block">
                      Status Logistik
                    </span>
                    {ord.courierName ? (
                      <div className="text-xs text-stone-700 mt-0.5 space-y-0.5">
                        <p>
                          Kurir: <strong>{ord.courierName}</strong> ({ord.courierPhone})
                        </p>
                        <p>
                          Kendaraan: <strong>{ord.vehicleNumber}</strong> | Est:{" "}
                          <strong>{ord.estimatedArrival}</strong>
                        </p>
                      </div>
                    ) : (
                      <p className="text-stone-400 italic text-xs mt-0.5">
                        Belum diberangkatkan (menunggu armada kurir).
                      </p>
                    )}
                  </div>
                </div>

                {/* Item Produk & Rincian Margin per Pesanan */}
                <div className="border border-stone-200 rounded-md overflow-x-auto text-xs">
                  <table className="w-full min-w-[460px] text-left">
                    <thead className="text-stone-500 border-b border-stone-200 text-xs font-medium">
                      <tr>
                        <th className="p-2.5">Bahan</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Modal Tani</th>
                        <th className="p-2.5 text-right">Harga Toko</th>
                        <th className="p-2.5 text-right">Margin Toko</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {ord.items.map((it) => {
                        const unitCost = it.product?.originPriceFarmer ?? it.product?.priceFarmer ?? 0;
                        const farmerCost = it.quantity * unitCost;
                        const margin = it.subtotal - farmerCost;
                        return (
                          <tr key={it.id}>
                            <td className="p-2.5 font-medium text-stone-800">{it.product.name}</td>
                            <td className="p-2.5 text-center">
                              {it.quantity} {it.product.unit}
                            </td>
                            <td className="p-2.5 text-right text-stone-500">
                              Rp {farmerCost.toLocaleString("id-ID")}
                            </td>
                            <td className="p-2.5 text-right font-medium text-stone-800">
                              Rp {it.subtotal.toLocaleString("id-ID")}
                            </td>
                            <td className="p-2.5 text-right font-medium text-[#143628]">
                              +Rp {margin.toLocaleString("id-ID")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer Total */}
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs pt-1">
                  <div className="text-stone-500">
                    <span>Ongkir Dibayar Restoran: </span>
                    <strong className="text-stone-800">
                      Rp {ord.deliveryFee.toLocaleString("id-ID")}
                    </strong>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-stone-600">
                      Laba Hub:{" "}
                      <strong className={isCancelled ? "text-stone-400 line-through" : "text-[#143628] font-bold"}>
                        Rp {ord.orderProfit.toLocaleString("id-ID")}
                      </strong>
                    </span>
                    <span className={`font-bold text-sm ${isCancelled ? "text-stone-400 line-through" : "text-stone-900"}`}>
                      Total: Rp {ord.finalAmount.toLocaleString("id-ID")}
                    </span>
                    {isRefunded && (
                      <span className="text-xs font-semibold text-rose-700">
                        (Omzet −Rp {ord.totalAmount.toLocaleString("id-ID")})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Kirim Pesanan (Assign Driver / Kurir) */}
      <ConfirmDialog
        isOpen={Boolean(cancellingOrder)}
        title="Batalkan Pesanan Ini?"
        description={
          cancellingOrder?.payment?.status === "LUNAS"
            ? `Pesanan #${cancellingOrder.orderNumber} sudah LUNAS. Jika dibatalkan, dana Rp ${cancellingOrder.finalAmount.toLocaleString("id-ID")} dikembalikan (REFUND) ke restoran, omzet toko berkurang Rp ${cancellingOrder.totalAmount.toLocaleString("id-ID")}, dan seluruh stok produk dikembalikan otomatis ke etalase Hub.`
            : `Pesanan #${cancellingOrder?.orderNumber || ""} akan dibatalkan dan seluruh stok produk akan dikembalikan otomatis ke persediaan etalase Toko Hub.`
        }
        confirmText="Ya, Batalkan & Kembalikan"
        cancelText="Kembali"
        isDanger
        isLoading={Boolean(cancellingOrder && loadingId === cancellingOrder.id)}
        onConfirm={handleConfirmCancelOrder}
        onCancel={() => setCancellingOrder(null)}
      />

      <ModalDialog
        isOpen={!!dispatchingOrder}
        onClose={() => setDispatchingOrder(null)}
        ariaLabel="Kirim Pesanan"
        maxWidthClass="max-w-md"
      >
        {dispatchingOrder && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h1 className="font-bold text-stone-900 text-sm">
                Kirim Pesanan #{dispatchingOrder.orderNumber}
              </h1>
              <button
                type="button"
                aria-label="Tutup modal kirim pesanan"
                onClick={() => setDispatchingOrder(null)}
                className="text-stone-400 hover:text-stone-600 font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleSubmitDispatch} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Nama Kurir / Pengantar
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Pak Joko"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    No. HP Kurir
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="081298765432"
                    value={courierPhone}
                    onChange={(e) => setCourierPhone(e.target.value)}
                    className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Plat Nomor Armada
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="B 4567 KAA"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Estimasi Sampai ke Restoran
                </label>
                <input
                  type="text"
                  required
                  placeholder="30 - 45 Menit"
                  value={estimatedArrival}
                  onChange={(e) => setEstimatedArrival(e.target.value)}
                  className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setDispatchingOrder(null)}
                  className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispatch}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
                >
                  {isSubmittingDispatch ? "Memproses..." : "Berangkatkan Kurir"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      {/* Modal Cetak Surat Jalan Pengiriman */}
      <ModalDialog
        isOpen={!!printOrder}
        onClose={() => setPrintOrder(null)}
        ariaLabel="Surat Jalan Pengiriman"
        maxWidthClass="max-w-xl"
      >
        {printOrder && (
          <div className="space-y-4 print:p-0 print:border-0">
            <div className="flex justify-between items-start border-b pb-4">
              <div>
                <h1 className="text-lg font-bold text-stone-900">SURAT JALAN PENGIRIMAN</h1>
                <p className="text-xs text-stone-500">Dokumen Pengantar Bahan Baku</p>
              </div>

              <div className="text-right">
                <p className="font-mono font-bold text-stone-900 text-sm">
                  #{printOrder.orderNumber}
                </p>
                <p className="text-xs text-stone-400">
                  {new Date(printOrder.createdAt).toLocaleDateString("id-ID")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-stone-400 font-medium block text-xs">
                  Tujuan Pengiriman
                </span>
                <p className="font-medium text-stone-800 mt-1">{printOrder.buyer.name}</p>
                <p className="text-stone-600 text-xs">
                  {printOrder.deliveryAddress?.street}, {printOrder.deliveryAddress?.city}
                </p>
                <p className="text-stone-600 text-xs">
                  Telp: {printOrder.deliveryAddress?.phoneNumber}
                </p>
              </div>

              <div>
                <span className="text-stone-400 font-medium block text-xs">
                  Armada Kurir
                </span>
                <p className="font-medium text-stone-800 mt-1">{printOrder.courierName || "Internal"}</p>
                <p className="text-stone-600 text-xs">Plat: {printOrder.vehicleNumber || "-"}</p>
                <p className="text-stone-600 text-xs">Hp: {printOrder.courierPhone || "-"}</p>
              </div>
            </div>

            <div className="border border-stone-200 rounded-md overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-stone-200 text-stone-500 font-medium">
                  <tr>
                    <th className="p-2.5">Nama Bahan</th>
                    <th className="p-2.5 text-center">Jumlah Antar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {printOrder.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2.5 font-medium text-stone-800">{it.product.name}</td>
                      <td className="p-2.5 text-center font-medium">
                        {it.quantity} {it.product.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 text-center text-xs pt-8 border-t">
              <div>
                <p className="text-stone-500 text-xs">Diserahkan oleh (Sopir Hub)</p>
                <div className="h-16" />
                <p className="font-medium text-stone-800">
                  ( {printOrder.courierName || "....................."} )
                </p>
              </div>
              <div>
                <p className="text-stone-500 text-xs">Diterima oleh (Restoran)</p>
                <div className="h-16" />
                <p className="font-medium text-stone-800">( ..................... )</p>
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t print:hidden">
              <button
                onClick={() => setPrintOrder(null)}
                className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 text-xs font-medium text-white bg-stone-800 hover:bg-stone-900 rounded-md cursor-pointer"
              >
                Cetak Surat Jalan
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
