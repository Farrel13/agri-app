"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  addProductAction,
  updateProductFarmerAction,
  deleteProductFarmerAction,
  markHarvestFinishedAction,
} from "./actions";
import { addExpenseAction, deleteExpenseAction } from "@/app/actions/expense";
import { compressImage } from "@/lib/compressImage";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";

export interface ExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: Date | string;
  productId?: string | null;
  productName?: string | null;
}

export interface IncomeEventItem {
  id: string;
  orderNumber: string;
  productName: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  costPerUnit: number;
  revenue: number;
  costAuto: number;
  net: number;
  date: Date | string;
}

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

interface Product {
  id: string;
  name: string;
  stock: number;
  unit: string;
  priceFarmer: number;
  costFarmer?: number;
  costDetails?: unknown;
  isVerified: boolean;
  imageUrl?: string | null;
  imageExpiresAt?: Date | string | null;
  createdAt: Date | string;
  verifiedBy?: { id: string; name: string | null; username: string } | null;
  soldQuantity?: number;
  totalEarned?: number;
  totalCost?: number;
  averageRating?: number | null;
}

interface PetaniClientProps {
  products: Product[];
  stats: {
    totalProducts: number;
    verifiedCount: number;
    totalSoldUnits: number;
    totalRevenue: number;
    totalAutoCost: number;
    totalManualExpense: number;
    totalExpense: number;
    netProfit: number;
    profitMarginPercent: number;
  };
  expenses: ExpenseItem[];
  incomeEvents: IncomeEventItem[];
  benchmarkPrices?: BenchmarkItem[];
}

export default function PetaniClient({
  products,
  stats,
  expenses,
  incomeEvents,
  benchmarkPrices = [],
}: PetaniClientProps) {
  const [activeTab, setActiveTab] = useState<"PANEN" | "KEUANGAN">("PANEN");
  const [showAddForm, setShowAddForm] = useState(false);
  const [timeFilter, setTimeFilter] = useState<"SEMUA" | "BULAN_INI" | "HARI_INI">("SEMUA");

  // Form Tambah Panen
  const [name, setName] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("kg");
  const [priceFarmer, setPriceFarmer] = useState("");
  const [costFarmer, setCostFarmer] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form Edit Panen
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; hasOrders?: boolean } | null>(null);
  const [finishTarget, setFinishTarget] = useState<{ id: string; name: string } | null>(null);
  const [harvestFilter, setHarvestFilter] = useState<"SEMUA" | "AKTIF" | "HABIS">("SEMUA");

  // Catatan Pengeluaran 
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("BIBIT_PUPUK");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<ExpenseItem | null>(null);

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

  // Relasi Pengeluaran ke Produk
  const [expenseProductId, setExpenseProductId] = useState<string>("");

  // Temukan acuan harga pemerintah yang cocok
  const matchedBenchmark = useMemo(() => {
    if (!name.trim()) return null;
    const q = name.toLowerCase().trim();
    return (
      benchmarkPrices.find((b) => b.commodityName.toLowerCase() === q) ||
      benchmarkPrices.find((b) => q.includes(b.commodityName.toLowerCase())) ||
      benchmarkPrices.find((b) => b.commodityName.toLowerCase().includes(q)) ||
      null
    );
  }, [name, benchmarkPrices]);

  // Kalkulasi total pengeluaran kebutuhan tanaman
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
        message: `Harga jual Anda (Rp ${userPrice.toLocaleString("id-ID")}) jauh di bawah acuan petani ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")}). Pastikan modal tertutup!`,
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
      color: "bg-lime-50 text-[#143628] border-lime-300",
      message: `Harga Anda kompetitif dan sesuai rentang acuan resmi ${matchedBenchmark.source} (Rp ${refPrice.toLocaleString("id-ID")} - Rp ${consumerRef.toLocaleString("id-ID")}).`,
    };
  }, [matchedBenchmark, priceFarmer]);

  const handleApplyCropCalculation = () => {
    if (cropCostCalc.totalCropCost <= 0) {
      setMessage({ type: "error", text: "Masukkan rincian biaya kebutuhan tanaman terlebih dahulu." });
      return;
    }
    if (!stock || Number(stock) <= 0) {
      setMessage({ type: "error", text: "Masukkan jumlah stok panen terlebih dahulu agar modal per satuan dapat dihitung." });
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

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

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

  const handleEditImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setCompressing(true);
        const compressed = await compressImage(file, 800, 800, 0.7);
        setEditImage(compressed);
        setEditPreview(URL.createObjectURL(compressed));
      } catch (err) {
        console.error("Gagal kompres:", err);
        setEditImage(file);
        setEditPreview(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage(null);

      const formData = new FormData();
      formData.append("name", name);
      formData.append("stock", stock);
      formData.append("unit", unit);
      formData.append("priceFarmer", priceFarmer);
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
        setMessage({ type: "success", text: res.message });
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
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mendaftarkan panen:", err);
      setMessage({ type: "error", text: "Terjadi kesalahan saat mendaftarkan panen. Silakan coba lagi." });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      setLoading(true);
      setMessage(null);

      const formData = new FormData(e.currentTarget);
      formData.append("productId", editingProduct.id);
      if (editImage) {
        formData.append("image", editImage);
      }

      const res = await updateProductFarmerAction(formData);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
        setEditingProduct(null);
        setEditImage(null);
        setEditPreview(null);
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memperbarui panen:", err);
      setMessage({ type: "error", text: "Terjadi kesalahan saat memperbarui panen. Silakan coba lagi." });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await deleteProductFarmerAction(productId);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal menghapus panen:", err);
      setMessage({ type: "error", text: "Gagal memproses penghapusan panen. Silakan periksa koneksi Anda." });
    } finally {
      setLoading(false);
      setDeleteTarget(null);
    }
  };

  const handleFinish = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await markHarvestFinishedAction(productId);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal menutup stok panen:", err);
      setMessage({ type: "error", text: "Terjadi gangguan saat menandai panen habis." });
    } finally {
      setLoading(false);
      setFinishTarget(null);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage(null);

      const res = await addExpenseAction({
        title: expenseTitle,
        amount: Number(expenseAmount),
        category: expenseCategory,
        date: expenseDate,
        notes: expenseNotes,
        productId: expenseProductId || undefined,
      });

      if (res.success) {
        setMessage({ type: "success", text: res.message });
        setIsAddingExpense(false);
        setExpenseTitle("");
        setExpenseAmount("");
        setExpenseNotes("");
        setExpenseProductId("");
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mencatat pengeluaran:", err);
      setMessage({ type: "error", text: "Terjadi kesalahan saat mencatat pengeluaran." });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await deleteExpenseAction(id);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal menghapus pengeluaran:", err);
      setMessage({ type: "error", text: "Gagal menghapus pengeluaran. Silakan coba lagi." });
    } finally {
      setLoading(false);
      setDeleteExpenseTarget(null);
    }
  };

  const isImageValid = (item: Product) => {
    return Boolean(item.imageUrl);
  };

  // Filter Hasil Panen (Semua / Stok Tersedia / Habis atau Arsip)
  const filteredProducts = useMemo(() => {
    if (harvestFilter === "AKTIF") {
      return products.filter((p) => p.stock > 0);
    }
    if (harvestFilter === "HABIS") {
      return products.filter((p) => p.stock === 0);
    }
    return products;
  }, [products, harvestFilter]);

  // Filter Keuangan Berdasarkan Periode Waktu
  const filteredData = useMemo(() => {
    const now = new Date();
    const isSameDay = (d: Date) =>
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();

    const isSameMonth = (d: Date) =>
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

    const datePasses = (dateInput: Date | string) => {
      const d = new Date(dateInput);
      if (timeFilter === "HARI_INI") return isSameDay(d);
      if (timeFilter === "BULAN_INI") return isSameMonth(d);
      return true;
    };

    const filteredIncomes = incomeEvents.filter((it) => datePasses(it.date));
    const filteredManualExpenses = expenses.filter((ex) => datePasses(ex.date));

    const totalRev = filteredIncomes.reduce((sum, it) => sum + it.revenue, 0);
    const totalAuto = filteredIncomes.reduce((sum, it) => sum + it.costAuto, 0);
    const totalManual = filteredManualExpenses.reduce((sum, ex) => sum + ex.amount, 0);
    const totalExp = totalAuto + totalManual;
    const netProf = totalRev - totalExp;
    const marginPct = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;

    return {
      incomes: filteredIncomes,
      manualExpenses: filteredManualExpenses,
      totalRevenue: totalRev,
      totalAutoCost: totalAuto,
      totalManualExpense: totalManual,
      totalExpense: totalExp,
      netProfit: netProf,
      profitMarginPercent: marginPct,
    };
  }, [incomeEvents, expenses, timeFilter]);

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-6 font-sans">
      {/* Header & Navigasi Tab */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            Dashboard Penjualan & Keuangan Petani
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-0.5">
            Kelola panen, pantau pesanan dari Toko Hub, dan periksa arus kas keuntungan bersih Anda.
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex bg-gray-100 p-1 rounded-lg border border-gray-200">
          <button
            type="button"
            onClick={() => setActiveTab("PANEN")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
              activeTab === "PANEN"
                ? "bg-white text-[#143628] font-bold shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
             Koleksi Panen ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("KEUANGAN")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
              activeTab === "KEUANGAN"
                ? "bg-white text-[#143628] font-bold shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
             Laporan Keuangan
          </button>
        </div>
      </div>

      {/* Pesan Notifikasi Feedback (Toast Konsisten) */}
      {message && (
        <div
          className={`fixed top-20 right-4 z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-64 max-w-[calc(100vw-2rem)] animate-in fade-in duration-150 ${
            message.type === "success"
              ? "bg-[#143628] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="opacity-80 hover:opacity-100 p-1 text-xs font-bold cursor-pointer"
            title="Tutup"
          >
            ✕
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 1: KOLEKSI PANEN                                       */}
      {/* ========================================================= */}
      {activeTab === "PANEN" && (
        <div className="space-y-6">
          {/* Baris 4 Metrik Utama (KPI) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs font-semibold text-gray-500 block">Total Panen Terdaftar</span>
              <p className="text-xl font-bold text-gray-900 mt-1">{stats.totalProducts} Komoditas</p>
              <p className="text-[11px] text-gray-400 mt-0.5">Seluruh hasil panen kebun</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs font-semibold text-gray-500 block">Diverifikasi Toko Hub</span>
              <p className="text-xl font-bold text-gray-900 mt-1">{stats.verifiedCount} Panen</p>
              <p className="text-[11px] text-gray-400 mt-0.5">Siap didistribusi ke restoran</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs font-semibold text-gray-500 block">Total Unit Terjual</span>
              <p className="text-xl font-bold text-gray-900 mt-1">{stats.totalSoldUnits} Unit</p>
              <p className="text-[11px] text-gray-400 mt-0.5">Telah terserap pasar</p>
            </div>

            <div className="bg-linear-to-br from-white to-lime-50/40 p-4 rounded-2xl border-2 border-[#143628] shadow-xs relative overflow-hidden">
              <div>
                <span className="text-xs font-bold text-[#143628] uppercase tracking-wide block">
                  Estimasi Omzet Penjualan
                </span>
              </div>
              <p className="text-2xl font-black text-[#143628] mt-1">
                Rp {stats.totalRevenue.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-[#143628]/80 font-medium mt-0.5">
                Total bruto omzet dari Toko Hub
              </p>
            </div>
          </div>

          {/* Konten Utama (Full width by default, atau 2 kolom saat Form Cepat dibuka) */}
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Kiri — Form Tambah Cepat (hanya tampil saat user memilih Input Cepat) */}
            {showAddForm && (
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
                    onClick={() => setShowAddForm(false)}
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

                <button
                  type="submit"
                  disabled={loading || compressing}
                  className="w-full bg-[#143628] hover:bg-[#0e271d] text-white font-bold py-2.5 rounded-xl transition-colors shadow-xs disabled:opacity-50 text-sm cursor-pointer mt-2"
                >
                  {loading ? "Menyimpan Panen..." : "Daftarkan Panen"}
                </button>
              </form>
              </div>
            )}

            {/* Kanan — Koleksi Panen Saya (Full width saat Form Cepat tertutup) */}
            <div className={`${showAddForm ? "w-full lg:w-[62%]" : "w-full"} space-y-4`}>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-200 pb-3">
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Koleksi Panen Saya ({products.length})
                  </h2>
                  <span className="text-xs text-gray-500">Status verifikasi dan stok komoditas</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Filter Tab Panen */}
                  <div className="flex bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setHarvestFilter("SEMUA")}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        harvestFilter === "SEMUA"
                          ? "bg-white text-[#143628] font-bold shadow-2xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      Semua ({products.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setHarvestFilter("AKTIF")}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        harvestFilter === "AKTIF"
                          ? "bg-white text-[#143628] font-bold shadow-2xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      Tersedia ({products.filter((p) => p.stock > 0).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setHarvestFilter("HABIS")}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        harvestFilter === "HABIS"
                          ? "bg-white text-[#143628] font-bold shadow-2xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      Habis/Arsip ({products.filter((p) => p.stock === 0).length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddForm((prev) => !prev)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 transition cursor-pointer"
                  >
                    {showAddForm ? "Tutup Form Cepat" : "Input Cepat"}
                  </button>

                  <Link
                    href="/petani/tambah"
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#143628] hover:bg-[#0e271d] text-white transition shadow-2xs"
                  >
                    + Upload Panen Baru
                  </Link>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-gray-200 text-center">
                  <p className="font-semibold text-gray-800 text-sm">
                    {harvestFilter === "AKTIF"
                      ? "Tidak ada komoditas aktif dengan stok tersedia."
                      : harvestFilter === "HABIS"
                      ? "Belum ada komoditas panen yang habis atau diarsipkan."
                      : "Belum ada panen yang didaftarkan"}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {harvestFilter === "SEMUA"
                      ? "Klik '+ Upload Panen Baru' atau 'Input Cepat' untuk mengunggah komoditas hasil tani Anda."
                      : "Ganti filter ke 'Semua' untuk melihat seluruh komoditas hasil panen Anda."}
                  </p>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 ${
                    showAddForm ? "" : "lg:grid-cols-3"
                  } gap-4`}
                >
                  {filteredProducts.map((item) => {
                    const imgValid = isImageValid(item);
                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-sm transition"
                      >
                        <div>
                          {/* Foto */}
                          <div className="relative h-44 w-full bg-gray-100 overflow-hidden">
                            {imgValid && item.imageUrl ? (
                              <Image
                                src={item.imageUrl}
                                alt={item.name}
                                fill
                                sizes="(max-width: 768px) 100vw, 50vw"
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs bg-gray-50">
                                <span>Belum ada foto</span>
                              </div>
                            )}

                            {/* Badge Status Verifikasi */}
                            <div className="absolute top-2.5 left-2.5 z-10">
                              {item.isVerified ? (
                                <span className="bg-[#143628] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                                  Diverifikasi Hub
                                </span>
                              ) : (
                                <span className="bg-gray-800/80 backdrop-blur-xs text-white text-[10px] font-medium px-2 py-0.5 rounded-full shadow-2xs">
                                  Menunggu Verifikasi
                                </span>
                              )}
                            </div>

                            {/* Badge Status Stok */}
                            <div className="absolute top-2.5 right-2.5 z-10">
                              {item.stock > 0 ? (
                                <span className="bg-[#84cc16] text-[#143628] text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                                  Stok Tersedia
                                </span>
                              ) : (
                                <span className="bg-rose-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-2xs">
                                  Panen Habis
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Detail Panen */}
                          <div className="p-4 space-y-2.5">
                            <div className="flex justify-between items-start gap-2">
                              <h3 className="font-bold text-gray-900 text-sm line-clamp-1">{item.name}</h3>
                              <span className="text-xs font-extrabold text-[#143628] bg-lime-50 border border-lime-200 px-2 py-0.5 rounded shrink-0">
                                Rp {item.priceFarmer.toLocaleString("id-ID")}/{item.unit}
                              </span>
                            </div>

                            <div className="text-xs text-gray-600 space-y-1 bg-gray-50/70 p-2.5 rounded-xl border border-gray-100">
                              <div className="flex justify-between">
                                <span className="text-gray-500">Sisa Stok:</span>
                                <strong
                                  className={
                                    item.stock > 0
                                      ? "text-[#143628] font-bold"
                                      : "text-rose-600 font-bold"
                                  }
                                >
                                  {item.stock} {item.unit} {item.stock === 0 ? "(Habis)" : ""}
                                </strong>
                              </div>
                              {item.costFarmer ? (
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Modal Bibit:</span>
                                  <span className="text-gray-700 font-medium">
                                    Rp {item.costFarmer.toLocaleString("id-ID")}/{item.unit}
                                  </span>
                                </div>
                              ) : null}
                              <div className="flex justify-between">
                                <span className="text-gray-500">Terjual:</span>
                                <strong className="text-gray-800">
                                  {item.soldQuantity || 0} {item.unit}
                                </strong>
                              </div>
                              {item.verifiedBy && (
                                <div className="pt-1 border-t border-gray-200/60 text-[11px] text-gray-600">
                                  Diambil Toko Hub: <strong>{item.verifiedBy.name}</strong>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons: 3 Tombol Aksi (Edit Panen, Tandai Habis, Hapus) */}
                        <div className="p-3.5 pt-0 border-t border-gray-100 mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(item);
                              setEditImage(null);
                              setEditPreview(null);
                            }}
                            className="flex-1 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition cursor-pointer text-center"
                          >
                            Edit Panen
                          </button>
                          {item.stock > 0 && (
                            <button
                              type="button"
                              onClick={() => setFinishTarget({ id: item.id, name: item.name })}
                              className="py-1.5 px-2.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition cursor-pointer"
                              title="Tandai panen selesai / stok habis"
                            >
                              Tandai Habis
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: item.id,
                                name: item.name,
                                hasOrders: Boolean(
                                  (item.soldQuantity && item.soldQuantity > 0) ||
                                  (item.totalEarned && item.totalEarned > 0)
                                ),
                              })
                            }
                            className="py-1.5 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                            title="Hapus data panen"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: LAPORAN KEUANGAN                                    */}
      {/* ========================================================= */}
      {activeTab === "KEUANGAN" && (
        <div className="space-y-6">
          {/* Header Bar: Filter Waktu & Tombol Catat Pengeluaran */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600 mr-1">Periode:</span>
              {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setTimeFilter(filter)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    timeFilter === filter
                      ? "bg-[#143628] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {filter === "SEMUA" ? "Semua Waktu" : filter === "BULAN_INI" ? "Bulan Ini" : "Hari Ini"}
                </button>
              ))}
            </div>

            <button
              onClick={() => setIsAddingExpense(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
            >
              <span>+</span> Catat Pengeluaran Baru 
            </button>
          </div>

          {/* 3 Kartu Ringkasan Keuangan Sederhana */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. Total Pendapatan */}
            <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-700 shadow-2xs relative overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  1. Total Pendapatan
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  ↑ Pemasukan
                </span>
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2">
                Rp {filteredData.totalRevenue.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Dari {filteredData.incomes.length} transaksi penjualan hasil panen
              </p>
            </div>

            {/* 2. Total Pengeluaran */}
            <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-slate-500 shadow-2xs relative overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. Total Pengeluaran
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
                  ↓ Biaya
                </span>
              </div>
              <p className="text-2xl font-black text-slate-900 mt-2">
                Rp {filteredData.totalExpense.toLocaleString("id-ID")}
              </p>
              <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
                <span>
                  Modal Panen : <strong className="text-slate-800">Rp {filteredData.totalAutoCost.toLocaleString("id-ID")}</strong>
                </span>
                <span>
                  Catatan Biaya : <strong className="text-slate-800">Rp {filteredData.totalManualExpense.toLocaleString("id-ID")}</strong>
                </span>
              </div>
            </div>

            {/* 3. Keuntungan Bersih */}
            <div
              className={`finance-card p-5 rounded-xl border-2 shadow-xs relative overflow-hidden ${
                filteredData.netProfit >= 0
                  ? "bg-emerald-50/40 border-[#143628]"
                  : "bg-rose-50/50 border-rose-700"
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <span
                  className={`text-xs font-bold uppercase tracking-wider ${
                    filteredData.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
                  }`}
                >
                  3. Untung Bersih (Laba)
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                    filteredData.netProfit >= 0
                      ? "bg-emerald-100 text-[#143628] border-emerald-300"
                      : "bg-rose-100 text-rose-800 border-rose-300"
                  }`}
                >
                  {filteredData.netProfit >= 0 ? "Margin" : "Defisit"} {filteredData.profitMarginPercent}%
                </span>
              </div>
              <p
                className={`text-2xl font-black mt-2 ${
                  filteredData.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
                }`}
              >
                Rp {filteredData.netProfit.toLocaleString("id-ID")}
              </p>
              <p
                className={`text-xs font-medium mt-1 ${
                  filteredData.netProfit >= 0 ? "text-slate-700" : "text-rose-800"
                }`}
              >
                Uang bersih yang diterima petani
              </p>
            </div>
          </div>

          {/* Tabel Analisis Laba Kebutuhan Tanaman per Komoditas */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>🌾 Analisis Biaya Tanaman & Keuntungan Bersih per Panen</span>
                  <span className="text-[10px] bg-emerald-50 text-[#143628] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                    Kalkulasi Transparan
                  </span>
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Perbandingan biaya modal kebutuhan tanaman (bibit, pupuk, upah) terhadap omzet dan pendapatan bersih yang Anda terima dari Toko Hub.
                </p>
              </div>
            </div>

            {products.length === 0 ? (
              <div className="text-center py-6 text-slate-600 text-xs">
                Belum ada komoditas panen yang didaftarkan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5 font-semibold">Komoditas Panen</th>
                      <th className="p-2.5 font-semibold text-center">Stok / Terjual</th>
                      <th className="p-2.5 font-semibold text-right">Modal Kebutuhan</th>
                      <th className="p-2.5 font-semibold text-right">Harga Jual / Omzet</th>
                      <th className="p-2.5 font-semibold text-right">Pendapatan Bersih</th>
                      <th className="p-2.5 font-semibold text-center">Status & Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => {
                      const costPerUnit = p.costFarmer || 0;
                      const soldQty = p.soldQuantity || 0;
                      const earned = p.totalEarned || 0;
                      const totalCostOfSold = soldQty * costPerUnit;
                      const netCropProfit = earned - totalCostOfSold;
                      const marginPct = earned > 0 ? Math.round((netCropProfit / earned) * 100) : 0;
                      const bench = benchmarkPrices.find(
                        (b) => b.commodityName.toLowerCase() === p.name.toLowerCase()
                      );

                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition">
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900">{p.name}</div>
                            {bench && (
                              <span className="text-[10px] text-sky-900 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 inline-block mt-0.5">
                                Acuan {bench.source}: Rp {bench.priceFarmer.toLocaleString("id-ID")}/{bench.unit}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-center">
                            <div className="font-semibold text-slate-800">
                              {soldQty} / {p.stock + soldQty} {p.unit}
                            </div>
                            <span className="text-[10px] text-slate-600">
                              Sisa: {p.stock} {p.unit}
                            </span>
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="font-semibold text-slate-800">
                              Rp {costPerUnit.toLocaleString("id-ID")} / {p.unit}
                            </div>
                            {soldQty > 0 && (
                              <div className="text-[10px] text-slate-600">
                                Modal Terjual: Rp {totalCostOfSold.toLocaleString("id-ID")}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="font-bold text-slate-900">
                              Rp {p.priceFarmer.toLocaleString("id-ID")} / {p.unit}
                            </div>
                            <div className="text-[10px] text-emerald-700 font-semibold">
                              Omzet: Rp {earned.toLocaleString("id-ID")}
                            </div>
                          </td>
                          <td className="p-2.5 text-right">
                            {soldQty > 0 ? (
                              <div>
                                <span
                                  className={`font-black text-sm ${
                                    netCropProfit >= 0 ? "text-[#143628]" : "text-rose-700"
                                  }`}
                                >
                                  Rp {netCropProfit.toLocaleString("id-ID")}
                                </span>
                                <div className="text-[10px] text-slate-600">
                                  {netCropProfit >= 0 ? "Untung Bersih" : "Rugi Bersih"}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-600 italic">
                                Belum ada pembelian
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-center">
                            {soldQty > 0 ? (
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  netCropProfit > 0
                                    ? "bg-emerald-100 text-[#143628] border border-emerald-300"
                                    : netCropProfit === 0
                                    ? "bg-slate-100 text-slate-700 border border-slate-300"
                                    : "bg-rose-100 text-rose-800 border border-rose-300"
                                }`}
                              >
                                {netCropProfit > 0
                                  ? `Untung (+${marginPct}%)`
                                  : netCropProfit === 0
                                  ? "Balik Modal (0%)"
                                  : `Rugi (${marginPct}%)`}
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] bg-amber-50 text-amber-800 border border-amber-200">
                                Menunggu Pembelian Hub
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Rincian Arus Kas: Tabel Pemasukan & Tabel Pengeluaran */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Tabel Pemasukan dari Panen Terjual */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-emerald-700 font-bold">↑</span> Riwayat Penjualan Panen
                </h3>
                <span className="text-xs text-slate-600 font-medium">
                  {filteredData.incomes.length} item
                </span>
              </div>

              {filteredData.incomes.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs">
                  Belum ada transaksi penjualan pada periode ini.
                </div>
              ) : (
                <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
                  {filteredData.incomes.map((inc) => (
                    <div
                      key={inc.id}
                      className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          {inc.productName}{" "}
                          <span className="text-slate-600 font-normal">
                            ({inc.quantity} {inc.unit})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {new Date(inc.date).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                          • No: {inc.orderNumber}
                        </div>
                        {inc.costAuto > 0 && (
                          <div className="text-[11px] text-slate-600">
                            Modal: Rp {inc.costAuto.toLocaleString("id-ID")} (Rp{" "}
                            {inc.costPerUnit.toLocaleString("id-ID")}/{inc.unit})
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-bold text-emerald-700">
                          + Rp {inc.revenue.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-slate-600">
                          Untung: Rp {inc.net.toLocaleString("id-ID")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tabel Catatan Pengeluaran Biaya  */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-slate-600 font-bold">↓</span> Catatan Pengeluaran Tani
                </h3>
                <span className="text-xs text-slate-600 font-medium">
                  {filteredData.manualExpenses.length} catatan
                </span>
              </div>

              {filteredData.manualExpenses.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs">
                  Belum ada catatan pengeluaran mandiri. Klik{" "}
                  <button
                    onClick={() => setIsAddingExpense(true)}
                    className="text-[#143628] font-bold underline cursor-pointer"
                  >
                    + Catat Pengeluaran
                  </button>{" "}
                  untuk menambah bon pupuk/bibit.
                </div>
              ) : (
                <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
                  {filteredData.manualExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{exp.title}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-200 text-slate-700">
                            {exp.category === "BIBIT_PUPUK"
                              ? "Bibit & Pupuk"
                              : exp.category === "OPERASIONAL"
                              ? "Operasional/Upah"
                              : exp.category === "LOGISTIK"
                              ? "Logistik"
                              : "Lainnya"}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {new Date(exp.date).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                          {exp.notes ? ` • ${exp.notes}` : ""}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="font-bold text-slate-900 text-right">
                          - Rp {exp.amount.toLocaleString("id-ID")}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteExpenseTarget(exp)}
                          className="text-slate-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                          title="Hapus pengeluaran ini"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Catatan Pengeluaran (Native <dialog>) */}
      <ModalDialog
        isOpen={isAddingExpense}
        onClose={() => setIsAddingExpense(false)}
        ariaLabel="Catat Pengeluaran Baru"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3">
              <h1 className="font-bold text-gray-900 text-sm">Catat Pengeluaran Baru</h1>
              <button
                type="button"
                aria-label="Tutup modal pengeluaran"
                onClick={() => setIsAddingExpense(false)}
                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Template Cepat Pengeluaran Tani */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                Pilih Cepat Kategori Pengeluaran:
              </span>
              <div className="flex flex-wrap gap-1">
                {[
                  { label: "Beli Pupuk Urea/NPK", cat: "BIBIT_PUPUK" },
                  { label: "Beli Benih/Bibit", cat: "BIBIT_PUPUK" },
                  { label: "Upah Harian Cangkul/Buruh", cat: "OPERASIONAL" },
                  { label: "Beli Pestisida/Obat Hama", cat: "OPERASIONAL" },
                  { label: "BBM Pompa Irigasi", cat: "LOGISTIK" },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setExpenseTitle(item.label);
                      setExpenseCategory(item.cat);
                    }}
                    className="text-[11px] px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>

            <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Keterangan Pengeluaran
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Beli Pupuk NPK 50kg / Bibit Cabai"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tautkan ke Komoditas Panen <span className="text-gray-400 font-normal">(Opsional)</span>
                </label>
                <select
                  value={expenseProductId}
                  onChange={(e) => setExpenseProductId(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white cursor-pointer"
                >
                  <option value="">Kebun Umum / Seluruh Tanaman</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Sisa Stok: {p.stock} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Jumlah Biaya (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    placeholder="cth: 250000"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Kategori</label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white"
                  >
                    <option value="BIBIT_PUPUK">Bibit & Pupuk</option>
                    <option value="OPERASIONAL">Upah & Operasional</option>
                    <option value="LOGISTIK">Logistik / Bensin</option>
                    <option value="LAINNYA">Lain-lain</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tanggal Biaya</label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628] bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Catatan Tambahan <span className="text-gray-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder="cth: Bon toko pertanian Berkah Makmur"
                  value={expenseNotes}
                  onChange={(e) => setExpenseNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setIsAddingExpense(false)}
                  className="flex-1 py-2 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Simpan Pengeluaran"}
                </button>
              </div>
            </form>
        </div>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus Pengeluaran */}
      <ConfirmDialog
        isOpen={!!deleteExpenseTarget}
        title="Hapus Catatan Pengeluaran?"
        description={`Catatan pengeluaran "${deleteExpenseTarget?.title}" sebesar Rp ${deleteExpenseTarget?.amount.toLocaleString(
          "id-ID"
        )} akan dihapus dari buku kas.`}
        confirmText="Hapus Pengeluaran"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteExpenseTarget) handleDeleteExpense(deleteExpenseTarget.id);
        }}
        onCancel={() => {
          if (!loading) setDeleteExpenseTarget(null);
        }}
      />

      {/* Dialog Konfirmasi Hapus / Arsip Panen */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={deleteTarget?.hasOrders ? "Arsipkan Hasil Panen?" : "Hapus Hasil Panen?"}
        description={
          deleteTarget?.hasOrders
            ? `Komoditas "${deleteTarget?.name}" sudah memiliki riwayat transaksi penjualan. Demi menjaga integritas pembukuan dan omzet, data panen ini akan diarsipkan (stok dikosongkan) dan tidak dihapus permanen.`
            : `Komoditas "${deleteTarget?.name}" belum memiliki transaksi dan akan dihapus secara permanen dari daftar panen Anda.`
        }
        confirmText={deleteTarget?.hasOrders ? "Arsipkan Panen" : "Hapus Permanen"}
        cancelText="Batal"
        isDanger={!deleteTarget?.hasOrders}
        isLoading={loading}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget.id);
        }}
        onCancel={() => {
          if (!loading) setDeleteTarget(null);
        }}
      />

      {/* Dialog Konfirmasi Tandai Panen Selesai / Habis */}
      <ConfirmDialog
        isOpen={!!finishTarget}
        title="Tandai Panen Selesai?"
        description={`Stok komoditas "${finishTarget?.name}" akan diset menjadi 0 dan ditandai habis. Produk ini tidak lagi ditawarkan ke Hub, tetapi riwayat penjualan Anda tetap tercatat.`}
        confirmText="Tutup Stok Panen"
        cancelText="Batal"
        isLoading={loading}
        onConfirm={() => {
          if (finishTarget) handleFinish(finishTarget.id);
        }}
        onCancel={() => {
          if (!loading) setFinishTarget(null);
        }}
      />

      {/* Modal Edit Panen (Native <dialog>) */}
      <ModalDialog
        isOpen={!!editingProduct}
        onClose={() => setEditingProduct(null)}
        ariaLabel="Edit Data Panen"
        maxWidthClass="max-w-lg"
      >
        {editingProduct && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3">
              <h1 className="font-bold text-gray-900 text-lg">Edit Data Panen</h1>
              <button
                type="button"
                aria-label="Tutup modal edit panen"
                onClick={() => setEditingProduct(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-medium cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleUpdate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nama Komoditas</label>
                <input
                  type="text"
                  name="name"
                  required
                  defaultValue={editingProduct.name}
                  className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Stok Panen</label>
                  <input
                    type="number"
                    name="stock"
                    required
                    min="0"
                    defaultValue={editingProduct.stock}
                    className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Satuan</label>
                  <select
                    name="unit"
                    defaultValue={editingProduct.unit}
                    className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] bg-white text-sm"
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
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Harga Jual Petani (Rp)
                  </label>
                  <input
                    type="number"
                    name="priceFarmer"
                    required
                    min="100"
                    defaultValue={editingProduct.priceFarmer}
                    className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Modal Tani (Rp) <span className="text-gray-400 font-normal"></span>
                  </label>
                  <input
                    type="number"
                    name="costFarmer"
                    min="0"
                    defaultValue={editingProduct.costFarmer || 0}
                    className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Perbarui Foto Panen (Opsional)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleEditImageChange}
                  className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-700 cursor-pointer"
                />
                {editPreview && (
                  <div className="mt-2 h-28 w-full relative rounded-md overflow-hidden border border-gray-200">
                    <Image src={editPreview} alt="Preview baru" fill className="object-cover" unoptimized />
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 py-2 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || compressing}
                  className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
