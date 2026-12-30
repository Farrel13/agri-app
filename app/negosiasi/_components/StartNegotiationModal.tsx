"use client";

import { useState } from "react";
import type { OpenNegotiableProduct } from "../_types";

interface StartNegotiationModalProps {
  product: OpenNegotiableProduct | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    productId: string;
    quantity: number;
    offeredPrice: number;
    message: string;
  }) => Promise<void>;
}

function StartNegotiationForm({
  product,
  loading,
  onClose,
  onSubmit,
}: {
  product: OpenNegotiableProduct;
  loading: boolean;
  onClose: () => void;
  onSubmit: StartNegotiationModalProps["onSubmit"];
}) {
  const minQty =
    product.minNegotiationQty && product.minNegotiationQty > 0
      ? product.minNegotiationQty
      : 1;
  const [offerQty, setOfferQty] = useState(
    String(Math.min(Math.max(minQty, 1), product.stock))
  );
  const [offerPrice, setOfferPrice] = useState(
    String(product.marketSignal?.adjustedFairPrice ?? product.displayPrice)
  );
  const [offerNote, setOfferNote] = useState("");

  const isOfferUnfair =
    offerPrice.trim() !== "" &&
    Boolean(product.marketSignal?.fairPriceMax) &&
    Boolean(product.marketSignal?.fairPriceMin) &&
    (Number(offerPrice) > (product.marketSignal?.fairPriceMax ?? 0) ||
      Number(offerPrice) < (product.marketSignal?.fairPriceMin ?? 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      productId: product.id,
      quantity: Number(offerQty),
      offeredPrice: Number(offerPrice),
      message: offerNote,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-5 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
          <div>
            <h3 className="font-bold text-base text-stone-900">
              Mulai Negosiasi: {product.name}
            </h3>
            <p className="text-xs text-stone-500">
              Langsung dengan {product.sellerName} ({product.sellerRole}) —
              tanpa perantara &amp; tanpa Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {product.marketSignal && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-1">
            <div className="font-bold flex items-center justify-between">
              <span>{product.marketSignal.label}</span>
              {product.marketSignal.fairSurgePct > 0 && (
                <span>+{product.marketSignal.fairSurgePct}% Wajar</span>
              )}
            </div>
            <p className="text-[11px]">{product.marketSignal.explanation}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Jumlah ({product.unit}){minQty > 1 ? ` · Min. ${minQty}` : ""}
              </label>
              <input
                type="number"
                required
                min={minQty}
                max={product.stock}
                value={offerQty}
                onChange={(e) => setOfferQty(e.target.value)}
                className="w-full border border-stone-300 rounded-xl px-3 py-2 font-semibold outline-none focus:border-[#143628]"
              />
              {minQty > 1 && (
                <p className="text-[10px] text-emerald-800 mt-1 font-medium">
                  Minimal beli dari penjual: {minQty} {product.unit} (stok: {product.stock} {product.unit})
                </p>
              )}
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Harga Tawaran (Rp/{product.unit})
              </label>
              <input
                type="number"
                required
                min="1"
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                className="w-full border border-stone-300 rounded-xl px-3 py-2 font-semibold outline-none focus:border-[#143628]"
              />
            </div>
          </div>

          {isOfferUnfair &&
            product.marketSignal?.fairPriceMin &&
            product.marketSignal?.fairPriceMax && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2 text-[11px]">
                <strong>Peringatan Harga Tidak Wajar:</strong> Harga Rp{" "}
                {Number(offerPrice).toLocaleString("id-ID")}/{product.unit}{" "}
                berada di luar rentang wajar pasar (Rp{" "}
                {product.marketSignal.fairPriceMin.toLocaleString("id-ID")} – Rp{" "}
                {product.marketSignal.fairPriceMax.toLocaleString("id-ID")}). Ini
                hanya alert informasi — negosiasi &amp; transaksi tetap dapat
                dilakukan.
              </div>
            )}

          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Pesan Pembuka untuk Penjual
            </label>
            <textarea
              rows={3}
              value={offerNote}
              onChange={(e) => setOfferNote(e.target.value)}
              placeholder="Contoh: Halo Pak/Bu, saya ingin ambil langsung untuk kebutuhan dapur minggu ini, apakah bisa di harga tersebut?"
              className="w-full border border-stone-300 rounded-xl px-3 py-2 outline-none focus:border-[#143628]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {loading ? "Membuka..." : "Kirim Tawaran Langsung"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function StartNegotiationModal(
  props: StartNegotiationModalProps
) {
  if (!props.product) return null;
  return <StartNegotiationForm key={props.product.id} {...props} product={props.product} />;
}
