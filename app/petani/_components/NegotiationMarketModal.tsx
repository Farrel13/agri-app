"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ModalDialog from "@/components/ModalDialog";
import { updateProductNegotiationSettingsAction } from "@/app/negosiasi/actions";
import type { Product, ToastMessage } from "../_types";

interface NegotiationMarketModalProps {
  product: Product | null;
  onClose: () => void;
  onMessage: (msg: ToastMessage | null) => void;
}

function NegotiationMarketForm({
  product,
  onClose,
  onMessage,
}: {
  product: Product;
  onClose: () => void;
  onMessage: (msg: ToastMessage | null) => void;
}) {
  const router = useRouter();
  const [isNegotiable, setIsNegotiable] = useState<boolean>(
    product.isNegotiable ? true : true
  );
  const [minQty, setMinQty] = useState<string>(
    product.minNegotiationQty && product.minNegotiationQty > 0
      ? String(product.minNegotiationQty)
      : "1"
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      onMessage(null);
      const res = await updateProductNegotiationSettingsAction({
        productId: product.id,
        isNegotiable,
        minNegotiationQty: isNegotiable ? Number(minQty) : null,
      });

      onMessage({ type: res.success ? "success" : "error", text: res.message });
      if (res.success) {
        router.refresh();
        onClose();
      }
    } catch (err) {
      console.error("Gagal memperbarui pengaturan pasar negosiasi:", err);
      onMessage({
        type: "error",
        text: "Terjadi kesalahan saat menyimpan pengaturan pasar negosiasi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-stone-200 pb-3">
        <div>
          <h2 className="font-bold text-stone-900 text-base">
            {product.isNegotiable
              ? "Atur Pasar Negosiasi"
              : "Masukkan ke Pasar Negosiasi"}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Atur agar pembeli dapat bernegosiasi langsung dengan minimal jumlah
            beli yang Anda tentukan.
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup modal pasar negosiasi"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-700 font-bold text-sm p-1 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex items-center justify-between gap-2 text-xs">
        <div>
          <p className="font-bold text-stone-900 text-sm">{product.name}</p>
          <p className="text-stone-500 mt-0.5">
            Stok tersedia:{" "}
            <strong className="text-stone-800">
              {product.stock} {product.unit}
            </strong>
          </p>
        </div>
        <div className="text-right">
          <span className="font-extrabold text-[#143628] text-sm">
            Rp {product.priceFarmer.toLocaleString("id-ID")}
          </span>
          <span className="text-stone-500 text-xs">/{product.unit}</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <label className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 cursor-pointer font-semibold text-stone-800">
          <input
            type="checkbox"
            checked={isNegotiable}
            onChange={(e) => setIsNegotiable(e.target.checked)}
            className="accent-[#143628] w-4 h-4 cursor-pointer"
          />
          <span>Aktifkan Negosiasi untuk produk ini</span>
        </label>

        {isNegotiable && (
          <div className="space-y-1.5">
            <label className="block font-semibold text-stone-700">
              Minimal Beli untuk Nego ({product.unit})
            </label>
            <input
              type="number"
              required
              min={1}
              max={product.stock}
              value={minQty}
              onChange={(e) => setMinQty(e.target.value)}
              placeholder={`cth: 5 (maks ${product.stock})`}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
            />
            <p className="text-[11px] text-stone-500">
              Pembeli hanya bisa mengajukan negosiasi jika membeli minimal{" "}
              <strong className="text-stone-800">
                {Number(minQty) > 0 ? minQty : 1} {product.unit}
              </strong>{" "}
              (maks {product.stock} {product.unit}).
            </p>
          </div>
        )}

        <div className="flex gap-2.5 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white font-bold transition cursor-pointer disabled:opacity-50"
          >
            {loading
              ? "Menyimpan..."
              : isNegotiable
              ? "Simpan & Buka di Pasar Nego"
              : "Nonaktifkan dari Pasar Nego"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function NegotiationMarketModal({
  product,
  onClose,
  onMessage,
}: NegotiationMarketModalProps) {
  return (
    <ModalDialog
      isOpen={!!product}
      onClose={onClose}
      ariaLabel="Pengaturan Pasar Negosiasi"
      maxWidthClass="max-w-md"
    >
      {product && (
        <NegotiationMarketForm
          key={`${product.id}-${product.isNegotiable}-${product.minNegotiationQty ?? ""}`}
          product={product}
          onClose={onClose}
          onMessage={onMessage}
        />
      )}
    </ModalDialog>
  );
}
