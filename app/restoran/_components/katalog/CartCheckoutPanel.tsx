"use client";

import {
  DELIVERY_FEE_PER_HUB,
  type Address,
  type CartItem,
  type PaymentMethod,
} from "../../_types";

interface CartCheckoutPanelProps {
  cart: CartItem[];
  cartByHub: Partial<Record<string, CartItem[]>>;
  hubCount: number;
  subtotalAmount: number;
  deliveryFeeTotal: number;
  grandTotal: number;
  addresses: Address[];
  selectedAddressId: string;
  paymentMethod: PaymentMethod;
  availableRevenueBalance: number;
  isInsufficientBalance: boolean;
  loading: boolean;
  onUpdateQuantity: (productId: string, newQty: number, maxStock: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onSelectAddress: (addressId: string) => void;
  onOpenAddressModal: () => void;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onCheckout: () => void;
}

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "QRIS",
  "TRANSFER_BANK",
  "E_WALLET",
  "SALDO_PENDAPATAN",
];

export default function CartCheckoutPanel({
  cart,
  cartByHub,
  hubCount,
  subtotalAmount,
  deliveryFeeTotal,
  grandTotal,
  addresses,
  selectedAddressId,
  paymentMethod,
  availableRevenueBalance,
  isInsufficientBalance,
  loading,
  onUpdateQuantity,
  onRemoveFromCart,
  onSelectAddress,
  onOpenAddressModal,
  onSelectPaymentMethod,
  onCheckout,
}: CartCheckoutPanelProps) {
  return (
    <div
      id="keranjang-restoran"
      className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-20 scroll-mt-20"
    >
      <div className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xs p-5 space-y-4">
        {/* Header Keranjang */}
        <div className="flex justify-between items-center border-b border-[#E5E2DA]/80 pb-3">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-[#143628]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span className="font-bold text-stone-900 text-sm">
              Keranjang Pesanan
            </span>
          </div>
          <span className="bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] text-xs font-semibold px-2.5 py-0.5 rounded-md">
            {cart.length} item
          </span>
        </div>

        {/* Keranjang Kosong */}
        {cart.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-[#F1EFE9] flex items-center justify-center mx-auto text-stone-400">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <p className="text-xs font-semibold text-stone-700">
              Belum ada item di keranjang
            </p>
            <p className="text-[11px] text-stone-400 max-w-50 mx-auto">
              Pilih bahan pangan segar di katalog sebelah kiri untuk mulai
              memesan.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Info Split Multi-Hub */}
            {hubCount > 1 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-700">
                <strong>Split Order Otomatis:</strong> Bahan berasal dari{" "}
                <strong>{hubCount} Toko Hub</strong> berbeda. Pesanan akan
                dipisah otomatis.
              </div>
            )}

            {/* Item Keranjang per Hub */}
            {Object.entries(cartByHub).map(([hubName, items]) => (
              <div key={hubName}>
                <p className="text-xs text-stone-500 font-medium mb-2">
                  Toko: {hubName}
                </p>
                {(items ?? []).map((item) => (
                  <div
                    key={item.product.id}
                    className="flex justify-between items-center py-2 border-b border-stone-50 last:border-0"
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="text-sm font-medium text-stone-800 truncate">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-[#143628] font-semibold">
                        Rp{" "}
                        {(
                          (item.product.priceHub || 0) * item.quantity
                        ).toLocaleString("id-ID")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(
                            item.product.id,
                            item.quantity - 1,
                            item.product.stock
                          )
                        }
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                        aria-label="Kurangi jumlah"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={item.product.stock}
                        value={item.quantity}
                        onChange={(e) =>
                          onUpdateQuantity(
                            item.product.id,
                            Number(e.target.value),
                            item.product.stock
                          )
                        }
                        className="w-11 text-center text-xs border border-stone-200 rounded-lg py-1 focus:outline-none focus:border-[#143628]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(
                            item.product.id,
                            item.quantity + 1,
                            item.product.stock
                          )
                        }
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                        aria-label="Tambah jumlah"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFromCart(item.product.id)}
                        className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1.5 cursor-pointer"
                        title="Hapus item"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

            {/* Info Ongkir */}
            <p className="text-xs text-stone-400">
              Ongkir: Rp {DELIVERY_FEE_PER_HUB.toLocaleString("id-ID")} / Hub
            </p>

            {/* Pilih Alamat Pengiriman */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-stone-700">
                  Alamat Pengiriman
                </label>
                <button
                  type="button"
                  onClick={onOpenAddressModal}
                  className="text-xs text-[#143628] font-semibold hover:underline"
                >
                  + Tambah Alamat
                </button>
              </div>
              {addresses.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenAddressModal}
                  className="w-full text-xs text-center p-2.5 border border-dashed border-stone-300 rounded-xl text-[#143628] bg-white font-medium hover:bg-[#dce7df] transition"
                >
                  + Tambah Alamat
                </button>
              ) : (
                <select
                  value={selectedAddressId}
                  onChange={(e) => onSelectAddress(e.target.value)}
                  className="w-full border border-stone-200 rounded-xl p-2 text-xs bg-white focus:outline-none focus:border-[#143628]"
                >
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} - {a.street}, {a.city}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Metode Pembayaran */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-stone-700">
                  Metode Pembayaran
                </label>
                <span className="text-[11px] font-semibold text-[#143628]">
                  Saldo Menu: Rp{" "}
                  {availableRevenueBalance.toLocaleString("id-ID")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSelectPaymentMethod(m)}
                    className={`py-2 px-1.5 rounded-xl text-xs font-semibold transition text-center cursor-pointer ${
                      paymentMethod === m
                        ? "bg-[#143628] text-white"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                    }`}
                  >
                    {m === "QRIS"
                      ? "QRIS"
                      : m === "TRANSFER_BANK"
                      ? "Transfer"
                      : m === "E_WALLET"
                      ? "E-Wallet"
                      : "Saldo Pendapatan"}
                  </button>
                ))}
              </div>
              {paymentMethod === "SALDO_PENDAPATAN" && (
                <div
                  className={`mt-2 rounded-xl p-2 text-[11px] border ${
                    isInsufficientBalance
                      ? "bg-rose-50 border-rose-200 text-rose-700"
                      : "bg-emerald-50 border-emerald-200 text-[#143628]"
                  }`}
                >
                  {isInsufficientBalance ? (
                    <span>
                      Saldo pendapatan menu (Rp{" "}
                      {availableRevenueBalance.toLocaleString("id-ID")}) belum
                      cukup untuk total Rp {grandTotal.toLocaleString("id-ID")}.
                    </span>
                  ) : (
                    <span>
                      Langsung lunas dari Saldo Pendapatan Menu. Sisa saldo
                      nanti:{" "}
                      <strong>
                        Rp{" "}
                        {(availableRevenueBalance - grandTotal).toLocaleString(
                          "id-ID"
                        )}
                      </strong>
                      .
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Ringkasan Biaya */}
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>Rp {subtotalAmount.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-stone-400 text-xs">
                <span>Ongkir ({hubCount} Hub)</span>
                <span>Rp {deliveryFeeTotal.toLocaleString("id-ID")}</span>
              </div>
              <hr className="border-stone-100 my-1" />
              <div className="flex justify-between font-bold text-base">
                <span className="text-stone-900">Total</span>
                <span className="text-[#143628]">
                  Rp {grandTotal.toLocaleString("id-ID")}
                </span>
              </div>
            </div>

            {/* Tombol Checkout */}
            <button
              onClick={onCheckout}
              disabled={loading || isInsufficientBalance}
              className="w-full py-3 bg-[#143628] hover:bg-[#0e271d] text-white rounded-xl font-bold text-sm transition shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? "Membuat Pesanan..."
                : paymentMethod === "SALDO_PENDAPATAN"
                ? "Pesan & Bayar Pakai Saldo"
                : "Pesan dan Lanjut Pembayaran"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
