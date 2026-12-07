"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { verifyProductAction, updateStoreProductAction, removeStoreProductAction } from "./actions";
import { addExpenseAction, deleteExpenseAction } from "@/app/actions/expense";
import { compressImage } from "@/lib/compressImage";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";

export interface HubSalesItem {
  id: string;
  orderNumber: string;
  buyerName: string;
  productName: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  farmerCostPerUnit: number;
  revenue: number;
  farmerCost: number;
  netMargin: number;
  date: Date | string;
  status: string;
}

export interface HubExpenseItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: Date | string;
}

interface Product {
  id: string;
  name: string;
  description?: string | null;
  stock: number;
  unit: string;
  priceFarmer: number;
  priceHub: number | null;
  isVerified: boolean;
  imageUrl?: string | null;
  imageExpiresAt?: Date | string | null;
  createdAt: Date | string;
  user?: { id: string; name: string | null } | null;
  verifiedById?: string | null;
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

interface HubClientProps {
  unverifiedProducts: Product[];
  myStoreProducts: Product[];
  financialStats: {
    totalOrders: number;
    completedOrdersCount: number;
    totalRevenue: number;
    totalFarmerCost: number;
    totalManualExpense: number;
    totalExpense: number;
    netProfit: number;
    profitMarginPercent: number;
  };
  salesEvents: HubSalesItem[];
  expenses: HubExpenseItem[];
  benchmarkPrices?: BenchmarkItem[];
  hubUser: { id: string; name: string };
}

export default function HubClient({
  unverifiedProducts,
  myStoreProducts,
  salesEvents,
  expenses,
  benchmarkPrices = [],
  hubUser,
}: HubClientProps) {
  const [activeTab, setActiveTab] = useState<"VERIFIKASI" | "ETALASE" | "KEUANGAN">("VERIFIKASI");
  const [timeFilter, setTimeFilter] = useState<"SEMUA" | "BULAN_INI" | "HARI_INI">("SEMUA");
  const [searchMyStore, setSearchMyStore] = useState("");
  const [verifyingProduct, setVerifyingProduct] = useState<Product | null>(null);
  const [verifyQty, setVerifyQty] = useState("");
  const [verifyPriceHub, setVerifyPriceHub] = useState("");
  const [verifyDesc, setVerifyDesc] = useState("");
  const [removeTarget, setRemoveTarget] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Biaya Operasional Mandiri Hub (Opsi B)
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("OPERASIONAL");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNotes, setExpenseNotes] = useState("");
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<HubExpenseItem | null>(null);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const isImageValid = (imageUrl?: string | null) => {
    return Boolean(imageUrl);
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
        console.error("Gagal kompres gambar:", err);
        setEditImage(file);
        setEditPreview(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  const openVerifyModal = (item: Product) => {
    setVerifyingProduct(item);
    setVerifyQty(item.stock.toString());
    setVerifyPriceHub(item.priceFarmer.toString());
    setVerifyDesc("");
  };

  const handleVerify = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!verifyingProduct) return;
    try {
      setLoading(true);
      setMessage(null);

      const formData = new FormData();
      formData.set("productId", verifyingProduct.id);
      formData.set("quantity", verifyQty);
      formData.set("priceHub", verifyPriceHub);
      formData.set("description", verifyDesc);

      const res = await verifyProductAction(formData);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
        setVerifyingProduct(null);
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memproses pembelian panen:", err);
      setMessage({ type: "error", text: "Terjadi kesalahan saat memproses pembelian panen. Silakan coba lagi." });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStore = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage(null);

      const formData = new FormData(e.currentTarget);
      if (editImage) {
        formData.set("image", editImage);
      }

      const res = await updateStoreProductAction(formData);

      if (res.success) {
        setMessage({ type: "success", text: res.message });
        setEditingProduct(null);
        setEditImage(null);
        setEditPreview(null);
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memperbarui etalase:", err);
      setMessage({ type: "error", text: "Terjadi kesalahan saat memperbarui etalase toko." });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveStore = async (productId: string) => {
    try {
      setLoading(true);
      setMessage(null);

      const res = await removeStoreProductAction(productId);
      if (res.success) {
        setMessage({ type: "success", text: res.message });
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal menurunkan produk:", err);
      setMessage({ type: "error", text: "Terjadi gangguan saat menurunkan produk dari etalase." });
    } finally {
      setLoading(false);
      setRemoveTarget(null);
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
      });

      if (res.success) {
        setMessage({ type: "success", text: res.message });
        setIsAddingExpense(false);
        setExpenseTitle("");
        setExpenseAmount("");
        setExpenseNotes("");
      } else {
        setMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal mencatat pengeluaran:", err);
      setMessage({ type: "error", text: "Terjadi gangguan saat mencatat biaya operasional toko." });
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
      setMessage({ type: "error", text: "Gagal menghapus pengeluaran toko." });
    } finally {
      setLoading(false);
      setDeleteExpenseTarget(null);
    }
  };

  const filteredMyStore = myStoreProducts.filter((p) => {
    const q = searchMyStore.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.user?.name && p.user.name.toLowerCase().includes(q))
    );
  });

  // Filter Keuangan Hub
  const filteredFinancialData = useMemo(() => {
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

    const filteredSales = salesEvents.filter((s) => datePasses(s.date));
    const filteredExpenses = expenses.filter((ex) => datePasses(ex.date));

    const totalRev = filteredSales.reduce((sum, s) => sum + s.revenue, 0);
    const totalFarmer = filteredSales.reduce((sum, s) => sum + s.farmerCost, 0);
    const totalManual = filteredExpenses.reduce((sum, ex) => sum + ex.amount, 0);
    const totalExp = totalFarmer + totalManual;
    const netProf = totalRev - totalExp;
    const marginPct = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;

    return {
      sales: filteredSales,
      manualExpenses: filteredExpenses,
      totalRevenue: totalRev,
      totalFarmerCost: totalFarmer,
      totalManualExpense: totalManual,
      totalExpense: totalExp,
      netProfit: netProf,
      profitMarginPercent: marginPct,
    };
  }, [salesEvents, expenses, timeFilter]);

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      {/* Header Dashboard Hub & Navigasi Seksi */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
            Toko {hubUser.name} <span className="text-sm font-normal text-gray-500">(Hub Pedagang)</span>
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Verifikasi komoditas petani, kelola etalase bahan untuk restoran, dan pantau margin laba bersih toko.
          </p>
        </div>

        {/* Tab Navigasi Halaman */}
        <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("VERIFIKASI")}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === "VERIFIKASI"
                ? "bg-white text-[#143628] font-bold shadow-2xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Antrean Masuk ({unverifiedProducts.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ETALASE")}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === "ETALASE"
                ? "bg-white text-[#143628] font-bold shadow-2xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Etalase Toko ({myStoreProducts.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("KEUANGAN")}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === "KEUANGAN"
                ? "bg-white text-[#143628] font-bold shadow-2xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Laporan Keuangan
          </button>
        </div>
      </div>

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
      {/* TAB 1: ANTREAN VERIFIKASI PANEN MASUK                     */}
      {/* ========================================================= */}
      {activeTab === "VERIFIKASI" && (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Antrean Panen Masuk ({unverifiedProducts.length})
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Komoditas yang baru saja didaftarkan petani mitra dan siap Anda verifikasi untuk dijual ke restoran.
              </p>
            </div>
          </div>

          {unverifiedProducts.length === 0 ? (
            <div className="bg-gray-50 p-10 rounded-2xl text-center border border-dashed border-gray-200">
              <p className="text-gray-600 text-sm font-medium">
                Semua bahan panen petani sudah selesai diverifikasi hari ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-600">
                <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-3">Foto</th>
                    <th className="py-3 px-3">Komoditas &amp; Acuan</th>
                    <th className="py-3 px-3">Asal Petani</th>
                    <th className="py-3 px-3">Sisa Stok</th>
                    <th className="py-3 px-3">Harga Petani</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {unverifiedProducts.map((item) => {
                    const valid = isImageValid(item.imageUrl);
                    return (
                      <tr key={item.id} className="hover:bg-gray-50/70 transition">
                        <td className="py-3 px-3">
                          {valid ? (
                            <Image
                              src={item.imageUrl!}
                              alt={item.name}
                              width={52}
                              height={52}
                              className="w-13 h-13 rounded-xl object-cover border border-gray-200"
                              unoptimized
                            />
                          ) : (
                            <div className="w-13 h-13 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-[11px] text-center p-1">
                              Tanpa Foto
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-gray-900">
                          <div className="font-bold text-sm">{item.name}</div>
                          {(() => {
                            const bench = benchmarkPrices.find(
                              (b) =>
                                b.commodityName.toLowerCase() === item.name.toLowerCase() ||
                                item.name.toLowerCase().includes(b.commodityName.toLowerCase()) ||
                                b.commodityName.toLowerCase().includes(item.name.toLowerCase())
                            );
                            if (!bench) return null;
                            return (
                              <div className="text-[11px] text-blue-800 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 mt-1 inline-block">
                                Acuan {bench.source}: Petani Rp {bench.priceFarmer.toLocaleString("id-ID")} · HET Rp {bench.priceConsumer.toLocaleString("id-ID")}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3 text-gray-700 font-medium">{item.user?.name || "Petani"}</td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-[#143628] bg-lime-50 border border-lime-200 px-2.5 py-1 rounded-full text-xs">
                            {item.stock} {item.unit}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-gray-800 font-semibold">
                          Rp {item.priceFarmer.toLocaleString("id-ID")}/{item.unit}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => openVerifyModal(item)}
                            className="bg-[#143628] hover:bg-[#0e271d] text-white font-semibold px-4 py-2 rounded-xl transition cursor-pointer text-xs shadow-2xs"
                          >
                            Verifikasi &amp; Beli
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ========================================================= */}
      {/* TAB 2: ETALASE TOKO HUB                                   */}
      {/* ========================================================= */}
      {activeTab === "ETALASE" && (
        <section className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Etalase Bahan Toko ({filteredMyStore.length})
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Bahan segar yang sedang aktif dijual di etalase toko Anda untuk dipesan restoran mitra.
              </p>
            </div>

            <div className="w-full sm:w-64">
              <input
                type="text"
                placeholder="Cari bahan etalase..."
                value={searchMyStore}
                onChange={(e) => setSearchMyStore(e.target.value)}
                className="w-full text-xs border border-gray-300 rounded-xl px-3.5 py-2 outline-none focus:border-[#143628]"
              />
            </div>
          </div>

          {filteredMyStore.length === 0 ? (
            <div className="bg-gray-50 p-10 rounded-2xl text-center border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm font-medium">
                Belum ada komoditas di etalase tokomu.
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Buka tab &quot;Antrean Masuk&quot; untuk memverifikasi bahan panen petani.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredMyStore.map((item) => {
                const valid = isImageValid(item.imageUrl);
                return (
                  <div
                    key={item.id}
                    className="border border-gray-200 rounded-2xl overflow-hidden flex flex-col justify-between bg-white hover:shadow-sm transition"
                  >
                    <div className="relative h-40 w-full bg-gray-100">
                      {valid ? (
                        <>
                          <Image
                            src={item.imageUrl!}
                            alt={item.name}
                            fill
                            sizes="(max-width: 768px) 100vw, 33vw"
                            className="object-cover"
                            unoptimized
                          />
                          <div className="absolute top-2 left-2 bg-[#143628]/90 text-white text-[10px] font-medium px-2 py-0.5 rounded shadow-xs z-10">
                            Etalase Harian Aktif
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs bg-gray-50">
                          <span>Tanpa Foto</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex justify-between items-start gap-2">
                          <h3 className="font-bold text-gray-900 text-sm">{item.name}</h3>
                          <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded shrink-0">
                            Stok: {item.stock} {item.unit}
                          </span>
                        </div>

                        {item.description ? (
                          <p className="text-xs text-gray-600 line-clamp-2">{item.description}</p>
                        ) : null}

                        <div className="pt-2 border-t border-gray-100 text-xs space-y-1">
                          <div className="text-gray-500">
                            Petani:{" "}
                            <span className="text-gray-800 font-medium">
                              {item.user?.name || "Mitra Tani"}
                            </span>
                          </div>
                          <div className="text-gray-500">
                            Harga Beli: <span>Rp {item.priceFarmer.toLocaleString("id-ID")}</span>
                          </div>
                        </div>

                        <p className="text-[#143628] font-bold text-base pt-1">
                          Rp {(item.priceHub || 0).toLocaleString("id-ID")}{" "}
                          <span className="text-xs font-normal text-gray-500">/ {item.unit}</span>
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setEditingProduct(item);
                            setEditImage(null);
                            setEditPreview(null);
                          }}
                          className="flex-1 py-2 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                        >
                          Edit Etalase
                        </button>
                        <button
                          onClick={() => setRemoveTarget(item)}
                          className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                          title="Turunkan dari etalase tokomu (data panen petani tetap aman)"
                        >
                          Turunkan
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ========================================================= */}
      {/* TAB 3: LAPORAN KEUANGAN & LABA BERSIH HUB                  */}
      {/* ========================================================= */}
      {activeTab === "KEUANGAN" && (
        <section className="space-y-6">
          {/* Toolbar periode & biaya dalam satu wadah horizontal */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-600 mr-1">Periode:</span>
              {(["SEMUA", "BULAN_INI", "HARI_INI"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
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
              type="button"
              onClick={() => setIsAddingExpense(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
            >
              <span className="font-bold">+</span> Catat Biaya Operasional Toko
            </button>
          </div>

          {/* 3 Kartu Metrik Keuangan (1 -> 2 -> 3) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. TOTAL PENDAPATAN (OMZET) */}
            <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-700 shadow-2xs relative overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  1. TOTAL PENDAPATAN (OMZET)
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  ↑ Pemasukan
                </span>
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2">
                Rp {filteredFinancialData.totalRevenue.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Dari {filteredFinancialData.sales.length} item pesanan bahan ke restoran
              </p>
            </div>

            {/* 2. TOTAL PENGELUARAN TOKO */}
            <div className="finance-card bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-slate-500 shadow-2xs relative overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. TOTAL PENGELUARAN TOKO
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
                  ↓ Biaya
                </span>
              </div>
              <p className="text-2xl font-black text-slate-900 mt-2">
                Rp {filteredFinancialData.totalExpense.toLocaleString("id-ID")}
              </p>
              <div className="text-xs text-slate-600 mt-1.5 flex flex-col gap-0.5">
                <span>
                  Beli dari Petani (HPP): <strong className="text-slate-800">Rp {filteredFinancialData.totalFarmerCost.toLocaleString("id-ID")}</strong>
                </span>
                <span>
                  Operasional Toko: <strong className="text-slate-800">Rp {filteredFinancialData.totalManualExpense.toLocaleString("id-ID")}</strong>
                </span>
              </div>
            </div>

            {/* 3. UNTUNG BERSIH (MARGIN TOKO) */}
            <div
              className={`finance-card p-5 rounded-xl border-2 shadow-xs relative overflow-hidden ${
                filteredFinancialData.netProfit >= 0
                  ? "bg-emerald-50/40 border-[#143628]"
                  : "bg-rose-50/50 border-rose-700"
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <span
                  className={`text-xs font-bold uppercase tracking-wider ${
                    filteredFinancialData.netProfit >= 0 ? "text-[#143628]" : "text-rose-800"
                  }`}
                >
                  3. UNTUNG BERSIH (MARGIN TOKO)
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                    filteredFinancialData.netProfit >= 0
                      ? "bg-emerald-100 text-[#143628] border-emerald-300"
                      : "bg-rose-100 text-rose-800 border-rose-300"
                  }`}
                >
                  {filteredFinancialData.netProfit >= 0 ? "Margin" : "Defisit"} {filteredFinancialData.profitMarginPercent}%
                </span>
              </div>
              <p
                className={`text-2xl font-black mt-2 ${
                  filteredFinancialData.netProfit >= 0 ? "text-[#143628]" : "text-rose-700"
                }`}
              >
                Rp {filteredFinancialData.netProfit.toLocaleString("id-ID")}
              </p>
              <p
                className={`text-xs font-medium mt-1 ${
                  filteredFinancialData.netProfit >= 0 ? "text-slate-700" : "text-rose-800"
                }`}
              >
                Keuntungan bersih yang diperoleh Toko Hub
              </p>
            </div>
          </div>

          {/* Rincian Arus Kas Hub */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Tabel Penjualan Bahan (Pemasukan) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-emerald-700 font-bold">↑</span> Rincian Penjualan Bahan ke Restoran
                </h3>
                <span className="text-xs text-slate-600 font-medium">
                  {filteredFinancialData.sales.length} item
                </span>
              </div>

              {filteredFinancialData.sales.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs">
                  Belum ada transaksi penjualan pada periode ini.
                </div>
              ) : (
                <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
                  {filteredFinancialData.sales.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          {item.productName}{" "}
                          <span className="text-slate-600 font-normal">
                            ({item.quantity} {item.unit})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {new Date(item.date).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                          • Pemesan: <strong className="text-slate-800">{item.buyerName}</strong>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Beli Rp {item.farmerCostPerUnit.toLocaleString("id-ID")} → Jual Rp{" "}
                          {item.pricePerUnit.toLocaleString("id-ID")}/{item.unit}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-bold text-emerald-700">
                          + Rp {item.revenue.toLocaleString("id-ID")}
                        </div>
                        <div className="text-[10px] text-slate-600">
                          Margin: Rp {item.netMargin.toLocaleString("id-ID")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tabel Catatan Biaya Operasional Toko (Pengeluaran Mandiri) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="text-slate-600 font-bold">↓</span> Biaya Operasional Toko Hub
                </h3>
                <span className="text-xs text-slate-600 font-medium">
                  {filteredFinancialData.manualExpenses.length} catatan
                </span>
              </div>

              {filteredFinancialData.manualExpenses.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs">
                  Belum ada catatan biaya operasional toko. Klik{" "}
                  <button
                    type="button"
                    onClick={() => setIsAddingExpense(true)}
                    className="text-[#143628] font-bold underline cursor-pointer hover:text-[#0e271d]"
                  >
                    + Catat Biaya Operasional
                  </button>{" "}
                  untuk mencatat bensin armada atau plastik packing.
                </div>
              ) : (
                <div className="space-y-2 max-h-90 overflow-y-auto pr-1">
                  {filteredFinancialData.manualExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 flex justify-between items-center gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{exp.title}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-200 text-slate-700">
                            {exp.category === "LOGISTIK"
                              ? "Logistik / Bensin"
                              : exp.category === "OPERASIONAL"
                              ? "Operasional Toko"
                              : exp.category}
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
                          title="Hapus biaya operasional ini"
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
        </section>
      )}

      {/* Modal Catat Biaya Operasional Toko Hub (Native <dialog>) */}
      <ModalDialog
        isOpen={isAddingExpense}
        onClose={() => setIsAddingExpense(false)}
        ariaLabel="Catat Biaya Operasional Toko"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3">
              <h1 className="font-bold text-gray-900 text-sm">Catat Biaya Operasional Toko</h1>
              <button
                type="button"
                aria-label="Tutup modal biaya operasional"
                onClick={() => setIsAddingExpense(false)}
                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleAddExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Keterangan Biaya
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Bensin Kurir Armada / Plastik Packing"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-xs outline-none focus:border-[#143628]"
                />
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
                    placeholder="cth: 50000"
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
                    <option value="LOGISTIK">Bensin & Kurir</option>
                    <option value="OPERASIONAL">Operasional & Packing</option>
                    <option value="LAINNYA">Lain-lain</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tanggal</label>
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
                  placeholder="cth: Pengantaran pesanan ke resto Senopati"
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
                  {loading ? "Menyimpan..." : "Simpan Biaya"}
                </button>
              </div>
            </form>
        </div>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus Biaya Operasional Hub */}
      <ConfirmDialog
        isOpen={!!deleteExpenseTarget}
        title="Hapus Catatan Pengeluaran Toko?"
        description={`Biaya operasional "${deleteExpenseTarget?.title}" sebesar Rp ${deleteExpenseTarget?.amount.toLocaleString(
          "id-ID"
        )} akan dihapus dari catatan keuangan.`}
        confirmText="Hapus Biaya"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteExpenseTarget) handleDeleteExpense(deleteExpenseTarget.id);
        }}
        onCancel={() => setDeleteExpenseTarget(null)}
      />

      {/* Modal Verifikasi & Beli Panen Petani (Native <dialog>) */}
      <ModalDialog
        isOpen={!!verifyingProduct}
        onClose={() => setVerifyingProduct(null)}
        ariaLabel="Verifikasi dan Beli Panen"
        maxWidthClass="max-w-lg"
      >
        {verifyingProduct && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3">
              <div>
                <h1 className="font-bold text-gray-900 text-base">Verifikasi &amp; Beli Panen</h1>
                <p className="text-xs text-gray-500">
                  Petani: {verifyingProduct.user?.name || "Mitra Tani"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal verifikasi panen"
                onClick={() => setVerifyingProduct(null)}
                className="text-gray-400 hover:text-gray-600 text-sm p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center gap-3.5 bg-slate-50 border border-gray-200 rounded-xl p-3">
              {isImageValid(verifyingProduct.imageUrl) ? (
                <Image
                  src={verifyingProduct.imageUrl!}
                  alt={verifyingProduct.name}
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-xl object-cover border border-gray-200 shrink-0"
                  unoptimized
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-[11px] shrink-0">
                  Tanpa Foto
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900 text-sm truncate">{verifyingProduct.name}</p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Stok tersedia:{" "}
                  <strong className="text-[#143628]">
                    {verifyingProduct.stock} {verifyingProduct.unit}
                  </strong>
                </p>
                <p className="text-xs text-gray-600">
                  Harga petani:{" "}
                  <strong className="text-gray-900">
                    Rp {verifyingProduct.priceFarmer.toLocaleString("id-ID")} / {verifyingProduct.unit}
                  </strong>
                </p>
              </div>
            </div>

            {(() => {
              const bench = benchmarkPrices.find(
                (b) =>
                  b.commodityName.toLowerCase() === verifyingProduct.name.toLowerCase() ||
                  verifyingProduct.name.toLowerCase().includes(b.commodityName.toLowerCase()) ||
                  b.commodityName.toLowerCase().includes(verifyingProduct.name.toLowerCase())
              );
              if (!bench) return null;
              return (
                <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-wrap justify-between gap-2">
                  <span className="font-semibold">Acuan {bench.source} ({bench.commodityName})</span>
                  <span>
                    Beli: Rp {bench.priceFarmer.toLocaleString("id-ID")} · HET Resto: Rp {bench.priceConsumer.toLocaleString("id-ID")}
                  </span>
                </div>
              );
            })()}

            <form onSubmit={handleVerify} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Jumlah Beli ({verifyingProduct.unit})
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={verifyingProduct.stock}
                    value={verifyQty}
                    onChange={(e) => setVerifyQty(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm font-semibold text-gray-900 outline-none focus:border-[#143628]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Harga Jual Toko (Rp / {verifyingProduct.unit})
                  </label>
                  <input
                    type="number"
                    required
                    min={verifyingProduct.priceFarmer}
                    value={verifyPriceHub}
                    onChange={(e) => setVerifyPriceHub(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm font-semibold text-gray-900 outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Deskripsi Mutu Toko <span className="text-gray-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder="cth: Kualitas Super, sudah disortir dan dikemas bersih"
                  value={verifyDesc}
                  onChange={(e) => setVerifyDesc(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none focus:border-[#143628]"
                />
              </div>

              {/* Simulasi Margin */}
              {Number(verifyQty) > 0 && Number(verifyPriceHub) >= verifyingProduct.priceFarmer && (
                <div className="bg-lime-50/70 border border-lime-200 rounded-xl p-3 space-y-1">
                  <div className="flex justify-between text-gray-600">
                    <span>Total Bayar ke Petani:</span>
                    <span className="font-semibold text-gray-900">
                      Rp {(Number(verifyQty) * verifyingProduct.priceFarmer).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#143628] font-bold">
                    <span>Estimasi Laba Kotor Toko:</span>
                    <span>
                      +Rp {(Number(verifyQty) * (Number(verifyPriceHub) - verifyingProduct.priceFarmer)).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex gap-2.5 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setVerifyingProduct(null)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold transition cursor-pointer"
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
        )}
      </ModalDialog>

      {/* Dialog Konfirmasi Turunkan Produk Etalase */}
      <ConfirmDialog
        isOpen={!!removeTarget}
        title="Turunkan dari Etalase Toko?"
        description={`Komoditas "${removeTarget?.name}" akan diturunkan dari etalase toko Anda. Data panen asli petani tetap aman.`}
        confirmText="Turunkan"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (removeTarget) handleRemoveStore(removeTarget.id);
        }}
        onCancel={() => setRemoveTarget(null)}
      />

      {/* Modal Edit Produk Toko (Native <dialog>) */}
      <ModalDialog
        isOpen={!!editingProduct}
        onClose={() => setEditingProduct(null)}
        ariaLabel="Edit Produk Toko"
        maxWidthClass="max-w-md"
      >
        {editingProduct && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3">
              <h1 className="font-bold text-gray-900 text-sm">Edit: {editingProduct.name}</h1>
              <button
                type="button"
                aria-label="Tutup modal edit produk"
                onClick={() => setEditingProduct(null)}
                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form method="POST" onSubmit={handleUpdateStore} className="space-y-3 text-xs">
              <input type="hidden" name="productId" value={editingProduct.id} />

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Harga Jual Toko (Rp / {editingProduct.unit})
                </label>
                <input
                  type="number"
                  name="priceHub"
                  defaultValue={editingProduct.priceHub || editingProduct.priceFarmer}
                  min={editingProduct.priceFarmer}
                  required
                  className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628]"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">
                  Harga beli modal petani: Rp {editingProduct.priceFarmer.toLocaleString("id-ID")}
                </span>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Jumlah Stok Tersedia ({editingProduct.unit})
                </label>
                <input
                  type="number"
                  name="stock"
                  defaultValue={editingProduct.stock}
                  min="0"
                  required
                  className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Keterangan Deskripsi (Opsional)
                </label>
                <textarea
                  name="description"
                  defaultValue={editingProduct.description || ""}
                  rows={2}
                  className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-xs"
                  placeholder="Keterangan kondisi komoditas..."
                />
              </div>

              {/* Upload Foto */}
              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Perbarui Foto Komoditas
                </label>
                <input
                  type="file"
                  name="image"
                  accept="image/*"
                  onChange={handleEditImageChange}
                  disabled={compressing}
                  className="w-full text-xs text-gray-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 cursor-pointer disabled:opacity-50"
                />
                {compressing && <p className="text-[10px] text-gray-500 mt-1">Mengompres foto...</p>}
                {editPreview && !compressing && (
                  <div className="mt-2 relative rounded overflow-hidden border border-gray-200 w-full h-24">
                    <Image
                      src={editPreview}
                      alt="Preview Baru"
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 py-2 rounded-md border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading || compressing}
                  className="flex-1 py-2 rounded-md bg-[#143628] text-white font-medium hover:bg-[#0e271d] transition cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : compressing ? "Mengompres..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
