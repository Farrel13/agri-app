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
      className="w-full lg:w-[30%] shrink-0 sticky top-20 scroll-mt-20"
    >
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
        {/* Header Keranjang */}
        <div className="flex justify-between items-center border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-base">🛒</span>
            <span className="font-bold text-gray-900 text-sm">
              Keranjang Pesanan
            </span>
          </div>
          <span className="bg-lime-100 text-[#143628] text-xs font-bold px-2.5 py-0.5 rounded-full">
            {cart.length} item
          </span>
        </div>

        {/* Keranjang Kosong */}
        {cart.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400 text-lg"></div>
            <p className="text-xs font-semibold text-gray-700">
              Belum ada item di keranjang
            </p>
            <p className="text-[11px] text-gray-400 max-w-50 mx-auto">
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
                <p className="text-xs text-gray-500 font-medium mb-2">
                  Toko: {hubName}
                </p>
                {(items ?? []).map((item) => (
                  <div
                    key={item.product.id}
                    className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0"
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="text-sm font-medium text-gray-800 truncate">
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
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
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
                        className="w-11 text-center text-xs border border-gray-200 rounded-lg py-1 focus:outline-none focus:border-[#143628]"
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
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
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
            <p className="text-xs text-gray-400">
              Ongkir: Rp {DELIVERY_FEE_PER_HUB.toLocaleString("id-ID")} / Hub
            </p>

            {/* Pilih Alamat Pengiriman */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-gray-700">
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
                  className="w-full text-xs text-center p-2.5 border border-dashed border-gray-300 rounded-xl text-[#143628] bg-white font-medium hover:bg-lime-50 transition"
                >
                  + Tambah Alamat
                </button>
              ) : (
                <select
                  value={selectedAddressId}
                  onChange={(e) => onSelectAddress(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl p-2 text-xs bg-white focus:outline-none focus:border-[#143628]"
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
                <label className="block text-xs font-semibold text-gray-700">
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
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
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
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>Rp {subtotalAmount.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-gray-400 text-xs">
                <span>Ongkir ({hubCount} Hub)</span>
                <span>Rp {deliveryFeeTotal.toLocaleString("id-ID")}</span>
              </div>
              <hr className="border-gray-100 my-1" />
              <div className="flex justify-between font-bold text-base">
                <span className="text-gray-900">Total</span>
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
