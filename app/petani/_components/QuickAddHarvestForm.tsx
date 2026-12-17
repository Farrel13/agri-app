"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { addProductAction } from "../actions";
import { compressImage } from "@/lib/compressImage";
import {
  evaluateListingProfitability,
  type ProfitGuardResult,
} from "@/lib/profit-guard";
import ProfitGuardAlert from "@/components/ProfitGuardAlert";
import type { BenchmarkItem, CropCostDetails, ToastMessage } from "../_types";
import {
  findMatchingBenchmark,
  calculateCropCosts,
  evaluateFarmerPrice,
} from "../_utils";

interface QuickAddHarvestFormProps {
  benchmarkPrices: BenchmarkItem[];
  onMessage: (msg: ToastMessage | null) => void;
  onClose: () => void;
}

export default function QuickAddHarvestForm({
  benchmarkPrices,
  onMessage,
  onClose,
}: QuickAddHarvestFormProps) {
  const [name, setName] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("kg");
  const [priceFarmer, setPriceFarmer] = useState("");
  const [costFarmer, setCostFarmer] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profitGuardAlert, setProfitGuardAlert] = useState<ProfitGuardResult | null>(null);

  // State Kalkulator Kebutuhan Tanaman
  const [showCalculator, setShowCalculator] = useState(false);
  const [seedCost, setSeedCost] = useState("");
  const [fertilizerCost, setFertilizerCost] = useState("");
  const [pesticideCost, setPesticideCost] = useState("");
  const [laborCost, setLaborCost] = useState("");
  const [otherCost, setOtherCost] = useState("");
  const [calculatedDetails, setCalculatedDetails] = useState<CropCostDetails | null>(null);

  const matchedBenchmark = useMemo(
    () => findMatchingBenchmark(name, benchmarkPrices),
    [name, benchmarkPrices]
  );

  const cropCostCalc = useMemo(
    () =>
      calculateCropCosts({
        seedCost,
        fertilizerCost,
        pesticideCost,
        laborCost,
        otherCost,
        stock,
        priceFarmer,
      }),
    [seedCost, fertilizerCost, pesticideCost, laborCost, otherCost, stock, priceFarmer]
  );

  const priceEvaluation = useMemo(
    () => evaluateFarmerPrice(matchedBenchmark, priceFarmer),
    [matchedBenchmark, priceFarmer]
  );

  const handleApplyCropCalculation = () => {
    if (cropCostCalc.totalCropCost <= 0) {
      onMessage({
        type: "error",
        text: "Masukkan rincian biaya kebutuhan tanaman terlebih dahulu.",
      });
      return;
    }
    if (!stock || Number(stock) <= 0) {
      onMessage({
        type: "error",
        text: "Masukkan jumlah stok panen terlebih dahulu agar modal per satuan dapat dihitung.",
      });
      return;
    }

    setCostFarmer(cropCostCalc.costPerUnit.toString());
    setCalculatedDetails({
      seedCost: cropCostCalc.sCost,
      fertilizerCost: cropCostCalc.fCost,
      pesticideCost: cropCostCalc.pCost,
      laborCost: cropCostCalc.lCost,
      otherCost: cropCostCalc.oCost,
      totalCropCost: cropCostCalc.totalCropCost,
      costPerUnit: cropCostCalc.costPerUnit,
    });
    setShowCalculator(false);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setCompressing(true);
        const compressed = await compressImage(file, 800, 800, 0.7);
        setSelectedImage(compressed);
        setPreviewUrl(URL.createObjectURL(compressed));
      } catch (err) {
        console.error("Gagal kompres gambar:", err);
        setSelectedImage(file);
        setPreviewUrl(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  const executeSubmit = async (overridePriceFarmer?: number) => {
    const finalPrice = overridePriceFarmer !== undefined ? String(overridePriceFarmer) : priceFarmer;
    try {
      setLoading(true);
      setProfitGuardAlert(null);
      onMessage(null);

      const formData = new FormData();
      formData.append("name", name);
      formData.append("stock", stock);
      formData.append("unit", unit);
      formData.append("priceFarmer", finalPrice);
      if (costFarmer) {
        formData.append("costFarmer", costFarmer);
      }
      if (calculatedDetails) {
        formData.append("costDetails", JSON.stringify(calculatedDetails));
      }
      if (selectedImage) {
        formData.append("image", selectedImage);
      }

      const res = await addProductAction(formData);

      if (res.success) {
        onMessage({ type: "success", text: res.message });
        setName("");
        setStock("");
        setPriceFarmer("");
        setCostFarmer("");
        setSelectedImage(null);
        setPreviewUrl(null);
        setCalculatedDetails(null);
        setSeedCost("");
        setFertilizerCost("");
        setPesticideCost("");
        setLaborCost("");
        setOtherCost("");
      } else {
        onMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mendaftarkan panen:", err);
      onMessage({
        type: "error",
        text: "Terjadi kesalahan saat mendaftarkan panen. Silakan coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const evaluation = evaluateListingProfitability({
      unitCost: Number(costFarmer) || 0,
      sellingPrice: Number(priceFarmer) || 0,
      estimatedOpsPct: 10,
      targetNetMarginPct: 25,
      unitLabel: unit,
    });
    if (evaluation.needsAdjustment) {
      setProfitGuardAlert(evaluation);
      return;
    }
    await executeSubmit();
  };

  return (
    <div className="w-full lg:w-[38%] bg-white p-5 rounded-2xl border border-gray-200 shadow-xs h-fit space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-gray-900">Tambah Panen Cepat</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Daftarkan hasil panen kebun untuk diverifikasi dan dibeli oleh Toko Hub.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-gray-400 hover:text-gray-700 px-2 py-1 rounded-lg hover:bg-gray-100 cursor-pointer"
          title="Tutup form"
        >
          ✕
        </button>
      </div>

      {/* Quick Chips Acuan Pemerintah */}
      {benchmarkPrices.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Pilih Komoditas Standar Pemerintah:
          </span>
          <div className="flex flex-wrap gap-1">
            {benchmarkPrices.slice(0, 6).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setName(b.commodityName);
                  setUnit(b.unit);
                  setPriceFarmer(b.priceFarmer.toString());
                }}
                className={`text-[11px] px-2 py-0.5 rounded-full border transition cursor-pointer ${
                  name.toLowerCase() === b.commodityName.toLowerCase()
                    ? "bg-[#143628] text-white border-[#143628] font-bold"
                    : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200 font-medium"
                }`}
              >
                {b.commodityName}
              </button>
            ))}
          </div>
        </div>
      )}

      <form method="POST" onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Nama Komoditas
          </label>
          <input
            type="text"
            required
            placeholder="cth: Cabai Rawit Merah"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-[#143628] focus:ring-1 focus:ring-[#143628] text-sm transition"
          />
        </div>

        {/* Kartu Acuan Resmi Pemerintah Jika Ada Kecocokan */}
        {matchedBenchmark && (
          <div className="bg-linear-to-r from-lime-50/70 to-emerald-50/50 border border-lime-300 p-2.5 rounded-xl space-y-1.5 animate-in fade-in duration-150">
            <div className="flex justify-between items-start gap-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm">🏛️</span>
                <div>
                  <span className="text-xs font-bold text-[#143628] block">
                    Acuan Resmi {matchedBenchmark.source} ({matchedBenchmark.commodityName})
                  </span>
                  <span className="text-[10px] text-gray-500">
                    {matchedBenchmark.region || "Nasional"} • {matchedBenchmark.notes || "Panel Harga"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPriceFarmer(matchedBenchmark.priceFarmer.toString())}
                className="px-2 py-0.5 text-[11px] font-bold bg-[#143628] text-white hover:bg-[#0e271d] rounded transition cursor-pointer shrink-0"
              >
                Pakai Acuan
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-lime-200/60 text-[11px]">
              <div>
                <span className="text-gray-500 block text-[10px]">Acuan Beli di Petani:</span>
                <span className="font-bold text-[#143628]">
                  Rp {matchedBenchmark.priceFarmer.toLocaleString("id-ID")} / {matchedBenchmark.unit}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block text-[10px]">Acuan Restoran (HET):</span>
                <span className="font-bold text-blue-900">
                  Rp {matchedBenchmark.priceConsumer.toLocaleString("id-ID")} / {matchedBenchmark.unit}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Stok Panen
            </label>
            <input
              type="number"
              required
              min="1"
              placeholder="100"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-[#143628] focus:ring-1 focus:ring-[#143628] text-sm transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Satuan
            </label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-[#143628] bg-white text-sm transition cursor-pointer"
            >
              <option value="kg">kg (Kilogram)</option>
              <option value="ton">ton</option>
              <option value="ikat">ikat</option>
              <option value="karung">karung</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Harga Jual (Rp / {unit})
            </label>
            <input
              type="number"
              required
              min="100"
              placeholder="25000"
              value={priceFarmer}
              onChange={(e) => setPriceFarmer(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-[#143628] focus:ring-1 focus:ring-[#143628] text-sm transition"
            />
            {priceEvaluation && (
              <div className={`mt-1 p-1.5 rounded border text-[10px] ${priceEvaluation.color}`}>
                <span className="font-bold block">{priceEvaluation.badge}</span>
              </div>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-gray-700">
                Modal per {unit}
              </label>
              <button
                type="button"
                onClick={() => setShowCalculator(!showCalculator)}
                className="text-[10px] font-bold text-[#143628] hover:underline cursor-pointer"
              >
                {showCalculator ? "✕ Tutup" : " Hitung"}
              </button>
            </div>
            <input
              type="number"
              required
              min="0"
              placeholder="cth: 15000"
              value={costFarmer}
              onChange={(e) => setCostFarmer(e.target.value)}
              title="Estimasi modal bibit & pupuk per satuan"
              className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-[#143628] focus:ring-1 focus:ring-[#143628] text-sm transition"
            />
          </div>
        </div>

        {/* Panel Kalkulator Kebutuhan Tanaman */}
        {showCalculator && (
          <div className="bg-lime-50/60 rounded-xl border border-lime-300 p-3 space-y-2 text-xs animate-in fade-in duration-150">
            <div className="flex justify-between items-center border-b border-lime-200 pb-1">
              <span className="font-bold text-[#143628] text-[11px] flex items-center gap-1">
                <span>🌱</span> Kalkulator Biaya Tanaman & Laba
              </span>
              <button
                type="button"
                onClick={() => setShowCalculator(false)}
                className="text-gray-400 hover:text-gray-600 text-xs"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <label className="block text-gray-600 mb-0.5">Bibit/Benih (Rp)</label>
                <input
                  type="number"
                  placeholder="200000"
                  value={seedCost}
                  onChange={(e) => setSeedCost(e.target.value)}
                  className="w-full border border-gray-300 rounded p-1.5 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-gray-600 mb-0.5">Pupuk & Kompos (Rp)</label>
                <input
                  type="number"
                  placeholder="450000"
                  value={fertilizerCost}
                  onChange={(e) => setFertilizerCost(e.target.value)}
                  className="w-full border border-gray-300 rounded p-1.5 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-gray-600 mb-0.5">Obat/Pestisida (Rp)</label>
                <input
                  type="number"
                  placeholder="150000"
                  value={pesticideCost}
                  onChange={(e) => setPesticideCost(e.target.value)}
                  className="w-full border border-gray-300 rounded p-1.5 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-gray-600 mb-0.5">Upah Buruh/Lahan (Rp)</label>
                <input
                  type="number"
                  placeholder="500000"
                  value={laborCost}
                  onChange={(e) => setLaborCost(e.target.value)}
                  className="w-full border border-gray-300 rounded p-1.5 bg-white text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-gray-600 mb-0.5">BBM Pompa / Lainnya (Rp)</label>
                <input
                  type="number"
                  placeholder="100000"
                  value={otherCost}
                  onChange={(e) => setOtherCost(e.target.value)}
                  className="w-full border border-gray-300 rounded p-1.5 bg-white text-xs"
                />
              </div>
            </div>

            <div className="bg-white p-2 rounded-lg border border-lime-200 text-[11px] space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-500">Total Biaya Tanaman:</span>
                <strong className="text-gray-900">
                  Rp {cropCostCalc.totalCropCost.toLocaleString("id-ID")}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Modal HPP per {unit}:</span>
                <strong className="text-[#143628]">
                  Rp {cropCostCalc.costPerUnit.toLocaleString("id-ID")}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Simulasi Laba Bersih:</span>
                <strong
                  className={cropCostCalc.netProfit >= 0 ? "text-[#143628]" : "text-rose-600"}
                >
                  Rp {cropCostCalc.netProfit.toLocaleString("id-ID")} ({cropCostCalc.profitMargin}%)
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={handleApplyCropCalculation}
              className="w-full py-1.5 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              ✓ Pasang Modal (Rp {cropCostCalc.costPerUnit.toLocaleString("id-ID")}/{unit})
            </button>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Foto Hasil Panen
          </label>
          <input
            type="file"
            required
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 cursor-pointer"
          />
          {selectedImage && (
            <p className="text-[11px] text-[#143628] font-semibold mt-1 truncate">
              File terpilih: {selectedImage.name}
            </p>
          )}
          {compressing && <p className="text-xs text-gray-500 mt-1">Mengompresi foto...</p>}
          {previewUrl && (
            <div className="mt-3 relative w-full h-32 rounded-lg overflow-hidden border border-gray-200">
              <Image
                src={previewUrl}
                alt="Preview"
                fill
                className="object-cover"
                unoptimized
              />
            </div>
          )}
        </div>

        {profitGuardAlert && (
          <ProfitGuardAlert
            evaluation={profitGuardAlert}
            loading={loading}
            onUseRecommendedAndSubmit={() => {
              const rec = profitGuardAlert.recommendedPrice;
              setPriceFarmer(rec.toString());
              executeSubmit(rec);
            }}
            onApplyRecommendedOnly={() => {
              setPriceFarmer(profitGuardAlert.recommendedPrice.toString());
              setProfitGuardAlert(null);
            }}
            onKeepCurrentAndSubmit={() => executeSubmit()}
            onDismiss={() => setProfitGuardAlert(null)}
          />
        )}

        <button
          type="submit"
          disabled={loading || compressing}
          className="w-full bg-[#143628] hover:bg-[#0e271d] text-white font-bold py-2.5 rounded-xl transition-colors shadow-xs disabled:opacity-50 text-sm cursor-pointer mt-2"
        >
          {loading ? "Menyimpan Panen..." : "Daftarkan Panen"}
        </button>
      </form>
    </div>
  );
}
