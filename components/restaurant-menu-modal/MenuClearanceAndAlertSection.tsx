"use client";

import React from "react";
import type { RestaurantMenuItem } from "@/lib/restaurant-finance";

interface MenuClearanceAndAlertSectionProps {
  editingMenu: RestaurantMenuItem | null;
  isClearance: boolean;
  onClearanceChange: (checked: boolean) => void;
  clearanceNote: string;
  onClearanceNoteChange: (val: string) => void;
  exceedsHppThreshold: boolean;
  hppMarkupPct: number | null;
  effectiveThresholdPct: number;
  priceJustification: string;
  onPriceJustificationChange: (val: string) => void;
  priceProofUrl: string | null;
  proofUploading: boolean;
  onProofFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export default function MenuClearanceAndAlertSection({
  editingMenu,
  isClearance,
  onClearanceChange,
  clearanceNote,
  onClearanceNoteChange,
  exceedsHppThreshold,
  hppMarkupPct,
  effectiveThresholdPct,
  priceJustification,
  onPriceJustificationChange,
  priceProofUrl,
  proofUploading,
  onProofFileChange,
}: MenuClearanceAndAlertSectionProps) {
  return (
    <>
      {editingMenu && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isClearance}
              onChange={(e) => onClearanceChange(e.target.checked)}
              className="mt-0.5 accent-[#143628]"
            />
            <div>
              <span className="block text-xs font-bold text-amber-900">
                🏷️ Mode Diskon Tutup Restoran / Cuci Gudang (Anti Food Waste)
              </span>
              <span className="block text-[11px] text-amber-800">
                Jual porsi sisa menjelang tutup di harga hemat (boleh di bawah
                margin normal untuk tutup biaya bahan). Harga wajib lebih rendah
                dari harga normal terkunci (Rp{" "}
                {(
                  (editingMenu.isClearance &&
                    editingMenu.normalPriceBeforeClearance) ||
                  editingMenu.sellingPrice
                ).toLocaleString("id-ID")}
                ).
              </span>
            </div>
          </label>
          {isClearance && (
            <input
              type="text"
              value={clearanceNote}
              onChange={(e) => onClearanceNoteChange(e.target.value)}
              placeholder="cth: Promo tutup restoran mulai jam 20.00 • Stok porsi sisa hari ini"
              className="w-full border border-amber-300 bg-white rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
            />
          )}
        </div>
      )}

      {!isClearance && exceedsHppThreshold && (
        <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 space-y-2 text-xs">
          <p className="font-bold text-amber-950">
            ⚠️ Peringatan Harga Tidak Wajar: Margin Jual +{hppMarkupPct}%
            Melebihi Batas +{effectiveThresholdPct}% dari HPP Pokok
          </p>
          <p className="text-[11px] text-amber-900">
            Ini hanya peringatan transparansi — menu &amp; transaksi tetap dapat
            disimpan. Anda dapat melampirkan catatan alasan atau foto nota
            (opsional) agar pembeli memahami penyesuaian harga.
          </p>
          <input
            type="text"
            value={priceJustification}
            onChange={(e) => onPriceJustificationChange(e.target.value)}
            placeholder="Catatan alasan harga (opsional, cth: biaya bumbu premium/kemasan khusus)"
            className="w-full border border-amber-300 bg-white rounded-lg p-2 text-xs outline-none focus:border-amber-600"
          />
          <div>
            <label className="block text-[11px] font-semibold text-amber-950 mb-1">
              Unggah Foto / Nota Pendukung (Opsional)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onProofFileChange}
              disabled={proofUploading}
              className="w-full text-[11px] text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-amber-200/80 file:text-amber-950 cursor-pointer"
            />
            {proofUploading && (
              <span className="text-[10px] text-amber-800 mt-1 block">
                Mengompres bukti nota...
              </span>
            )}
            {priceProofUrl && !proofUploading && (
              <span className="text-[10px] text-emerald-700 font-semibold mt-1 block">
                ✓ Bukti nota berhasil dilampirkan
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
