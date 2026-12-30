"use client";

import { useState } from "react";
import Link from "next/link";
import type { FarmerOwnProduct } from "../_types";

interface FarmerNegotiableProductsTabProps {
  products: FarmerOwnProduct[];
  loading: boolean;
  onSaveSettings: (payload: {
    productId: string;
    isNegotiable: boolean;
    minNegotiationQty: number | null;
  }) => Promise<void>;
}

function FarmerProductSettingCard({
  product,
  loading,
  onSaveSettings,
}: {
  product: FarmerOwnProduct;
  loading: boolean;
  onSaveSettings: FarmerNegotiableProductsTabProps["onSaveSettings"];
}) {
  const [isNegotiable, setIsNegotiable] = useState(product.isNegotiable);
  const [minQty, setMinQty] = useState(
    product.minNegotiationQty ? String(product.minNegotiationQty) : "1"
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSaveSettings({
      productId: product.id,
      isNegotiable,
      minNegotiationQty: isNegotiable ? Number(minQty) : null,
    });
    setSaving(false);
  };

  const hasChanges =
    isNegotiable !== product.isNegotiable ||
    (isNegotiable && Number(minQty) !== (product.minNegotiationQty ?? 0));

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between gap-3 shadow-2xs"
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-stone-900">{product.name}</h3>
            <p className="text-[11px] text-stone-500">
              Stok tersedia:{" "}
              <strong className="text-stone-800">
                {product.stock} {product.unit}
              </strong>
            </p>
          </div>
          <span
            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 border ${
              product.isNegotiable
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-stone-100 text-stone-600 border-stone-200"
            }`}
          >
            {product.isNegotiable
              ? `Bisa Dinego · Min. ${product.minNegotiationQty ?? 1} ${product.unit}`
              : "Tidak Bisa Dinego"}
          </span>
        </div>

        <div className="text-base font-extrabold text-[#143628]">
          Rp {product.priceFarmer.toLocaleString("id-ID")}
          <span className="text-xs font-normal text-stone-500">
            /{product.unit}
          </span>
        </div>

        <label className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 cursor-pointer text-xs font-semibold text-stone-800">
          <input
            type="checkbox"
            checked={isNegotiable}
            onChange={(e) => setIsNegotiable(e.target.checked)}
            className="accent-[#143628] w-4 h-4 cursor-pointer"
          />
          <span>Aktifkan Negosiasi untuk produk ini</span>
        </label>

        {isNegotiable && (
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-stone-700">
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
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-xs font-semibold text-stone-900 outline-none focus:border-[#143628]"
            />
            <p className="text-[10px] text-stone-500">
              Pembeli hanya bisa mengajukan negosiasi jika membeli minimal{" "}
              <strong>
                {Number(minQty) > 0 ? minQty : 1} {product.unit}
              </strong>{" "}
              (maks {product.stock} {product.unit}).
            </p>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading || saving || !hasChanges}
        className="w-full py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
      >
        {saving ? "Menyimpan..." : "Simpan Pengaturan Nego"}
      </button>
    </form>
  );
}

export default function FarmerNegotiableProductsTab({
  products,
  loading,
  onSaveSettings,
}: FarmerNegotiableProductsTabProps) {
  const activeCount = products.filter((p) => p.isNegotiable).length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            Pengaturan Komoditas yang Bisa Dinego ({activeCount} aktif dari{" "}
            {products.length} panen)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Tentukan hasil panen mana saja yang boleh dinegosiasikan oleh pembeli
            beserta minimal jumlah pembeliannya.
          </p>
        </div>
        <Link
          href="/petani/tambah"
          className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition shrink-0 text-center"
        >
          + Tambah Hasil Panen
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-2">
          <p className="text-xs text-stone-500">
            Anda belum memiliki komoditas panen aktif dengan stok tersedia.
          </p>
          <Link
            href="/petani/tambah"
            className="inline-block px-4 py-2 rounded-xl bg-[#143628] text-white text-xs font-bold"
          >
            Daftarkan Hasil Panen
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((product) => (
            <FarmerProductSettingCard
              key={`${product.id}-${product.isNegotiable}-${product.minNegotiationQty ?? ""}`}
              product={product}
              loading={loading}
              onSaveSettings={onSaveSettings}
            />
          ))}
        </div>
      )}
    </div>
  );
}
