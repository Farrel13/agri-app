"use client";

import { useState } from "react";
import {
  NEGOTIATION_STATUS_BADGE,
  type SerializedNegotiation,
} from "../_types";

interface NegotiationChatPanelProps {
  negotiation: SerializedNegotiation | null;
  currentUserId: string;
  loading: boolean;
  onSendCounter: (payload: {
    message: string;
    proposedPrice: number | null;
    proposedQty: number | null;
  }) => Promise<boolean>;
  onDecision: (decision: "ACCEPTED" | "REJECTED" | "CANCELLED") => Promise<void>;
  onCheckoutAgreed: () => Promise<void>;
}

export default function NegotiationChatPanel({
  negotiation,
  currentUserId,
  loading,
  onSendCounter,
  onDecision,
  onCheckoutAgreed,
}: NegotiationChatPanelProps) {
  const [replyMessage, setReplyMessage] = useState("");
  const [counterPrice, setCounterPrice] = useState("");
  const [counterQty, setCounterQty] = useState("");

  if (!negotiation) {
    return (
      <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 flex flex-col min-h-[260px] sm:min-h-[420px] lg:min-h-[540px] max-h-[75dvh] lg:max-h-[680px]">
        <div className="flex-1 flex items-center justify-center p-8 text-center text-xs text-stone-400">
          Pilih ruang negosiasi di sebelah kiri atau mulai negosiasi baru.
        </div>
      </div>
    );
  }

  const minQty =
    negotiation.product.minNegotiationQty &&
    negotiation.product.minNegotiationQty > 0
      ? negotiation.product.minNegotiationQty
      : 1;
  const isActive =
    negotiation.status === "OPEN" || negotiation.status === "COUNTERED";
  const hasCheckoutCreated = negotiation.messages.some((m) =>
    m.message.startsWith("[TRANSAKSI DIBUAT]")
  );
  const canCheckoutDeal =
    negotiation.status === "ACCEPTED" &&
    negotiation.buyerId === currentUserId &&
    !hasCheckoutCreated;
  const isCounterPriceUnfair =
    counterPrice.trim() !== "" &&
    negotiation.fairPriceMax !== null &&
    negotiation.fairPriceMin !== null &&
    (Number(counterPrice) > negotiation.fairPriceMax ||
      Number(counterPrice) < negotiation.fairPriceMin);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSendCounter({
      message: replyMessage,
      proposedPrice: counterPrice.trim() ? Number(counterPrice) : null,
      proposedQty: counterQty.trim() ? Number(counterQty) : null,
    });
    if (ok) {
      setReplyMessage("");
      setCounterPrice("");
      setCounterQty("");
    }
  };

  return (
    <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 flex flex-col min-h-[420px] sm:min-h-[520px] lg:min-h-[540px] max-h-[78dvh] lg:max-h-[680px]">
      {/* Header Detail */}
      <div className="p-4 border-b border-stone-200 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-stone-900">
                {negotiation.product.name}
              </h3>
              {negotiation.isDirectFarmer && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  Langsung Petani (Anti-Tengkulak)
                </span>
              )}
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  NEGOTIATION_STATUS_BADGE[negotiation.status].className
                }`}
              >
                {NEGOTIATION_STATUS_BADGE[negotiation.status].label}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Penjual: <strong>{negotiation.seller.name}</strong> (
              {negotiation.seller.role}) {" · "} Pembeli:{" "}
              <strong>{negotiation.buyer.name}</strong> ({negotiation.buyer.role})
            </p>
          </div>

          <div className="text-left sm:text-right text-xs">
            <div className="text-stone-500">
              Harga Awal: Rp {negotiation.initialPrice.toLocaleString("id-ID")}/
              {negotiation.product.unit}
            </div>
            <div className="text-sm font-extrabold text-[#143628]">
              Tawaran Kini: Rp {negotiation.offeredPrice.toLocaleString("id-ID")}/
              {negotiation.product.unit}
            </div>
            <div className="text-[11px] text-stone-600">
              Qty:{" "}
              <strong>
                {negotiation.quantity} {negotiation.product.unit}
              </strong>{" "}
              (Total Rp{" "}
              {(negotiation.offeredPrice * negotiation.quantity).toLocaleString(
                "id-ID"
              )}
              )
            </div>
          </div>
        </div>

        {(negotiation.marketSurgePct || negotiation.fairPriceMin) && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Sinyal Pasar:</strong>{" "}
              {negotiation.marketLabel || "Pasar Stabil"}
              {negotiation.marketSurgePct && negotiation.marketSurgePct > 0
                ? ` • Kenaikan wajar +${negotiation.marketSurgePct}% karena demand tinggi & supply terbatas`
                : ""}
            </span>
            {negotiation.fairPriceMin && negotiation.fairPriceMax && (
              <span className="font-semibold">
                Rentang Wajar: Rp{" "}
                {negotiation.fairPriceMin.toLocaleString("id-ID")} – Rp{" "}
                {negotiation.fairPriceMax.toLocaleString("id-ID")}/
                {negotiation.product.unit}
              </span>
            )}
          </div>
        )}

        {isActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-stone-500">
              {negotiation.lastOfferById === currentUserId
                ? "Tawaran terakhir berasal dari Anda. Menunggu respons pihak lawan."
                : "Pihak lawan mengajukan tawaran terbaru. Anda bisa langsung menyepakati atau menawar balik."}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {negotiation.lastOfferById !== currentUserId && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onDecision("ACCEPTED")}
                  className="px-3.5 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  ✓ Sepakati Harga
                </button>
              )}
              {negotiation.lastOfferById !== currentUserId && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onDecision("REJECTED")}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Tolak
                </button>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => onDecision("CANCELLED")}
                className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        {canCheckoutDeal && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-emerald-950">
              <strong>Kesepakatan Harga Tercapai!</strong> Lanjutkan menjadi pesanan resmi pada harga{" "}
              <strong>
                Rp {(negotiation.agreedPrice ?? negotiation.offeredPrice).toLocaleString("id-ID")}/{negotiation.product.unit}
              </strong>{" "}
              ({negotiation.quantity} {negotiation.product.unit}).
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={onCheckoutAgreed}
              className="px-4 py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {loading ? "Memproses..." : "Buat Pesanan di Harga Kesepakatan"}
            </button>
          </div>
        )}
      </div>

      {/* Riwayat Pesan */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50/60">
        {negotiation.messages.map((m) => {
          const isMine = m.senderId === currentUserId;
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 shadow-2xs ${
                  isMine
                    ? "bg-[#143628] text-white rounded-br-sm"
                    : "bg-white border border-stone-200 text-stone-800 rounded-bl-sm"
                }`}
              >
                <div
                  className={`text-[10px] font-semibold ${
                    isMine ? "text-[#E2B563]" : "text-stone-500"
                  }`}
                >
                  {m.sender.name} ({m.senderRole})
                </div>
                <p className="leading-relaxed whitespace-pre-wrap">{m.message}</p>
                {(m.proposedPrice || m.proposedQty) && (
                  <div
                    className={`mt-1 pt-1 border-t text-[11px] font-bold ${
                      isMine
                        ? "border-white/20 text-[#E2B563]"
                        : "border-stone-100 text-[#143628]"
                    }`}
                  >
                    {m.proposedPrice
                      ? `Tawaran Harga: Rp ${m.proposedPrice.toLocaleString("id-ID")}/${negotiation.product.unit}`
                      : ""}
                    {m.proposedPrice && m.proposedQty ? " · " : ""}
                    {m.proposedQty
                      ? `Jumlah: ${m.proposedQty} ${negotiation.product.unit}`
                      : ""}
                  </div>
                )}
              </div>
              <span className="text-[10px] text-stone-400 mt-0.5 px-1">
                {new Date(m.createdAt).toLocaleString("id-ID", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          );
        })}
      </div>

      {/* Form Kirim Pesan / Tawaran Balik */}
      {isActive && (
        <form
          onSubmit={handleSubmit}
          className="p-3.5 border-t border-stone-200 bg-white space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <input
              type="number"
              min="1"
              value={counterPrice}
              onChange={(e) => setCounterPrice(e.target.value)}
              placeholder={`Tawaran harga baru (opsional, Rp/${negotiation.product.unit})`}
              className="border border-stone-300 rounded-xl px-3 py-2 outline-none focus:border-[#143628]"
            />
            <input
              type="number"
              min={minQty}
              max={negotiation.product.stock}
              value={counterQty}
              onChange={(e) => setCounterQty(e.target.value)}
              placeholder={`Ubah jumlah (opsional, ${minQty > 1 ? `min ${minQty}–` : "maks "}${negotiation.product.stock} ${negotiation.product.unit})`}
              className="border border-stone-300 rounded-xl px-3 py-2 outline-none focus:border-[#143628]"
            />
          </div>
          {isCounterPriceUnfair &&
            negotiation.fairPriceMin !== null &&
            negotiation.fairPriceMax !== null && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2 text-[11px]">
                <strong>Peringatan Harga Tidak Wajar:</strong> Tawaran Rp{" "}
                {Number(counterPrice).toLocaleString("id-ID")}/
                {negotiation.product.unit} berada di luar rentang wajar (Rp{" "}
                {negotiation.fairPriceMin.toLocaleString("id-ID")} – Rp{" "}
                {negotiation.fairPriceMax.toLocaleString("id-ID")}). Ini hanya
                peringatan — Anda tetap dapat mengirim tawaran dan melanjutkan
                transaksi.
              </div>
            )}
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              placeholder="Tulis pesan negosiasi atau alasan penawaran Anda..."
              className="flex-1 min-w-0 border border-stone-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {loading ? "Mengirim..." : "Kirim"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
