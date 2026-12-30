"use client";

import { useState } from "react";
import type { Role } from "@prisma/client";
import type { OpenNegotiableProduct } from "../_types";

interface NegotiationCatalogTabProps {
  openProducts: OpenNegotiableProduct[];
  currentUserRole: Role;
  onSelectProduct: (product: OpenNegotiableProduct) => void;
}

export default function NegotiationCatalogTab({
  openProducts,
  currentUserRole,
  onSelectProduct,
}: NegotiationCatalogTabProps) {
  const [onlyDirectFarmer, setOnlyDirectFarmer] = useState(false);
  const [searchProduct, setSearchProduct] = useState("");

  const filteredProducts = openProducts.filter((p) => {
    if (onlyDirectFarmer && !p.isDirectFarmer) return false;
    const q = searchProduct.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sellerName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="text"
          value={searchProduct}
          onChange={(e) => setSearchProduct(e.target.value)}
          placeholder="Cari komoditas atau nama petani/toko..."
          className="w-full sm:max-w-sm border border-stone-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
        />

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl cursor-pointer">
          <input
            type="checkbox"
            checked={onlyDirectFarmer}
            onChange={(e) => setOnlyDirectFarmer(e.target.checked)}
            className="accent-[#143628]"
          />
          <span>
            Hanya Panen Langsung Petani (Tanpa Perantara / Anti-Tengkulak)
          </span>
        </label>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-xs text-stone-400">
          Tidak ada komoditas yang tersedia untuk dinegosiasikan saat ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((p) => {
            const signal = p.marketSignal;
            const hasSurge = Boolean(signal && signal.fairSurgePct > 0);
            const minQty =
              p.minNegotiationQty && p.minNegotiationQty > 0
                ? p.minNegotiationQty
                : null;
            const stockBelowMin = Boolean(minQty && p.stock < minQty);
            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-stone-900">
                        {p.name}
                      </h3>
                      <p className="text-[11px] text-stone-500">
                        Penjual: <strong>{p.sellerName}</strong> (@
                        {p.sellerUsername})
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        p.isDirectFarmer
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {p.isDirectFarmer ? "Langsung Petani" : "Toko Hub"}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <span className="text-base font-extrabold text-[#143628]">
                        Rp {p.displayPrice.toLocaleString("id-ID")}
                      </span>
                      <span className="text-xs text-stone-500">/{p.unit}</span>
                    </div>
                    <span className="text-xs font-semibold text-stone-600">
                      Stok: {p.stock} {p.unit}
                    </span>
                  </div>

                  {minQty && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                      <span>
                        Minimal Beli untuk Nego:{" "}
                        <strong>
                          {minQty} {p.unit}
                        </strong>
                      </span>
                    </div>
                  )}

                  {signal && (
                    <div
                      className={`rounded-xl p-2.5 text-[11px] border ${
                        hasSurge
                          ? "bg-amber-50/80 border-amber-200 text-amber-950"
                          : "bg-stone-50 border-stone-200 text-stone-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <span>{signal.label}</span>
                        {hasSurge && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px]">
                            Kenaikan Wajar +{signal.fairSurgePct}%
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Supply pasar: {signal.totalSupply} • Demand 7h:{" "}
                        {signal.recentDemand}
                        {signal.adjustedFairPrice
                          ? ` • Acuan wajar: Rp ${signal.adjustedFairPrice.toLocaleString("id-ID")}`
                          : ""}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectProduct(p)}
                  disabled={currentUserRole === "ADMIN" || stockBelowMin}
                  className="w-full py-2 rounded-xl bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {stockBelowMin
                    ? `Stok kurang dari min. beli (${minQty} ${p.unit})`
                    : "Buka Ruang Negosiasi Langsung"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
