"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  cancelRestaurantOrderAction,
  completeOrderAction,
  createProductReviewAction,
} from "./actions";
import { simulatePaymentAction } from "../actions";
import { compressImage } from "@/lib/compressImage";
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
    imageUrl?: string | null;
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
  receivedImageUrl?: string | null;
  receivedImageExpiresAt?: Date | string | null;
  receivedNotes?: string | null;
  receivedAt?: Date | string | null;
  createdAt: Date | string;
  hub: { id: string; name: string };
  deliveryAddress?: {
    label: string;
    recipientName: string;
    phoneNumber: string;
    street: string;
    city: string;
    province?: string;
  } | null;
  payment?: {
    method: string;
    status: string;
    amount: number;
  } | null;
  items: OrderItem[];
}

interface PesananRestoranClientProps {
  initialOrders: OrderData[];
  availableBalance?: number;
}

export default function PesananRestoranClient({
  initialOrders,
  availableBalance = 0,
}: PesananRestoranClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderData[]>(initialOrders);
  const [prevInitialOrders, setPrevInitialOrders] = useState<OrderData[]>(initialOrders);
  const [balance, setBalance] = useState<number>(availableBalance);
  const [prevAvailableBalance, setPrevAvailableBalance] = useState<number>(availableBalance);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  if (initialOrders !== prevInitialOrders) {
    setPrevInitialOrders(initialOrders);
    setOrders(initialOrders);
  }
  if (availableBalance !== prevAvailableBalance) {
    setPrevAvailableBalance(availableBalance);
    setBalance(availableBalance);
  }

  // State Modal Pembayaran (Mock Payment Gateway / Saldo Pendapatan)
  const [payingOrder, setPayingOrder] = useState<OrderData | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "SALDO_PENDAPATAN"
  >("QRIS");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // State Modal Cetak Invoice
  const [invoiceOrder, setInvoiceOrder] = useState<OrderData | null>(null);

  // State Modal Selesai & Upload Foto Penerimaan
  const [completingOrder, setCompletingOrder] = useState<OrderData | null>(null);
  const [receiveImage, setReceiveImage] = useState<File | null>(null);
  const [receivePreview, setReceivePreview] = useState<string | null>(null);
  const [receiveNotes, setReceiveNotes] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [submittingComplete, setSubmittingComplete] = useState(false);

  // State Modal Review
  const [reviewingProductId, setReviewingProductId] = useState<string | null>(null);
  const [reviewingProductName, setReviewingProductName] = useState<string>("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // State Konfirmasi Batalkan Pesanan
  const [cancellingOrder, setCancellingOrder] = useState<OrderData | null>(null);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);

  const [msg, setMsg] = useState<{ text: string; success: boolean } | null>(null);

  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => setMsg(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [msg]);

  const getStatusBadge = (status: string) => {
    const info = getOrderStatusInfo(status);
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${info.badgeClass}`}>
        {info.label}
      </span>
    );
  };

  const filteredOrders =
    statusFilter === "ALL" ? orders : orders.filter((o) => o.status === statusFilter);

  // Handler Simulasi Bayar
  const handlePayOrder = async () => {
    if (!payingOrder) return;
    setIsProcessingPayment(true);
    setMsg(null);

    const res = await simulatePaymentAction(payingOrder.id, paymentMethod);
    setIsProcessingPayment(false);

    if (res.success) {
      setMsg({ text: res.message || "Pembayaran berhasil diverifikasi!", success: true });
      if (paymentMethod === "SALDO_PENDAPATAN") {
        setBalance((prev) => Math.max(0, prev - payingOrder.finalAmount));
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === payingOrder.id
            ? {
                ...o,
                status: "DIPROSES_HUB",
                payment: {
                  method: paymentMethod,
                  status: "LUNAS",
                  amount: o.finalAmount,
                },
              }
            : o
        )
      );
      setPayingOrder(null);
      router.refresh();
    } else {
      setMsg({ text: res.message || "Gagal memproses pembayaran.", success: false });
    }
  };

  // Handler Kompresi Foto Bukti Terima
  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setCompressing(true);
        const compressed = await compressImage(file, 800, 800, 0.7);
        setReceiveImage(compressed);
        setReceivePreview(URL.createObjectURL(compressed));
      } catch (err) {
        console.error("Gagal kompres:", err);
        setReceiveImage(file);
        setReceivePreview(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  // Handler Konfirmasi Penerimaan Barang
  const handleConfirmReceived = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingOrder) return;

    setSubmittingComplete(true);
    setMsg(null);

    const formData = new FormData();
    formData.append("orderId", completingOrder.id);
    formData.append("notes", receiveNotes);
    if (receiveImage) {
      formData.append("image", receiveImage);
    }

    const res = await completeOrderAction(formData);
    setSubmittingComplete(false);

    if (res.success) {
      setMsg({ text: res.message || "Pesanan berhasil diselesaikan!", success: true });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === completingOrder.id ? { ...o, status: "SELESAI", receivedAt: new Date() } : o
        )
      );
      setCompletingOrder(null);
      setReceiveImage(null);
      setReceivePreview(null);
      setReceiveNotes("");
    } else {
      setMsg({ text: res.message || "Gagal menyelesaikan pesanan.", success: false });
    }
  };

  // Handler Batalkan Pesanan
  const handleConfirmCancelOrder = async () => {
    if (!cancellingOrder) return;
    try {
      setIsCancellingOrder(true);
      setMsg(null);
      const res = await cancelRestaurantOrderAction(cancellingOrder.id);
      if (res.success) {
        setMsg({ text: res.message, success: true });
        if (res.refundedToBalance && res.refundedToBalance > 0) {
          setBalance((prev) => prev + res.refundedToBalance!);
        }
        setOrders((prev) =>
          prev.map((o) =>
            o.id === cancellingOrder.id
              ? {
                  ...o,
                  status: "DIBATALKAN",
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
        setMsg({ text: res.message || "Gagal membatalkan pesanan.", success: false });
      }
    } catch (err) {
      console.error("Gagal membatalkan pesanan restoran:", err);
      setMsg({
        text: "Terjadi kesalahan saat membatalkan pesanan. Coba muat ulang halaman lalu ulangi.",
        success: false,
      });
    } finally {
      setIsCancellingOrder(false);
      setCancellingOrder(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingProductId) return;

    setIsSubmittingReview(true);
    const formData = new FormData();
    formData.append("productId", reviewingProductId);
    formData.append("rating", rating.toString());
    formData.append("comment", comment);

    const res = await createProductReviewAction(formData);
    setIsSubmittingReview(false);

    if (res.success) {
      setMsg({ text: res.message || "Ulasan berhasil dikirim!", success: true });
      setReviewingProductId(null);
      setComment("");
      setRating(5);
    } else {
      setMsg({ text: res.message || "Gagal mengirim ulasan.", success: false });
    }
  };

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#E5E2DA] pb-4">
        <div>
          <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
            Riwayat Pesanan Restoran
          </h1>
          <p className="text-stone-500 text-xs sm:text-sm mt-1">
            Pantau status pesanan, pembayaran, dan pengiriman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/restoran/keuangan"
            className="px-3.5 py-2 bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] rounded-xl text-xs font-semibold hover:bg-[#dce7df] transition"
          >
            Saldo Pendapatan: <span className="font-extrabold">Rp {balance.toLocaleString("id-ID")}</span>
          </Link>
          <Link
            href="/restoran"
            className="px-4 py-2 bg-[#143628] text-white font-semibold rounded-xl text-xs hover:bg-[#0e271d] transition"
          >
            Kembali Belanja
          </Link>
        </div>
      </div>

      {/* Filter Status Pesanan */}
      {orders.length > 0 && (
        <div className="w-full sm:w-fit max-w-full overflow-x-auto flex flex-nowrap sm:flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E5E2DA]">
          {[
            { key: "ALL", label: "Semua" },
            { key: "MENUNGGU_PEMBAYARAN", label: "Menunggu Bayar" },
            { key: "DIPROSES_HUB", label: "Diproses Hub" },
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
                    : "text-stone-600 hover:text-stone-900 hover:bg-[#F1EFE9]"
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      )}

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

      {filteredOrders.length === 0 ? (
        <div className="bg-white p-8 text-center rounded-2xl border border-stone-200">
          <p className="font-semibold text-stone-700 text-sm">
            {orders.length === 0 ? "Belum ada riwayat pesanan" : "Tidak ada pesanan dengan status ini"}
          </p>
          <p className="text-xs text-stone-400 mt-1">
            {orders.length === 0
              ? "Pilih komoditas di katalog bahan restoran."
              : "Pilih filter status lain untuk melihat pesanan Anda."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const isDelivering = ord.status === "DIKIRIM";
            const isCompleted = ord.status === "SELESAI";
            const isCancelled = ord.status === "DIBATALKAN";
            const isRefunded = isCancelled && ord.payment?.status === "REFUND";
            const isWaitingPayment = ord.status === "MENUNGGU_PEMBAYARAN";
            const hasCourier = ord.courierName || ord.vehicleNumber;

            return (
              <div
                key={ord.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden p-4 sm:p-5 space-y-3 shadow-2xs"
              >
                {/* Header Kartu Pesanan */}
                <div className="flex flex-wrap justify-between items-center gap-2 border-b border-stone-200 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-stone-900 text-sm">#{ord.orderNumber}</span>
                      {getStatusBadge(ord.status)}
                      {isRefunded && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#143628] border border-emerald-200">
                          Dana Dikembalikan ke Saldo (+Rp {ord.finalAmount.toLocaleString("id-ID")})
                        </span>
                      )}
                      {isCompleted && (
                        <Link
                          href="/restoran/keuangan"
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#143628] border border-emerald-200 hover:bg-emerald-100 transition"
                        >
                          Bahan masuk stok dapur → Kelola Menu &amp; HPP
                        </Link>
                      )}
                    </div>
                    <span className="text-xs text-stone-400">
                      Dibuat: {new Date(ord.createdAt).toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setInvoiceOrder(ord)}
                      className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl text-xs cursor-pointer transition"
                    >
                      Cetak Nota
                    </button>

                    {isWaitingPayment && (
                      <button
                        onClick={() => {
                          setPayingOrder(ord);
                          const method = ord.payment?.method;
                          if (method === "QRIS" || method === "TRANSFER_BANK" || method === "E_WALLET") {
                            setPaymentMethod(method);
                          } else {
                            setPaymentMethod("QRIS");
                          }
                        }}
                        className="px-4 py-1.5 bg-[#143628] hover:bg-[#0e271d] text-white font-semibold rounded-xl text-xs cursor-pointer transition"
                      >
                        Bayar Sekarang
                      </button>
                    )}

                    {(ord.status === "MENUNGGU_PEMBAYARAN" || ord.status === "DIPROSES_HUB") && (
                      <button
                        type="button"
                        onClick={() => setCancellingOrder(ord)}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl text-xs cursor-pointer transition"
                      >
                        Batalkan Pesanan
                      </button>
                    )}
                  </div>
                </div>

                {/* Info Toko Hub & Alamat */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-stone-50/60 p-3.5 rounded-xl border border-stone-200">
                  <div>
                    <span className="text-stone-400 text-xs font-medium block">
                      Toko Hub Pemasok
                    </span>
                    <p className="font-medium text-stone-800 text-sm mt-0.5">{ord.hub.name}</p>
                    <p className="text-stone-500 text-xs mt-0.5">
                      Metode Bayar:{" "}
                      <strong className="text-stone-700 font-mono">
                        {ord.payment?.method || "TRANSFER"} ({ord.payment?.status || "PENDING"})
                      </strong>
                    </p>
                  </div>

                  <div>
                    <span className="text-stone-400 text-xs font-medium block">
                      Alamat Tujuan Restoran
                    </span>
                    <p className="font-medium text-stone-800 mt-0.5">
                      {ord.deliveryAddress?.label || "Dapur Restoran"}
                    </p>
                    <p className="text-stone-500 text-xs">
                      {ord.deliveryAddress?.street}, {ord.deliveryAddress?.city}
                    </p>
                  </div>
                </div>

                {/* Info Kurir & Pelacakan Armada Hub jika ada */}
                {hasCourier && (
                  <div className="p-3 bg-white border border-stone-200 rounded-md text-xs space-y-1">
                    <span className="font-medium text-stone-900 block">
                      Armada Pengantaran Hub:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-stone-600 pt-1">
                      <div>
                        Kurir: <strong>{ord.courierName || "-"}</strong>
                      </div>
                      <div>
                        No. HP: <strong>{ord.courierPhone || "-"}</strong>
                      </div>
                      <div>
                        Plat: <strong>{ord.vehicleNumber || "-"}</strong>
                      </div>
                      <div>
                        Estimasi Tiba: <strong>{ord.estimatedArrival || "~45 Menit"}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* Rincian Produk Pesanan */}
                <div className="divide-y divide-stone-200">
                  {ord.items.map((it) => (
                    <div key={it.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-stone-900">{it.product.name}</p>
                        <p className="text-stone-500 text-xs">
                          {it.quantity} {it.product.unit} × Rp {it.pricePerUnit.toLocaleString("id-ID")}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-medium text-stone-800">
                          Rp {it.subtotal.toLocaleString("id-ID")}
                        </span>
                        {isCompleted && (
                          <button
                            onClick={() => {
                              setReviewingProductId(it.product.id);
                              setReviewingProductName(it.product.name);
                            }}
                            className="px-2.5 py-1 text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-md font-medium border border-stone-200"
                          >
                            Beri Nilai
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer Total & Tombol Terima Barang */}
                <div className="flex flex-wrap justify-between items-center gap-3 border-t border-stone-200 pt-3">
                  <div className="text-xs text-stone-500">
                    <span>
                      Ongkir: Rp {ord.deliveryFee.toLocaleString("id-ID")} | Total:{" "}
                    </span>
                    <strong className="text-sm text-[#143628] font-bold">
                      Rp {ord.finalAmount.toLocaleString("id-ID")}
                    </strong>
                  </div>

                  {isDelivering && (
                    <button
                      onClick={() => setCompletingOrder(ord)}
                      className="px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white font-semibold rounded-xl text-xs cursor-pointer transition"
                    >
                      Konfirmasi Barang Diterima
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Simulasi Pembayaran (Native <dialog>) */}
      <ModalDialog
        isOpen={!!payingOrder}
        onClose={() => setPayingOrder(null)}
        ariaLabel="Simulasi Pembayaran"
        maxWidthClass="max-w-md"
      >
        {payingOrder && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <div>
                <h1 className="font-bold text-stone-900 text-sm">
                  Simulasi Pembayaran
                </h1>
                <span className="text-xs text-stone-500 font-medium">
                  Sandbox
                </span>
              </div>
              <button
                type="button"
                aria-label="Tutup modal pembayaran"
                onClick={() => setPayingOrder(null)}
                className="text-stone-400 hover:text-stone-600 font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-white p-4 rounded-md border border-stone-200 space-y-2 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Nomor Pesanan:</span>
                <span className="font-mono font-medium text-stone-800">#{payingOrder.orderNumber}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Toko Hub Tujuan:</span>
                <span className="font-medium text-stone-800">{payingOrder.hub.name}</span>
              </div>
              <div className="flex justify-between text-stone-900 font-bold text-sm pt-2 border-t border-stone-200">
                <span>Total Tagihan:</span>
                <span className="text-[#143628]">Rp {payingOrder.finalAmount.toLocaleString("id-ID")}</span>
              </div>
            </div>

            {/* Pilihan Metode Bayar */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700">Pilih Saluran Pembayaran:</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {(["QRIS", "TRANSFER_BANK", "E_WALLET", "SALDO_PENDAPATAN"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-2 px-1 rounded-md font-medium border text-center cursor-pointer ${
                      paymentMethod === m
                        ? "bg-emerald-50 border-[#143628] text-[#143628] font-bold"
                        : "bg-white border-stone-200 text-stone-600"
                    }`}
                  >
                    {m === "QRIS"
                      ? "QRIS"
                      : m === "TRANSFER_BANK"
                      ? "Bank VA"
                      : m === "E_WALLET"
                      ? "E-Wallet"
                      : "Saldo Menu"}
                  </button>
                ))}
              </div>
            </div>

            {/* Tampilan Visual Mockup / Saldo Pendapatan */}
            <div className="p-4 bg-white rounded-md border border-stone-200 text-center space-y-2">
              {paymentMethod === "SALDO_PENDAPATAN" && (
                <div className="space-y-1.5 text-xs">
                  <span className="text-stone-500 block">
                    Saldo Pendapatan Penjualan Menu Tersedia
                  </span>
                  <p className="text-base font-extrabold text-[#143628]">
                    Rp {balance.toLocaleString("id-ID")}
                  </p>
                  {balance < payingOrder.finalAmount ? (
                    <p className="text-rose-700 font-semibold">
                      Saldo tidak mencukupi untuk tagihan Rp{" "}
                      {payingOrder.finalAmount.toLocaleString("id-ID")}.
                    </p>
                  ) : (
                    <p className="text-emerald-700 font-medium">
                      Sisa saldo setelah bayar: Rp{" "}
                      {(balance - payingOrder.finalAmount).toLocaleString("id-ID")}
                    </p>
                  )}
                </div>
              )}
              {paymentMethod === "QRIS" && (
                <div className="space-y-1">
                  <div className="w-32 h-32 mx-auto bg-white p-2 rounded-md border border-stone-200 flex items-center justify-center font-mono text-xs text-stone-500">
                    [ QRIS CODE ]
                  </div>
                  <p className="text-xs text-stone-600">
                    Scan QRIS via BCA, GoPay, OVO, atau ShopeePay
                  </p>
                </div>
              )}
              {paymentMethod === "TRANSFER_BANK" && (
                <div className="space-y-1 text-xs">
                  <span className="text-stone-500 text-xs">Virtual Account BCA (Simulasi)</span>
                  <p className="font-mono text-sm font-bold text-stone-900">
                    8801 2026 {payingOrder.orderNumber.slice(-4)}
                  </p>
                </div>
              )}
              {paymentMethod === "E_WALLET" && (
                <p className="text-xs text-stone-600">
                  Notifikasi push pembayaran akan dialihkan ke aplikasi E-Wallet Anda.
                </p>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handlePayOrder}
                disabled={
                  isProcessingPayment ||
                  (paymentMethod === "SALDO_PENDAPATAN" && balance < payingOrder.finalAmount)
                }
                className="flex-2 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50 cursor-pointer"
              >
                {isProcessingPayment
                  ? "Memverifikasi..."
                  : paymentMethod === "SALDO_PENDAPATAN"
                  ? "Bayar Pakai Saldo Pendapatan"
                  : "Simulasi Bayar Berhasil (Sandbox)"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Modal Cetak Invoice / Nota Digital (Native <dialog>) */}
      <ModalDialog
        isOpen={!!invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
        ariaLabel="Nota Transaksi Pengiriman"
        maxWidthClass="max-w-xl"
      >
        {invoiceOrder && (
          <div className="space-y-4 print:p-0 print:border-0">
            {/* Header Nota */}
            <div className="flex justify-between items-start border-b border-stone-200 pb-4">
              <div>
                <h1 className="text-lg font-bold text-stone-900">AgriApp Indonesia</h1>
                <p className="text-xs text-stone-500">Nota Transaksi Pengiriman</p>
              </div>

              <div className="text-right">
                <p className="font-mono font-bold text-stone-900 text-sm">
                  #{invoiceOrder.orderNumber}
                </p>
                <p className="text-xs text-stone-400">
                  {new Date(invoiceOrder.createdAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
                <span className="inline-block mt-1 text-xs font-medium px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                  Status: {invoiceOrder.payment?.status || "LUNAS"}
                </span>
              </div>
            </div>

            {/* Info Pembeli & Penjual */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-stone-400 font-medium block text-xs">
                  Penyedia (Toko Hub)
                </span>
                <p className="font-medium text-stone-800 mt-1">{invoiceOrder.hub.name}</p>
                <p className="text-stone-500 text-xs">Mitra Pengumpul AgriApp</p>
              </div>

              <div>
                <span className="text-stone-400 font-medium block text-xs">
                  Penerima (Restoran)
                </span>
                <p className="font-medium text-stone-800 mt-1">
                  {invoiceOrder.deliveryAddress?.recipientName || "Restoran"}
                </p>
                <p className="text-stone-500 text-xs">
                  {invoiceOrder.deliveryAddress?.street}, {invoiceOrder.deliveryAddress?.city}
                </p>
                <p className="text-stone-500 text-xs">
                  Telp: {invoiceOrder.deliveryAddress?.phoneNumber}
                </p>
              </div>
            </div>

            {/* Tabel Item */}
            <div className="border border-stone-200 rounded-md overflow-x-auto">
              <table className="w-full min-w-[420px] text-xs text-left">
                <thead className="border-b border-stone-200">
                  <tr>
                    <th className="p-2.5 text-stone-500 text-xs font-medium">Bahan</th>
                    <th className="p-2.5 text-center text-stone-500 text-xs font-medium">Qty</th>
                    <th className="p-2.5 text-right text-stone-500 text-xs font-medium">Harga Satuan</th>
                    <th className="p-2.5 text-right text-stone-500 text-xs font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {invoiceOrder.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2.5 font-medium text-stone-800">{it.product.name}</td>
                      <td className="p-2.5 text-center">
                        {it.quantity} {it.product.unit}
                      </td>
                      <td className="p-2.5 text-right">
                        Rp {it.pricePerUnit.toLocaleString("id-ID")}
                      </td>
                      <td className="p-2.5 text-right font-medium">
                        Rp {it.subtotal.toLocaleString("id-ID")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Total Calculation */}
            <div className="space-y-1.5 text-xs text-stone-600 text-right">
              <p>
                Subtotal Produk:{" "}
                <span className="font-medium">
                  Rp {invoiceOrder.totalAmount.toLocaleString("id-ID")}
                </span>
              </p>
              <p>
                Ongkos Kirim Hub:{" "}
                <span className="font-medium">
                  Rp {invoiceOrder.deliveryFee.toLocaleString("id-ID")}
                </span>
              </p>
              <p className="text-sm font-bold text-stone-900 pt-2 border-t border-stone-200">
                Total Tagihan:{" "}
                <span className="text-[#143628]">
                  Rp {invoiceOrder.finalAmount.toLocaleString("id-ID")}
                </span>
              </p>
            </div>

            <div className="flex gap-2 pt-4 border-t border-stone-200 print:hidden">
              <button
                onClick={() => setInvoiceOrder(null)}
                className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 text-xs font-medium text-white bg-stone-900 hover:bg-stone-800 rounded-md cursor-pointer"
              >
                Cetak / Print PDF
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Modal Selesai & Upload Bukti Penerimaan (Native <dialog>) */}
      <ModalDialog
        isOpen={!!completingOrder}
        onClose={() => setCompletingOrder(null)}
        ariaLabel="Konfirmasi Terima Barang"
        maxWidthClass="max-w-md"
      >
        {completingOrder && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h1 className="font-bold text-stone-900 text-sm">Konfirmasi Terima Barang</h1>
              <button
                type="button"
                aria-label="Tutup modal konfirmasi terima barang"
                onClick={() => setCompletingOrder(null)}
                className="text-stone-400 hover:text-stone-600 font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleConfirmReceived} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Foto Bukti Kondisi Bahan (Berlaku 24 Jam)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="w-full text-xs text-stone-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-stone-100 file:text-stone-700"
                />
                {receivePreview && (
                  <div className="mt-2 h-28 w-full rounded-md overflow-hidden border border-stone-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={receivePreview} alt="Preview Terima" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Catatan Penerimaan</label>
                <textarea
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="Bahan diterima dalam keadaan segar dan lengkap."
                  className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setCompletingOrder(null)}
                  className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingComplete || compressing}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
                >
                  {submittingComplete ? "Menyimpan..." : "Konfirmasi Selesai"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      {/* Modal Review (Native <dialog>) */}
      <ModalDialog
        isOpen={!!reviewingProductId}
        onClose={() => setReviewingProductId(null)}
        ariaLabel="Ulas Produk"
        maxWidthClass="max-w-md"
      >
        {reviewingProductId && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h1 className="font-bold text-stone-900 text-sm">Ulas Produk</h1>
              <button
                type="button"
                aria-label="Tutup modal ulasan"
                onClick={() => setReviewingProductId(null)}
                className="text-stone-400 hover:text-stone-600 font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleSubmitReview} className="space-y-4">
              <p className="text-xs font-medium text-stone-800">
                Produk: <span className="text-[#143628] font-bold">{reviewingProductName}</span>
              </p>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Rating (1-5)</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`text-2xl cursor-pointer ${
                        rating >= star ? "text-amber-400" : "text-stone-200"
                      }`}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Ulasan Anda</label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tulis ulasan Anda di sini."
                  className="w-full border border-stone-300 rounded-md p-2.5 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setReviewingProductId(null)}
                  className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
                >
                  {isSubmittingReview ? "Mengirim..." : "Kirim Ulasan"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      <ConfirmDialog
        isOpen={Boolean(cancellingOrder)}
        title="Batalkan Pesanan Bahan Baku?"
        description={
          cancellingOrder?.payment?.status === "LUNAS"
            ? `Pesanan #${cancellingOrder.orderNumber} sudah dibayar. Jika dibatalkan, dana Rp ${cancellingOrder.finalAmount.toLocaleString("id-ID")} akan langsung dikembalikan ke Saldo Pendapatan Anda, omzet ${cancellingOrder.hub.name} berkurang Rp ${cancellingOrder.totalAmount.toLocaleString("id-ID")}, dan stok produk kembali ke persediaan Hub.`
            : `Pesanan #${cancellingOrder?.orderNumber || ""} ke ${cancellingOrder?.hub.name || "Toko Hub"} akan dibatalkan dan seluruh stok produk akan dikembalikan otomatis ke persediaan Hub.`
        }
        confirmText="Ya, Batalkan & Kembalikan"
        cancelText="Kembali"
        isDanger
        isLoading={isCancellingOrder}
        onConfirm={handleConfirmCancelOrder}
        onCancel={() => setCancellingOrder(null)}
      />
    </div>
  );
}
