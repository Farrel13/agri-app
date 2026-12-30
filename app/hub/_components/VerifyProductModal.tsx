"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import ModalDialog from "@/components/ModalDialog";
import ProfitGuardAlert from "@/components/ProfitGuardAlert";
import {
  evaluateListingProfitability,
  type ProfitGuardResult,
} from "@/lib/profit-guard";
import { evaluateHppMarkupGuard, evaluatePriceDeviation } from "@/lib/price-mitigation";
import { verifyProductAction } from "../actions";
import type { BenchmarkItem, HubProduct, ToastMessage } from "../_types";
import { findMatchingBenchmark } from "../_utils";

type HubPaymentMethod = "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "SALDO_PENDAPATAN";

const PAYMENT_METHODS: HubPaymentMethod[] = [
  "QRIS",
  "TRANSFER_BANK",
  "E_WALLET",
  "SALDO_PENDAPATAN",
];

interface VerifyProductModalProps {
  product: HubProduct | null;
  benchmarkPrices: BenchmarkItem[];
  availableBalance?: number;
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

interface VerifyProductFormProps {
  product: HubProduct;
  benchmarkPrices: BenchmarkItem[];
  availableBalance: number;
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

function VerifyProductForm({
  product,
  benchmarkPrices,
  availableBalance,
  onClose,
  onToast,
}: VerifyProductFormProps) {
  const router = useRouter();
  const [verifyQty, setVerifyQty] = useState(product.stock.toString());
  const [offerPriceFarmer, setOfferPriceFarmer] = useState(product.priceFarmer.toString());
  const [verifyPriceHub, setVerifyPriceHub] = useState(product.priceFarmer.toString());
  const [paymentMethod, setPaymentMethod] = useState<HubPaymentMethod>("QRIS");
  const [verifyDesc, setVerifyDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [profitGuardAlert, setProfitGuardAlert] = useState<ProfitGuardResult | null>(null);

  const effectiveOfferPrice = Math.max(1, Number(offerPriceFarmer) || 0);
  const totalPayToFarmer = Math.max(0, Number(verifyQty) || 0) * effectiveOfferPrice;
  const isInsufficientBalance =
    paymentMethod === "SALDO_PENDAPATAN" && availableBalance < totalPayToFarmer;

  const bench = findMatchingBenchmark(product.name, benchmarkPrices);
  const deviationPreview = evaluatePriceDeviation({
    price: Number(verifyPriceHub) || 0,
    benchmarkPrice: bench?.priceConsumer ?? null,
    benchmarkSource: bench?.source ?? null,
    category: bench?.category ?? null,
    isClearance: false,
  });
  const hppPreview = evaluateHppMarkupGuard({
    sellingPrice: Number(verifyPriceHub) || 0,
    hppPokok: effectiveOfferPrice,
    isClearance: false,
    roleLabel: "Toko Hub",
  });

  const executeVerify = async (overridePriceHub?: number) => {
    const finalPriceHub =
      overridePriceHub !== undefined ? String(overridePriceHub) : verifyPriceHub;
    try {
      setLoading(true);
      setProfitGuardAlert(null);
      onToast(null);

      const formData = new FormData();
      formData.set("productId", product.id);
      formData.set("quantity", verifyQty);
      formData.set("offerPriceFarmer", offerPriceFarmer);
      formData.set("priceHub", finalPriceHub);
      formData.set("paymentMethod", paymentMethod);
      formData.set("description", verifyDesc);

      const res = await verifyProductAction(formData);

      if (res.success) {
        onToast({ type: "success", text: res.message });
        router.refresh();
        onClose();
      } else {
        onToast({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memproses pembelian panen:", err);
      onToast({
        type: "error",
        text: "Terjadi kesalahan saat memproses pembelian panen. Silakan coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isInsufficientBalance) return;
    const evaluation = evaluateListingProfitability({
      unitCost: effectiveOfferPrice,
      sellingPrice: Number(verifyPriceHub) || 0,
      estimatedOpsPct: 10,
      targetNetMarginPct: 25,
      unitLabel: product.unit,
    });
    if (evaluation.needsAdjustment) {
      setProfitGuardAlert(evaluation);
      return;
    }
    await executeVerify();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center border-b border-stone-200 pb-3">
        <div>
          <h1 className="font-bold text-stone-900 text-base">Verifikasi &amp; Beli Panen</h1>
          <p className="text-xs text-stone-500">
            Petani: {product.user?.name || "Mitra Tani"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup modal verifikasi panen"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-600 text-sm p-1 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <div className="flex items-center gap-3.5 bg-stone-50 border border-stone-200 rounded-xl p-3">
        {Boolean(product.imageUrl) ? (
          <Image
            src={product.imageUrl!}
            alt={product.name}
            width={64}
            height={64}
            className="w-16 h-16 rounded-xl object-cover border border-stone-200 shrink-0"
            unoptimized
          />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 text-[11px] shrink-0">
            Tanpa Foto
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold text-stone-900 text-sm truncate">{product.name}</p>
          <p className="text-xs text-stone-600 mt-0.5">
            Stok tersedia:{" "}
            <strong className="text-[#143628]">
              {product.stock} {product.unit}
            </strong>
          </p>
          <p className="text-xs text-stone-600">
            Harga petani:{" "}
            <strong className="text-stone-900">
              Rp {product.priceFarmer.toLocaleString("id-ID")} / {product.unit}
            </strong>
          </p>
        </div>
      </div>

      {bench && (
        <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-wrap justify-between gap-2">
          <span className="font-semibold">Acuan {bench.source} ({bench.commodityName})</span>
          <span>
            Beli: Rp {bench.priceFarmer.toLocaleString("id-ID")} · HET Resto: Rp {bench.priceConsumer.toLocaleString("id-ID")}
          </span>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-3.5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Jumlah Beli ({product.unit})
            </label>
            <input
              type="number"
              required
              min="1"
              max={product.stock}
              value={verifyQty}
              onChange={(e) => setVerifyQty(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
            />
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Penawaran Harga ke Petani (Rp / {product.unit})
            </label>
            <input
              type="number"
              required
              min="1"
              value={offerPriceFarmer}
              onChange={(e) => setOfferPriceFarmer(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
            />
            {Number(offerPriceFarmer) > 0 && Number(offerPriceFarmer) !== product.priceFarmer && (
              <p className="text-[10px] text-amber-800 mt-0.5 font-medium">
                {Number(offerPriceFarmer) < product.priceFarmer
                  ? `Lebih rendah Rp ${(product.priceFarmer - Number(offerPriceFarmer)).toLocaleString("id-ID")} dari harga petani`
                  : `Lebih tinggi Rp ${(Number(offerPriceFarmer) - product.priceFarmer).toLocaleString("id-ID")} dari harga petani`}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Harga Jual Toko (Rp / {product.unit})
          </label>
          <input
            type="number"
            required
            min={effectiveOfferPrice}
            value={verifyPriceHub}
            onChange={(e) => setVerifyPriceHub(e.target.value)}
            className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
          />
        </div>

        {/* Metode Pembayaran (sama dengan Dashboard Restoran) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block font-semibold text-stone-700">
              Metode Pembayaran
            </label>
            <span className="text-[11px] font-semibold text-[#143628]">
              Saldo Pendapatan: Rp {availableBalance.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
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
            <p
              className={`mt-1.5 text-[11px] rounded-xl px-2.5 py-1.5 border ${
                isInsufficientBalance
                  ? "bg-rose-50 text-rose-700 border-rose-200 font-semibold"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              {isInsufficientBalance
                ? `Saldo pendapatan tidak cukup (kurang Rp ${(totalPayToFarmer - availableBalance).toLocaleString("id-ID")}).`
                : `Saldo pendapatan cukup. Sisa estimasi setelah beli: Rp ${(availableBalance - totalPayToFarmer).toLocaleString("id-ID")}.`}
            </p>
          )}
        </div>

        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Deskripsi Mutu Toko <span className="text-stone-400 font-normal">(Opsional)</span>
          </label>
          <input
            type="text"
            placeholder="cth: Kualitas Super, sudah disortir dan dikemas bersih"
            value={verifyDesc}
            onChange={(e) => setVerifyDesc(e.target.value)}
            className="w-full border border-stone-300 rounded-xl px-3 py-2 text-xs text-stone-900 outline-none focus:border-[#143628]"
          />
        </div>

        {/* Simulasi Margin & Status Toleransi */}
        {Number(verifyQty) > 0 && Number(verifyPriceHub) >= effectiveOfferPrice && (
          <div className="bg-[#EBF1EC] border border-[#C5D7CA] rounded-xl p-3 space-y-1">
            <div className="flex justify-between text-stone-600">
              <span>Harga Beli / Penawaran ke Petani:</span>
              <span className="font-semibold text-stone-900">
                Rp {effectiveOfferPrice.toLocaleString("id-ID")} / {product.unit}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Total Bayar ke Petani:</span>
              <span className="font-semibold text-stone-900">
                Rp {(Number(verifyQty) * effectiveOfferPrice).toLocaleString("id-ID")}
              </span>
            </div>
            <div className="flex justify-between text-[#143628] font-bold">
              <span>Estimasi Laba Kotor Toko:</span>
              <span>
                +Rp {(Number(verifyQty) * (Number(verifyPriceHub) - effectiveOfferPrice)).toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        )}

        {/* Alert singkat peringatan margin tinggi / deviasi harga (non-blocking) */}
        {(hppPreview.exceeds25Pct ||
          (deviationPreview.deviationPercent !== null &&
            deviationPreview.deviationPercent > deviationPreview.band.upperPct)) && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2"
          >
            <span aria-hidden="true">⚠️</span>
            <span>
              {hppPreview.exceeds25Pct
                ? `Perhatian: Margin +${hppPreview.hppMarkupPct}% di atas batas wajar (+${hppPreview.effectiveThresholdPct}%). Anda tetap dapat melanjutkan pembelian.`
                : `Perhatian: Harga +${deviationPreview.deviationPercent}% di atas acuan ${bench?.source}. Anda tetap dapat melanjutkan pembelian.`}
            </span>
          </div>
        )}

        {profitGuardAlert && (
          <ProfitGuardAlert
            evaluation={profitGuardAlert}
            loading={loading}
            onUseRecommendedAndSubmit={() => {
              const rec = profitGuardAlert.recommendedPrice;
              setVerifyPriceHub(rec.toString());
              executeVerify(rec);
            }}
            onApplyRecommendedOnly={() => {
              setVerifyPriceHub(profitGuardAlert.recommendedPrice.toString());
              setProfitGuardAlert(null);
            }}
            onKeepCurrentAndSubmit={() => executeVerify()}
            onDismiss={() => setProfitGuardAlert(null)}
          />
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
            disabled={loading || isInsufficientBalance}
            className="flex-1 py-2.5 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {loading ? "Memproses..." : "Beli & Pasang di Etalase"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function VerifyProductModal({
  product,
  benchmarkPrices,
  availableBalance = 0,
  onClose,
  onToast,
}: VerifyProductModalProps) {
  return (
    <ModalDialog
      isOpen={!!product}
      onClose={onClose}
      ariaLabel="Verifikasi dan Beli Panen"
      maxWidthClass="max-w-lg"
    >
      {product && (
        <VerifyProductForm
          key={product.id}
          product={product}
          benchmarkPrices={benchmarkPrices}
          availableBalance={availableBalance}
          onClose={onClose}
          onToast={onToast}
        />
      )}
    </ModalDialog>
  );
}
