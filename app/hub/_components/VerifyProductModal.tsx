"use client";

import { useState } from "react";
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

interface VerifyProductModalProps {
  product: HubProduct | null;
  benchmarkPrices: BenchmarkItem[];
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

interface VerifyProductFormProps {
  product: HubProduct;
  benchmarkPrices: BenchmarkItem[];
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

function VerifyProductForm({
  product,
  benchmarkPrices,
  onClose,
  onToast,
}: VerifyProductFormProps) {
  const [verifyQty, setVerifyQty] = useState(product.stock.toString());
  const [verifyPriceHub, setVerifyPriceHub] = useState(product.priceFarmer.toString());
  const [verifyDesc, setVerifyDesc] = useState("");
  const [priceJustification, setPriceJustification] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [profitGuardAlert, setProfitGuardAlert] = useState<ProfitGuardResult | null>(null);

  const bench = findMatchingBenchmark(product.name, benchmarkPrices);
  const deviationPreview = evaluatePriceDeviation({
    price: Number(verifyPriceHub) || 0,
    benchmarkPrice: bench?.priceConsumer ?? null,
    benchmarkSource: bench?.source ?? null,
    category: bench?.category ?? null,
    isClearance: false,
    justification: priceJustification,
  });
  const hppPreview = evaluateHppMarkupGuard({
    sellingPrice: Number(verifyPriceHub) || 0,
    hppPokok: product.priceFarmer,
    isClearance: false,
    justification: priceJustification,
    proofUrl: proofFile ? "attached" : null,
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
      formData.set("priceHub", finalPriceHub);
      formData.set("description", verifyDesc);
      if (priceJustification.trim()) {
        formData.set("priceJustification", priceJustification.trim());
      }
      if (proofFile) {
        formData.set("priceProof", proofFile);
      }

      const res = await verifyProductAction(formData);

      if (res.success) {
        onToast({ type: "success", text: res.message });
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
    const evaluation = evaluateListingProfitability({
      unitCost: product.priceFarmer,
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
              Harga Jual Toko (Rp / {product.unit})
            </label>
            <input
              type="number"
              required
              min={product.priceFarmer}
              value={verifyPriceHub}
              onChange={(e) => setVerifyPriceHub(e.target.value)}
              className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm font-semibold text-stone-900 outline-none focus:border-[#143628]"
            />
          </div>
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
        {Number(verifyQty) > 0 && Number(verifyPriceHub) >= product.priceFarmer && (
          <div className="bg-[#EBF1EC] border border-[#C5D7CA] rounded-xl p-3 space-y-1">
            <div className="flex justify-between text-stone-600">
              <span>Harga Asal Petani (Akan Dikunci Read-Only):</span>
              <span className="font-semibold text-stone-900">
                Rp {product.priceFarmer.toLocaleString("id-ID")} / {product.unit}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Total Bayar ke Petani:</span>
              <span className="font-semibold text-stone-900">
                Rp {(Number(verifyQty) * product.priceFarmer).toLocaleString("id-ID")}
              </span>
            </div>
            <div className="flex justify-between text-[#143628] font-bold">
              <span>Estimasi Laba Kotor Toko:</span>
              <span>
                +Rp {(Number(verifyQty) * (Number(verifyPriceHub) - product.priceFarmer)).toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        )}

        {/* Peringatan Batas Toleransi Deviasi & HPP Pokok (>25% WAJIB Bukti Kuat + Notif Admin) */}
        {(deviationPreview.requiresJustification || hppPreview.exceeds25Pct) && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 space-y-2">
            <p className="text-[11px] font-bold text-rose-900">
              🚨{" "}
              {hppPreview.exceeds25Pct
                ? `Margin +${hppPreview.hppMarkupPct}% melebihi batas +25% dari HPP Modal Petani`
                : `Deviasi +${deviationPreview.deviationPercent}% di atas HET ${bench?.source}`}
            </p>
            <p className="text-[11px] text-rose-800">
              Harga langsung aktif secara mandiri, namun{" "}
              {hppPreview.exceeds25Pct
                ? "WAJIB mengisi justifikasi (min. 15 karakter) dan mengunggah foto/nota bukti kuat."
                : "wajib mengisi justifikasi (min. 10 karakter)."}{" "}
              Notifikasi pengawasan otomatis dikirim ke Dashboard Admin; manipulasi harga dapat dikenakan pemblokiran akun &amp; toko.
            </p>
            <input
              type="text"
              required
              minLength={hppPreview.exceeds25Pct ? 15 : 10}
              value={priceJustification}
              onChange={(e) => setPriceJustification(e.target.value)}
              placeholder="cth: Biaya sortir, pengemasan dingin, dan ongkir antar daerah naik"
              className="w-full border border-rose-300 bg-white rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-rose-600"
            />
            <div>
              <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                Unggah Bukti Nota / Ongkir ({hppPreview.exceeds25Pct ? "Wajib" : "Opsional"})
              </label>
              <input
                type="file"
                required={hppPreview.exceeds25Pct}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-[11px] text-stone-600 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-rose-200/80 file:text-rose-900 cursor-pointer"
              />
            </div>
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
            disabled={loading}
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
          onClose={onClose}
          onToast={onToast}
        />
      )}
    </ModalDialog>
  );
}
