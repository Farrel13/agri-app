"use client";

import Link from "next/link";
import ModalDialog from "@/components/ModalDialog";
import type { SandboxPaymentMethod } from "@/app/menu/actions";
import type { SandboxOrderModalData } from "./types";

interface PublicMenuModalsProps {
  baseId: string;
  restaurantName: string;
  isLoggedIn: boolean;
  isOwner: boolean;
  isSlipOpen: boolean;
  onCloseSlip: () => void;
  formattedOrderText: string;
  copied: boolean;
  onCopyOrder: () => void;
  activeSandboxOrder: SandboxOrderModalData | null;
  onCloseSandboxOrder: () => void;
  sandboxMethod: SandboxPaymentMethod;
  onSandboxMethodChange: (method: SandboxPaymentMethod) => void;
  processingSandboxPay: boolean;
  onConfirmSandboxPayment: (simulateFailure: boolean) => void;
}

export default function PublicMenuModals({
  baseId,
  restaurantName,
  isLoggedIn,
  isOwner,
  isSlipOpen,
  onCloseSlip,
  formattedOrderText,
  copied,
  onCopyOrder,
  activeSandboxOrder,
  onCloseSandboxOrder,
  sandboxMethod,
  onSandboxMethodChange,
  processingSandboxPay,
  onConfirmSandboxPayment,
}: PublicMenuModalsProps) {
  return (
    <>
      <ModalDialog
        isOpen={isSlipOpen}
        onClose={onCloseSlip}
        titleId={`${baseId}-slip-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <h2
              id={`${baseId}-slip-title`}
              className="font-bold text-slate-900 text-base"
            >
              Ringkasan Pesanan — {restaurantName}
            </h2>
            <button
              type="button"
              onClick={onCloseSlip}
              className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
              aria-label="Tutup dialog"
            >
              ✕
            </button>
          </div>

          <pre className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
            {formattedOrderText}
          </pre>

          <p className="text-[11px] text-slate-600">
            Tunjukkan ringkasan ini ke kasir {restaurantName} atau salin teks
            pesanan untuk dikirim via WhatsApp.
          </p>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onCloseSlip}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={onCopyOrder}
              className="flex-1 py-2.5 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {copied ? "Tersalin ✓" : "Salin Teks Pesanan"}
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        isOpen={Boolean(activeSandboxOrder)}
        onClose={() => {
          if (!processingSandboxPay) onCloseSandboxOrder();
        }}
        titleId={`${baseId}-sandbox-pay-title`}
        maxWidthClass="max-w-md"
      >
        {activeSandboxOrder && (
          <div className="space-y-4">
            <div className="flex justify-between items-start border-b border-slate-200 pb-3 gap-2">
              <div>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 mb-1">
                  Mode Sandbox • Simulasi Pembayaran
                </span>
                <h2
                  id={`${baseId}-sandbox-pay-title`}
                  className="font-bold text-slate-900 text-base"
                >
                  Pembayaran #{activeSandboxOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                disabled={processingSandboxPay}
                onClick={onCloseSandboxOrder}
                className="text-slate-500 hover:text-slate-700 text-sm p-1 cursor-pointer"
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Restoran</span>
                <span className="font-bold text-slate-900">
                  {restaurantName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pemesan</span>
                <span className="font-semibold text-slate-900">
                  {activeSandboxOrder.customerName}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2 space-y-1">
                {activeSandboxOrder.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex justify-between text-slate-700"
                  >
                    <span>
                      {it.menuName} x{it.quantity}
                    </span>
                    <span className="font-semibold">
                      Rp {it.subtotal.toLocaleString("id-ID")}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm font-extrabold">
                <span className="text-slate-900">Total Tagihan</span>
                <span className="text-emerald-700">
                  Rp {activeSandboxOrder.totalAmount.toLocaleString("id-ID")}
                </span>
              </div>
            </div>

            {activeSandboxOrder.paymentStatus === "LUNAS" ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-2">
                <p className="text-sm font-extrabold text-[#143628]">
                  {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN"
                    ? "Pembayaran Saldo Pendapatan Lunas ✓"
                    : "Pembayaran Sandbox Lunas ✓"}
                </p>
                <p className="text-xs text-slate-700">
                  Metode:{" "}
                  <strong>
                    {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN"
                      ? "Saldo Pendapatan Menu"
                      : activeSandboxOrder.paymentMethod}
                  </strong>{" "}
                  • Ref:{" "}
                  <code className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                    {activeSandboxOrder.sandboxRef}
                  </code>
                </p>
                <p className="text-[11px] text-slate-600">
                  {activeSandboxOrder.paymentMethod === "SALDO_PENDAPATAN" &&
                  isOwner
                    ? "Konsumsi sendiri telah memotong saldo pendapatan & stok menu Anda."
                    : "Pesanan Anda sudah tercatat ke dapur & laporan pendapatan restoran."}
                </p>
                <div className="flex gap-2 pt-2">
                  {isLoggedIn && (
                    <Link
                      href="/menu"
                      className="flex-1 py-2 px-3 rounded-xl bg-white border border-emerald-300 text-[#143628] text-xs font-bold hover:bg-emerald-100/50 transition"
                    >
                      Lihat Riwayat Pesanan
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={onCloseSandboxOrder}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            ) : activeSandboxOrder.paymentStatus === "GAGAL" ? (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-center space-y-2">
                <p className="text-sm font-bold text-rose-700">
                  Simulasi Pembayaran Dibatalkan / Gagal
                </p>
                <p className="text-xs text-slate-600">
                  Stok porsi yang dipesan telah dikembalikan ke etalase
                  restoran.
                </p>
                <button
                  type="button"
                  onClick={onCloseSandboxOrder}
                  className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor={`${baseId}-sandbox-modal-method`}
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pilih Channel Sandbox
                  </label>
                  <select
                    id={`${baseId}-sandbox-modal-method`}
                    value={sandboxMethod}
                    onChange={(e) =>
                      onSandboxMethodChange(
                        e.target.value as SandboxPaymentMethod
                      )
                    }
                    className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white text-slate-900 outline-none focus:border-[#143628]"
                  >
                    <option value="QRIS">QRIS Sandbox</option>
                    <option value="TRANSFER_BANK">
                      Transfer Bank (Virtual Account Sandbox)
                    </option>
                    <option value="E_WALLET">E-Wallet Sandbox</option>
                  </select>
                </div>

                <div className="border border-dashed border-slate-300 rounded-xl p-3.5 bg-white text-center space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700 uppercase">
                    {sandboxMethod === "QRIS"
                      ? "QRIS Sandbox Preview"
                      : sandboxMethod === "TRANSFER_BANK"
                      ? "Nomor Virtual Account Sandbox"
                      : "Akun E-Wallet Sandbox"}
                  </p>
                  <p className="font-mono text-sm font-extrabold text-[#143628] tracking-wide">
                    {activeSandboxOrder.sandboxRef || "SBX-PAYMENT-READY"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Simulasi aman tanpa dana sungguhan. Klik tombol di bawah
                    untuk menguji status LUNAS atau GAGAL.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={processingSandboxPay}
                    onClick={() => onConfirmSandboxPayment(true)}
                    className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Simulasi Gagal
                  </button>
                  <button
                    type="button"
                    disabled={processingSandboxPay}
                    onClick={() => onConfirmSandboxPayment(false)}
                    className="flex-1 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {processingSandboxPay
                      ? "Memverifikasi..."
                      : "Simulasi Bayar Lunas (Sandbox)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </>
  );
}
