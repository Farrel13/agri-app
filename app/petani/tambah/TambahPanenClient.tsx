"use client";

import Link from "next/link";
import Image from "next/image";
import { addProductAction } from "../actions";
import { useRouter } from "next/navigation";
import { useState, useMemo } from "react";
import { compressImage } from "@/lib/compressImage";
import {
  evaluateListingProfitability,
  type ProfitGuardResult,
} from "@/lib/profit-guard";
import ProfitGuardAlert from "@/components/ProfitGuardAlert";

export interface BenchmarkItem {
  id: string;
  commodityName: string;
  category: string;
  unit: string;
  priceFarmer: number;
  priceConsumer: number;
  source: string;
  region?: string | null;
  notes?: string | null;
}

interface TambahPanenClientProps {
  benchmarkPrices?: BenchmarkItem[];
}

export default function TambahPanenClient({ benchmarkPrices = [] }: TambahPanenClientProps) {
  const router = useRouter();

  // Field Panen
  const [name, setName] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("kg");
  const [priceFarmer, setPriceFarmer] = useState("");
  const [costFarmer, setCostFarmer] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [profitGuardAlert, setProfitGuardAlert] = useState<ProfitGuardResult | null>(null);

  // State Kalkulator Kebutuhan Tanaman
  const [showCalculator, setShowCalculator] = useState(false);
  const [seedCost, setSeedCost] = useState("");
  const [fertilizerCost, setFertilizerCost] = useState("");
  const [pesticideCost, setPesticideCost] = useState("");
  const [laborCost, setLaborCost] = useState("");
  const [otherCost, setOtherCost] = useState("");
  const [calculatedDetails, setCalculatedDetails] = useState<{
    seedCost: number;
    fertilizerCost: number;
    pesticideCost: number;
    laborCost: number;
    otherCost: number;
    totalCropCost: number;
    costPerUnit: number;
  } | null>(null);

  // Temukan acuan harga pemerintah yang cocok
  const matchedBenchmark = useMemo(() => {
    if (!name.trim()) return null;
    const q = name.toLowerCase().trim();
    // Cari yang paling cocok
    return (
      benchmarkPrices.find((b) => b.commodityName.toLowerCase() === q) ||
      benchmarkPrices.find((b) => q.includes(b.commodityName.toLowerCase())) ||
      benchmarkPrices.find((b) => b.commodityName.toLowerCase().includes(q)) ||
      null
    );
  }, [name, benchmarkPrices]);

  // Kalkulasi total pengeluaran kebutuhan tanaman secara reaktif
  const cropCostCalc = useMemo(() => {
    const sCost = Math.max(0, Number(seedCost) || 0);
    const fCost = Math.max(0, Number(fertilizerCost) || 0);
    const pCost = Math.max(0, Number(pesticideCost) || 0);
    const lCost = Math.max(0, Number(laborCost) || 0);
    const oCost = Math.max(0, Number(otherCost) || 0);

    const totalCropCost = sCost + fCost + pCost + lCost + oCost;
    const stockQty = Math.max(0, Number(stock) || 0);
    const costPerUnit = stockQty > 0 ? Math.round(totalCropCost / stockQty) : 0;

    const sellPrice = Math.max(0, Number(priceFarmer) || 0);
    const totalOmzet = stockQty * sellPrice;
    const netProfit = totalOmzet - totalCropCost;
    const profitMargin = totalOmzet > 0 ? Math.round((netProfit / totalOmzet) * 100) : 0;

    return {
      sCost,
      fCost,
      pCost,
      lCost,
      oCost,
      totalCropCost,
      costPerUnit,
      totalOmzet,
      netProfit,
      profitMargin,
    };
  }, [seedCost, fertilizerCost, pesticideCost, laborCost, otherCost, stock, priceFarmer]);

  // Evaluasi harga jual vs acuan BPS/Pemerintah
  const priceEvaluation = useMemo(() => {
    if (!matchedBenchmark || !priceFarmer) return null;
    const userPrice = Number(priceFarmer);
    const refPrice = matchedBenchmark.priceFarmer;
    const consumerRef = matchedBenchmark.priceConsumer;

    if (userPrice < refPrice * 0.85) {
      return {
        status: "LOW",
        badge: "Di Bawah Acuan Pemerintah",
        color: "bg-amber-50 text-amber-800 border-amber-300",
        message: `Harga jual Anda (Rp ${userPrice.toLocaleString("id-ID")}) jauh di bawah acuan petani ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")}). Hati-hati jangan sampai rugi!`,
      };
    }
    if (userPrice > consumerRef) {
      return {
        status: "HIGH",
        badge: "Melebihi Batas Restoran/Konsumen",
        color: "bg-rose-50 text-rose-800 border-rose-300",
        message: `Harga Anda (Rp ${userPrice.toLocaleString("id-ID")}) melebihi acuan konsumen/HET (Rp ${consumerRef.toLocaleString("id-ID")}). Toko Hub atau restoran mungkin akan menolak.`,
      };
    }
    return {
      status: "FAIR",
      badge: "Harga Wajar & Sesuai Acuan",
      color: "bg-[#EBF1EC] text-[#143628] border-[#C5D7CA]",
      message: `Harga Anda kompetitif dan sesuai rentang acuan resmi ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")} - Rp ${consumerRef.toLocaleString("id-ID")}).`,
    };
  }, [matchedBenchmark, priceFarmer]);

  const handleApplyCropCalculation = () => {
    if (cropCostCalc.totalCropCost <= 0) {
      setErrorMessage("Masukkan rincian biaya kebutuhan tanaman terlebih dahulu.");
      return;
    }
    if (!stock || Number(stock) <= 0) {
      setErrorMessage("Masukkan jumlah stok panen terlebih dahulu agar modal per satuan dapat dihitung.");
      return;
    }
    setErrorMessage(null);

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
    setLoading(true);
    setProfitGuardAlert(null);
    setErrorMessage(null);

    const formData = new FormData();
    formData.set("name", name);
    formData.set("stock", stock);
    formData.set("unit", unit);
    formData.set("priceFarmer", finalPrice);
    formData.set("costFarmer", costFarmer);

    if (calculatedDetails) {
      formData.set("costDetails", JSON.stringify(calculatedDetails));
    }

    if (selectedImage) {
      formData.set("image", selectedImage);
    }

    const res = await addProductAction(formData);
    setLoading(false);

    if (res.success) {
      router.push("/petani");
    } else {
      setErrorMessage(res.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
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
    <div className="p-4 max-w-3xl mx-auto space-y-4 font-sans">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Tambah Hasil Panen Baru</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Daftarkan komoditas dengan acuan harga resmi pemerintah dan kalkulator biaya tanaman.
          </p>
        </div>
        <Link
          href="/petani"
          className="text-xs text-stone-600 hover:text-stone-900 font-medium px-3 py-1.5 border border-stone-200 rounded-lg bg-white"
        >
          Kembali ke Dashboard
        </Link>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-lg text-xs font-medium border bg-rose-50/70 text-rose-800 border-rose-200 flex items-center justify-between">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-stone-400 hover:text-stone-600 p-1 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Quick Chips Acuan Pemerintah */}
      {benchmarkPrices.length > 0 && (
        <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-1.5">
          <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">
            Pilih Cepat Komoditas Standar Pemerintah:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {benchmarkPrices.slice(0, 8).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setName(b.commodityName);
                  setUnit(b.unit);
                  setPriceFarmer(b.priceFarmer.toString());
                }}
                className={`text-xs px-2.5 py-1 rounded-full border transition cursor-pointer ${
                  name.toLowerCase() === b.commodityName.toLowerCase()
                    ? "bg-[#143628] text-white border-[#143628] font-bold"
                    : "bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200 font-medium"
                }`}
              >
                {b.commodityName} (Rp {b.priceFarmer.toLocaleString("id-ID")})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Form Utama */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Nama Komoditas */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Nama Komoditas Hasil Panen
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Cabai Rawit Merah, Bawang Merah, Wortel Organik"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] text-stone-900 bg-white"
            />
          </div>

          {/* Kartu Acuan Resmi Pemerintah Jika Ada Kecocokan */}
          {matchedBenchmark && (
            <div className="bg-linear-to-r from-[#EBF1EC] to-[#F7F6F2] border border-[#C5D7CA] p-3.5 rounded-xl space-y-2 animate-in fade-in duration-150">
              <div className="flex justify-between items-start gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-base"> </span>
                  <div>
                    <span className="text-xs font-bold text-[#143628] block">
                      Harga Acuan Resmi {matchedBenchmark.source} ({matchedBenchmark.commodityName})
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Wilayah: {matchedBenchmark.region || "Nasional"} • {matchedBenchmark.notes || "Panel Harga Pangan"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPriceFarmer(matchedBenchmark.priceFarmer.toString())}
                  className="px-2.5 py-1 text-xs font-bold bg-[#143628] text-white hover:bg-[#0e271d] rounded-md transition shadow-2xs cursor-pointer shrink-0"
                >
                  Gunakan Acuan Petani
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#C5D7CA] text-xs">
                <div>
                  <span className="text-stone-500 block text-[11px]">Batas Beli Wajar di Petani:</span>
                  <span className="font-extrabold text-[#143628] text-sm">
                    Rp {matchedBenchmark.priceFarmer.toLocaleString("id-ID")} / {matchedBenchmark.unit}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 block text-[11px]">Batas Wajar Restoran (HET):</span>
                  <span className="font-extrabold text-blue-900 text-sm">
                    Rp {matchedBenchmark.priceConsumer.toLocaleString("id-ID")} / {matchedBenchmark.unit}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 2. Jumlah Stok & Satuan */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Jumlah Stok Panen
              </label>
              <input
                type="number"
                required
                min="1"
                placeholder="Contoh: 100"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] text-stone-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Satuan</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] text-stone-900 bg-white cursor-pointer"
              >
                <option value="kg">Kilogram (kg)</option>
                <option value="ikat">Ikat</option>
                <option value="karung">Karung</option>
                <option value="ton">Ton</option>
              </select>
            </div>
          </div>

          {/* 3. Harga Jual Petani & Modal Pokok Tani */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Harga Jual ke Hub (Rp / {unit})
              </label>
              <input
                type="number"
                required
                min="100"
                placeholder="Contoh: 28000"
                value={priceFarmer}
                onChange={(e) => setPriceFarmer(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] text-stone-900 bg-white font-bold"
              />
              {priceEvaluation && (
                <div className={`mt-1.5 p-2 rounded-lg border text-[11px] ${priceEvaluation.color}`}>
                  <span className="font-bold block">{priceEvaluation.badge}</span>
                  <p className="mt-0.5 leading-snug">{priceEvaluation.message}</p>
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-stone-700">
                  Modal per {unit} (HPP Pokok)
                </label>
                <button
                  type="button"
                  onClick={() => setShowCalculator(!showCalculator)}
                  className="text-[11px] font-bold text-[#143628] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {showCalculator ? "Tutup Kalkulator" : "Bantu Hitung Modal"}
                </button>
              </div>

              <input
                type="number"
                required
                min="0"
                placeholder="cth: 14000 (bibit/pupuk/upah)"
                value={costFarmer}
                onChange={(e) => setCostFarmer(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2.5 text-xs outline-none focus:border-[#143628] text-stone-900 bg-white"
              />
              <span className="text-[11px] text-stone-400 mt-1 block">
                {calculatedDetails
                  ? `✓ Dihitung dari rincian kebutuhan tanaman (Total Biaya Rp ${calculatedDetails.totalCropCost.toLocaleString("id-ID")})`
                  : "Estimasi total pengeluaran per satuan panen untuk menghitung untung bersih"}
              </span>
            </div>
          </div>

          {/* ========================================================
              PANEL KALKULATOR KEBUTUHAN TANAMAN
             ======================================================== */}
          {showCalculator && (
            <div className="bg-[#EBF1EC] rounded-2xl border-2 border-[#C5D7CA] p-4 space-y-3 animate-in fade-in duration-150">
              <div className="flex justify-between items-center border-b border-[#C5D7CA] pb-2">
                <div>
                  <h3 className="text-xs font-bold text-[#143628] flex items-center gap-1.5">
                    <span> Kalkulator Kebutuhan Tanaman & Laba Bersih</span>
                  </h3>
                  <p className="text-[11px] text-stone-600 mt-0.5">
                    Masukkan pengeluaran kebutuhan bertani Anda, sistem akan menghitung HPP modal dan simulasi keuntungan bersih secara otomatis.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCalculator(false)}
                  className="text-stone-400 hover:text-stone-600 text-xs p-1"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    1. Biaya Benih / Bibit (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 200000"
                    value={seedCost}
                    onChange={(e) => setSeedCost(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    2. Biaya Pupuk & Nutrisi (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 450000 (NPK/Urea/Kandang)"
                    value={fertilizerCost}
                    onChange={(e) => setFertilizerCost(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    3. Obat & Pestisida Hama (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 150000"
                    value={pesticideCost}
                    onChange={(e) => setPesticideCost(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    4. Tenaga Kerja & Olah Lahan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 500000 (cangkul/buruh petik)"
                    value={laborCost}
                    onChange={(e) => setLaborCost(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    5. Operasional Kebun Lainnya (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 100000 (BBM pompa air, mulsa plastik, tali ajir)"
                    value={otherCost}
                    onChange={(e) => setOtherCost(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              {/* Rangkuman Hasil Kalkulasi */}
              <div className="bg-white p-3 rounded-xl border border-[#C5D7CA] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-stone-500 text-[11px] block">Total Biaya Tanaman:</span>
                  <span className="font-bold text-stone-900 text-sm">
                    Rp {cropCostCalc.totalCropCost.toLocaleString("id-ID")}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">Modal HPP Pokok:</span>
                  <span className="font-bold text-[#143628] text-sm">
                    Rp {cropCostCalc.costPerUnit.toLocaleString("id-ID")} / {unit}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">Estimasi Omzet:</span>
                  <span className="font-bold text-stone-900 text-sm">
                    Rp {cropCostCalc.totalOmzet.toLocaleString("id-ID")}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">Simulasi Laba Bersih:</span>
                  <span
                    className={`font-black text-sm ${
                      cropCostCalc.netProfit >= 0 ? "text-[#143628]" : "text-rose-600"
                    }`}
                  >
                    Rp {cropCostCalc.netProfit.toLocaleString("id-ID")}{" "}
                    <span className="text-[10px] font-semibold">({cropCostCalc.profitMargin}%)</span>
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleApplyCropCalculation}
                  className="px-3 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer transition"
                >
                   Terapkan Modal (Rp {cropCostCalc.costPerUnit.toLocaleString("id-ID")}/{unit}) ke Formulir
                </button>
              </div>
            </div>
          )}

          {/* 4. Foto Panen */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Foto Komoditas Panen
            </label>
            <input
              type="file"
              name="image"
              required
              accept="image/*"
              onChange={handleImageChange}
              disabled={compressing}
              className="w-full text-xs text-stone-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-stone-100 file:text-stone-700 hover:file:bg-stone-200 cursor-pointer disabled:opacity-50"
            />
            {compressing && <p className="text-[10px] text-stone-500 mt-1">Mengompres foto...</p>}
            {previewUrl && !compressing && (
              <div className="mt-2 relative rounded-xl overflow-hidden border border-stone-200 w-full h-40">
                <Image src={previewUrl} alt="Preview" fill className="object-cover" unoptimized />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage(null);
                    setPreviewUrl(null);
                  }}
                  className="absolute top-2 right-2 bg-stone-900/80 text-white text-[10px] px-2 py-0.5 rounded cursor-pointer"
                >
                  Batal
                </button>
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
            className="w-full bg-[#143628] text-white font-bold py-2.5 rounded-lg hover:bg-[#0e271d] transition disabled:opacity-50 cursor-pointer text-xs shadow-xs"
          >
            {loading ? "Menyimpan Panen..." : compressing ? "Mengompres Foto..." : "Simpan dan Ajukan ke Toko Hub"}
          </button>
        </form>
      </div>
    </div>
  );
}
