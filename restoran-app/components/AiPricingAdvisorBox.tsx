"use client";

import React, { useState } from "react";
import type {
  MenuPricingAiIngredientInput,
  MenuPricingAiResponse,
} from "@/lib/menu-pricing-ai";

interface AiPricingAdvisorBoxProps {
  menuName: string;
  category: string;
  yieldUnit: "porsi" | "pcs" | "potong";
  portionProduced: number;
  ingredients: MenuPricingAiIngredientInput[];
  extraCost: number;
  totalBatchHpp: number;
  hppPerUnit: number;
  onSelectPrice: (price: number, labelInfo?: string) => void;
}

export default function AiPricingAdvisorBox({
  menuName,
  category,
  yieldUnit,
  portionProduced,
  ingredients,
  extraCost,
  totalBatchHpp,
  hppPerUnit,
  onSelectPrice,
}: AiPricingAdvisorBoxProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<MenuPricingAiResponse | null>(null);

  const handleRequestAi = async () => {
    if (totalBatchHpp <= 0 && hppPerUnit <= 0) {
      setError("Isi pemakaian bahan pokok atau total pengeluaran/HPP terlebih dahulu.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/menu-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          menuName: menuName || "Menu Restoran",
          category,
          yieldUnit,
          portionProduced,
          ingredients,
          extraCost,
          totalBatchHpp,
          hppPerUnit,
        }),
      });

      const data = (await res.json()) as MenuPricingAiResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal meminta saran harga AI.");
      } else {
        setAiResult(data);
      }
    } catch {
      setError("Koneksi ke layanan AI gagal. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <span>Opsi Harga Jual AI (Google Gemini)</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-[#143628]">
              Per {yieldUnit} &amp; Per Menu
            </span>
          </div>
          <p className="text-[11px] text-slate-600">
            AI menghitung rekomendasi harga jual per {yieldUnit} dan per paket menu dari HPP Anda (Rp{" "}
            {hppPerUnit.toLocaleString("id-ID")}/{yieldUnit}).
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleRequestAi}
          className="px-3 py-1.5 rounded-lg bg-[#143628] hover:bg-[#0e271d] disabled:opacity-50 text-white text-xs font-bold transition shrink-0 cursor-pointer"
        >
          {loading ? "Menganalisa AI..." : aiResult ? "Hitung Ulang AI" : "Tanya Opsi Harga AI"}
        </button>
      </div>

      {error && (
        <div className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          {error}
        </div>
      )}

      {aiResult && (
        <div className="space-y-2.5 pt-1 border-t border-slate-200">
          <div className="flex items-start justify-between gap-2 text-[11px] bg-white border border-slate-200 rounded-lg p-2.5">
            <p className="text-slate-700 leading-relaxed">{aiResult.summary}</p>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#143628] border border-emerald-200 shrink-0">
              {aiResult.source === "GEMINI_AI"
                ? `Gemini (${aiResult.modelUsed || "AI"})`
                : "Kalkulasi Otomatis"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {aiResult.options.map((opt) => (
              <div
                key={opt.tier}
                className={`rounded-lg border p-2.5 bg-white flex flex-col justify-between gap-2 ${
                  opt.tier === "IDEAL"
                    ? "border-[#143628] ring-1 ring-[#143628]/20"
                    : "border-slate-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-slate-900">{opt.label}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800">
                      +{opt.marginPercent}%
                    </span>
                  </div>

                  <div className="text-xs">
                    <span className="text-slate-500 text-[10px] block">
                      Per 1 {aiResult.yieldUnit}:
                    </span>
                    <strong className="text-sm text-[#143628]">
                      Rp {opt.pricePerUnit.toLocaleString("id-ID")}
                    </strong>
                    <span className="text-[10px] text-slate-600 block">
                      Laba +Rp {opt.profitPerUnit.toLocaleString("id-ID")}/{aiResult.yieldUnit} • BEP{" "}
                      {opt.bepUnits} {aiResult.yieldUnit}
                    </span>
                  </div>

                  {opt.pricePerMenu !== opt.pricePerUnit && (
                    <div className="text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500 text-[10px] block">
                        {opt.menuBundleLabel}:
                      </span>
                      <strong className="text-slate-900">
                        Rp {opt.pricePerMenu.toLocaleString("id-ID")}
                      </strong>
                    </div>
                  )}

                  <p className="text-[10px] text-slate-600 leading-snug">{opt.reason}</p>
                </div>

                <div className="flex flex-col gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPrice(
                        opt.pricePerUnit,
                        `Opsi ${opt.tier}: Rp ${opt.pricePerUnit.toLocaleString("id-ID")}/${aiResult.yieldUnit}`
                      )
                    }
                    className="w-full py-1 px-2 rounded bg-[#143628] hover:bg-[#0e271d] text-white text-[10px] font-bold cursor-pointer"
                  >
                    Pakai Per {aiResult.yieldUnit} (Rp {opt.pricePerUnit.toLocaleString("id-ID")})
                  </button>
                  {opt.pricePerMenu !== opt.pricePerUnit && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectPrice(
                          opt.pricePerMenu,
                          `${opt.menuBundleLabel}: Rp ${opt.pricePerMenu.toLocaleString("id-ID")}`
                        )
                      }
                      className="w-full py-1 px-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold cursor-pointer"
                    >
                      Pakai Per Menu (Rp {opt.pricePerMenu.toLocaleString("id-ID")})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
