"use client";

import type { SandboxPaymentMethod } from "@/app/menu/actions";
import type { PublicCartItem } from "./types";

interface PublicMenuCartSidebarProps {
  baseId: string;
  cart: PublicCartItem[];
  totalPortions: number;
  totalAmount: number;
  customerName: string;
  onCustomerNameChange: (value: string) => void;
  tableOrNote: string;
  onTableOrNoteChange: (value: string) => void;
  paymentMethod: SandboxPaymentMethod;
  onPaymentMethodChange: (value: SandboxPaymentMethod) => void;
  isRestaurantUser: boolean;
  isOwner: boolean;
  currentBalance: number;
  submittingOrder: boolean;
  onUpdateQuantity: (menuId: string, nextQty: number) => void;
  onResetCart: () => void;
  onPlaceOrder: () => void;
  onOpenSlip: () => void;
}

export default function PublicMenuCartSidebar({
  baseId,
  cart,
  totalPortions,
  totalAmount,
  customerName,
  onCustomerNameChange,
  tableOrNote,
  onTableOrNoteChange,
  paymentMethod,
  onPaymentMethodChange,
  isRestaurantUser,
  isOwner,
  currentBalance,
  submittingOrder,
  onUpdateQuantity,
  onResetCart,
  onPlaceOrder,
  onOpenSlip,
}: PublicMenuCartSidebarProps) {
  return (
    <>
      <aside
        id="ringkasan-pesanan"
        className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-20 scroll-mt-20"
      >
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-stone-100 pb-3">
            <span className="font-bold text-stone-900 text-sm">
              Pesanan Anda
            </span>
            <span className="bg-emerald-50 text-[#143628] border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {totalPortions} porsi
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs font-semibold text-stone-700">
                Daftar pesanan masih kosong
              </p>
              <p className="text-[11px] text-stone-600 max-w-52 mx-auto">
                Pilih menu di sebelah kiri untuk membuat daftar pesanan yang
                siap ditunjukkan ke kasir.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.menu.id}
                    className="flex justify-between items-center py-2 border-b border-stone-100 last:border-0 gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {item.menu.name}
                      </p>
                      <p className="text-[11px] text-emerald-700 font-bold">
                        Rp{" "}
                        {(
                          item.menu.sellingPrice * item.quantity
                        ).toLocaleString("id-ID")}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        Stok: {item.menu.stock} {item.menu.yieldUnit || "porsi"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.menu.id, item.quantity - 1)
                        }
                        className="w-6 h-7 flex items-center justify-center rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                        aria-label={`Kurangi ${item.menu.name}`}
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, item.menu.stock)}
                        aria-label={`Jumlah ${item.menu.name}`}
                        value={item.quantity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!isNaN(val) && val > 0) {
                            onUpdateQuantity(item.menu.id, val);
                          }
                        }}
                        className="w-12 text-center text-xs font-bold text-stone-900 border border-stone-300 rounded-lg py-1 outline-none focus:border-[#143628]"
                      />
                      <button
                        type="button"
                        disabled={item.quantity >= item.menu.stock}
                        onClick={() =>
                          onUpdateQuantity(item.menu.id, item.quantity + 1)
                        }
                        className="w-6 h-7 flex items-center justify-center rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-stone-700 cursor-pointer"
                        aria-label={`Tambah ${item.menu.name}`}
                      >
                        +
                      </button>
                      {item.menu.stock > 0 && item.quantity < item.menu.stock && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.menu.id, item.menu.stock)
                          }
                          className="px-1.5 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#143628] border border-emerald-200 text-[10px] font-bold cursor-pointer"
                          title={`Beli semua stok (${item.menu.stock})`}
                        >
                          Semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.menu.id, 0)}
                        className="text-rose-500 hover:text-rose-700 text-xs font-bold px-1 cursor-pointer"
                        aria-label={`Hapus ${item.menu.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor={`${baseId}-cust-name`}
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Nama Pemesan <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id={`${baseId}-cust-name`}
                    type="text"
                    maxLength={80}
                    autoComplete="name"
                    placeholder="cth: Andi"
                    value={customerName}
                    onChange={(e) => onCustomerNameChange(e.target.value)}
                    className="w-full border border-stone-300 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${baseId}-cust-note`}
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Nomor Meja / Catatan
                  </label>
                  <input
                    id={`${baseId}-cust-note`}
                    type="text"
                    maxLength={120}
                    placeholder="cth: Meja 5, tidak pedas"
                    value={tableOrNote}
                    onChange={(e) => onTableOrNoteChange(e.target.value)}
                    className="w-full border border-stone-300 rounded-xl p-2 text-xs outline-none focus:border-[#143628]"
                  />
                </div>

                {isRestaurantUser ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-stone-700">
                        Pembayaran Otomatis Akun Restoran
                      </span>
                      <span className="text-[11px] font-bold text-[#143628]">
                        Saldo: Rp {currentBalance.toLocaleString("id-ID")}
                      </span>
                    </div>
                    <div
                      className={`rounded-xl p-2.5 text-[11px] border ${
                        currentBalance < totalAmount
                          ? "bg-rose-50 border-rose-200 text-rose-700"
                          : "bg-amber-50 border-amber-200 text-amber-900"
                      }`}
                    >
                      {currentBalance < totalAmount ? (
                        <span>
                          Saldo pendapatan (Rp{" "}
                          {currentBalance.toLocaleString("id-ID")}) tidak
                          mencukupi untuk total Rp{" "}
                          {totalAmount.toLocaleString("id-ID")}. Catat penjualan
                          menu terlebih dahulu.
                        </span>
                      ) : isOwner ? (
                        <span>
                          Setiap bayar oleh akun restoran langsung memotong{" "}
                          <strong>Saldo Pendapatan</strong> Anda (Rp{" "}
                          {totalAmount.toLocaleString("id-ID")}, sisa Rp{" "}
                          {(currentBalance - totalAmount).toLocaleString("id-ID")}
                          ) sebagai <strong>Konsumsi Sendiri</strong>.
                        </span>
                      ) : (
                        <span>
                          Setiap bayar oleh akun restoran langsung memotong{" "}
                          <strong>Saldo Pendapatan</strong> Anda (Rp{" "}
                          {totalAmount.toLocaleString("id-ID")}, sisa Rp{" "}
                          {(currentBalance - totalAmount).toLocaleString("id-ID")}
                          ).
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor={`${baseId}-pay-method`}
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Metode Pembayaran
                    </label>
                    <select
                      id={`${baseId}-pay-method`}
                      value={paymentMethod}
                      onChange={(e) =>
                        onPaymentMethodChange(
                          e.target.value as SandboxPaymentMethod
                        )
                      }
                      className="w-full border border-stone-300 rounded-xl p-2 text-xs bg-white text-stone-900 outline-none focus:border-[#143628]"
                    >
                      <option value="QRIS">QRIS (Sandbox Instan)</option>
                      <option value="TRANSFER_BANK">
                        Transfer Bank Virtual Account (Sandbox)
                      </option>
                      <option value="E_WALLET">
                        E-Wallet / Dompet Digital (Sandbox)
                      </option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center font-bold text-base border-t border-stone-100 pt-3">
                <span className="text-stone-900">Total Pembayaran</span>
                <span className="text-emerald-700">
                  Rp {totalAmount.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={
                    submittingOrder ||
                    (isRestaurantUser && currentBalance < totalAmount)
                  }
                  onClick={onPlaceOrder}
                  className="w-full py-2.5 px-3 bg-[#143628] hover:bg-[#0e271d] disabled:opacity-50 text-white rounded-xl font-bold text-xs sm:text-sm transition shadow-xs cursor-pointer"
                >
                  {submittingOrder
                    ? "Memproses Pesanan..."
                    : isRestaurantUser
                    ? isOwner
                      ? "Bayar Konsumsi Sendiri (Potong Saldo)"
                      : "Bayar & Potong Saldo Pendapatan"
                    : "Beli & Bayar (Sandbox)"}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onResetCart}
                    className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSlip}
                    className="flex-1 py-2 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 rounded-xl font-semibold text-xs transition cursor-pointer"
                  >
                    Lihat Slip Teks
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-4 left-3 right-19 sm:left-4 sm:right-24 z-30">
          <a
            href="#ringkasan-pesanan"
            className="flex items-center justify-between gap-2.5 bg-[#143628] hover:bg-[#0e271d] text-white px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl shadow-lg border border-[#143628]"
          >
            <div className="min-w-0">
              <span className="text-[11px] text-[#E2B563] font-medium block truncate">
                {cart.length} menu ({totalPortions} porsi)
              </span>
              <span className="text-xs sm:text-sm font-bold block truncate">
                Rp {totalAmount.toLocaleString("id-ID")}
              </span>
            </div>
            <span className="text-xs font-bold bg-white text-[#143628] px-2.5 py-1.5 sm:px-3 rounded-xl shrink-0 whitespace-nowrap">
              Pesanan →
            </span>
          </a>
        </div>
      )}
    </>
  );
}
