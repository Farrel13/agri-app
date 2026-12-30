"use client";

import { useState } from "react";
import Image from "next/image";
import ModalDialog from "@/components/ModalDialog";
import {
  DELIVERY_FEE_PER_HUB,
  type Address,
  type FarmerHarvestProduct,
  type PaymentMethod,
} from "../../_types";

interface DirectFarmerMarketSectionProps {
  farmerProducts: FarmerHarvestProduct[];
  addresses: Address[];
  selectedAddressId: string;
  availableRevenueBalance: number;
  loading: boolean;
  onSelectAddress: (id: string) => void;
  onOpenAddressModal: () => void;
  onPlaceDirectOrder: (payload: {
    productId: string;
    quantity: number;
    addressId: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<boolean>;
}

function DirectFarmerOrderForm({
  product,
  addresses,
  selectedAddressId,
  availableRevenueBalance,
  loading,
  onSelectAddress,
  onOpenAddressModal,
  onClose,
  onSubmit,
}: {
  product: FarmerHarvestProduct;
  addresses: Address[];
  selectedAddressId: string;
  availableRevenueBalance: number;
  loading: boolean;
  onSelectAddress: (id: string) => void;
  onOpenAddressModal: () => void;
  onClose: () => void;
  onSubmit: DirectFarmerMarketSectionProps["onPlaceDirectOrder"];
}) {
  const [qty, setQty] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("QRIS");
  const [notes, setNotes] = useState("");

  const parsedQty = Math.max(1, Math.min(product.stock, Math.floor(Number(qty) || 1)));
  const subtotal = parsedQty * product.priceFarmer;
  const grandTotal = subtotal + DELIVERY_FEE_PER_HUB;
  const isInsufficientBalance =
    paymentMethod === "SALDO_PENDAPATAN" && availableRevenueBalance < grandTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isInsufficientBalance) return;
    const ok = await onSubmit({
      productId: product.id,
      quantity: parsedQty,
      addressId: selectedAddressId,
      paymentMethod,
      notes,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-stone-200 pb-3">
        <div>
          <h2 className="font-bold text-stone-900 text-base">
            Transaksi Langsung dengan Petani
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Petani: <strong className="text-stone-800">{product.user.name || "Mitra Tani"}</strong>
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup modal transaksi petani"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-700 font-bold text-sm p-1 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <div className="rounded-xl border border-[#C5D7CA] bg-[#EBF1EC] p-3 flex items-center justify-between gap-2 text-xs">
        <div>
          <p className="font-bold text-stone-900 text-sm">{product.name}</p>
          <p className="text-[#143628]/80 mt-0.5">
            Stok tersedia:{" "}
            <strong className="text-[#143628]">
              {product.stock} {product.unit}
            </strong>
          </p>
        </div>
        <div className="text-right">
          <span className="font-extrabold text-[#143628] text-sm">
            Rp {product.priceFarmer.toLocaleString("id-ID")}
          </span>
          <span className="text-stone-600 text-xs">/{product.unit}</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Jumlah Beli ({product.unit})
          </label>
          <input
            type="number"
            required
            min={1}
            max={product.stock}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-stone-700">Alamat Pengiriman</label>
            <button
              type="button"
              onClick={onOpenAddressModal}
              className="text-[11px] font-semibold text-[#143628] hover:underline cursor-pointer"
            >
              + Tambah Alamat
            </button>
          </div>
          {addresses.length > 0 ? (
            <select
              value={selectedAddressId}
              onChange={(e) => onSelectAddress(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-800 outline-none focus:border-[#143628]"
            >
              {addresses.map((addr) => (
                <option key={addr.id} value={addr.id}>
                  {addr.label} — {addr.street}, {addr.city}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Belum ada alamat tersimpan. Sistem akan menggunakan alamat default dapur restoran.
            </p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Metode Pembayaran
          </label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            className="w-full border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-800 outline-none focus:border-[#143628]"
          >
            <option value="QRIS">QRIS</option>
            <option value="TRANSFER_BANK">Transfer Bank</option>
            <option value="E_WALLET">E-Wallet</option>
            <option value="SALDO_PENDAPATAN">
              Saldo Pendapatan Menu (Rp {availableRevenueBalance.toLocaleString("id-ID")})
            </option>
          </select>
          {isInsufficientBalance && (
            <p className="text-[11px] text-rose-700 font-semibold mt-1">
              Saldo pendapatan tidak mencukupi (tersedia Rp {availableRevenueBalance.toLocaleString("id-ID")}).
            </p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Catatan untuk Petani <span className="text-stone-400 font-normal">(Opsional)</span>
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="cth: Mohon kirim pagi hari dalam kondisi segar"
            className="w-full border border-stone-300 rounded-xl px-3 py-2 text-stone-900 outline-none focus:border-[#143628]"
          />
        </div>

        <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-1">
          <div className="flex justify-between text-stone-600">
            <span>
              Subtotal ({parsedQty} {product.unit} × Rp {product.priceFarmer.toLocaleString("id-ID")})
            </span>
            <span className="font-semibold text-stone-900">
              Rp {subtotal.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="flex justify-between text-stone-600">
            <span>Ongkos Kirim</span>
            <span className="font-semibold text-stone-900">
              Rp {DELIVERY_FEE_PER_HUB.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="flex justify-between text-[#143628] font-extrabold text-sm pt-1.5 border-t border-stone-200">
            <span>Total Tagihan</span>
            <span>Rp {grandTotal.toLocaleString("id-ID")}</span>
          </div>
        </div>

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
            disabled={loading || isInsufficientBalance}
            className="flex-1 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white font-bold transition cursor-pointer disabled:opacity-50"
          >
            {loading ? "Memproses..." : "Buat Pesanan ke Petani"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DirectFarmerMarketSection({
  farmerProducts,
  addresses,
  selectedAddressId,
  availableRevenueBalance,
  loading,
  onSelectAddress,
  onOpenAddressModal,
  onPlaceDirectOrder,
}: DirectFarmerMarketSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<FarmerHarvestProduct | null>(null);

  const filtered = farmerProducts.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.user.name || "").toLowerCase().includes(q) ||
      (p.user.city || "").toLowerCase().includes(q) ||
      (p.user.province || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E5E2DA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-stone-900">
            Panen Langsung dari Petani ({filtered.length} Komoditas)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Pesan hasil panen segar langsung ke petani tanpa menunggu verifikasi pedagang Hub.
          </p>
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari komoditas, petani, atau kota..."
          className="w-full sm:max-w-xs border border-stone-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E2DA] p-10 text-center">
          <p className="text-sm font-semibold text-stone-700">
            Belum ada hasil panen petani yang tersedia saat ini.
          </p>
          <p className="text-xs text-stone-400 mt-1">
            Coba ubah kata kunci pencarian atau periksa kembali Katalog Bahan dari Toko Hub.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-[#E5E2DA] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-sm transition"
            >
              <div>
                <div className="relative h-40 w-full bg-stone-100 overflow-hidden">
                  {p.imageUrl ? (
                    <Image
                      src={p.imageUrl}
                      alt={p.name}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-stone-400 bg-[#F1EFE9]">
                      Tanpa Foto
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 bg-[#143628]/95 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    Langsung Petani
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm text-stone-900 line-clamp-1">
                      {p.name}
                    </h3>
                    <span className="shrink-0 bg-[#F1EFE9] text-stone-700 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                      Stok: {p.stock} {p.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-base font-extrabold text-[#143628]">
                      Rp {p.priceFarmer.toLocaleString("id-ID")}
                    </span>
                    <span className="text-xs text-stone-500">/{p.unit}</span>
                  </div>

                  <div className="text-xs text-stone-500 border-t border-[#E5E2DA]/70 pt-2 flex items-center justify-between gap-2">
                    <span className="truncate">
                      Petani:{" "}
                      <strong className="text-stone-800">
                        {p.user.name || "Mitra Tani"}
                      </strong>
                    </span>
                    {(p.user.city || p.user.province) && (
                      <span className="text-[11px] text-stone-500 truncate">
                        {[p.user.city, p.user.province].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 pt-0">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(p)}
                  className="w-full py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  Beli Langsung dari Petani
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        ariaLabel="Transaksi Langsung dengan Petani"
        maxWidthClass="max-w-md"
      >
        {selectedProduct && (
          <DirectFarmerOrderForm
            key={selectedProduct.id}
            product={selectedProduct}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            availableRevenueBalance={availableRevenueBalance}
            loading={loading}
            onSelectAddress={onSelectAddress}
            onOpenAddressModal={onOpenAddressModal}
            onClose={() => setSelectedProduct(null)}
            onSubmit={onPlaceDirectOrder}
          />
        )}
      </ModalDialog>
    </div>
  );
}
