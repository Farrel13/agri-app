"use client";

import {
  NEGOTIATION_STATUS_BADGE,
  type SerializedNegotiation,
} from "../_types";

interface NegotiationListPanelProps {
  negotiations: SerializedNegotiation[];
  selectedId: string | null;
  currentUserId: string;
  onSelect: (id: string) => void;
  onOpenCatalog: () => void;
}

export default function NegotiationListPanel({
  negotiations,
  selectedId,
  currentUserId,
  onSelect,
  onOpenCatalog,
}: NegotiationListPanelProps) {
  return (
    <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-3 space-y-2 max-h-72 lg:max-h-[680px] overflow-y-auto">
      <div className="flex items-center justify-between px-1 pb-2 border-b border-stone-100">
        <h2 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
          Daftar Negosiasi Anda
        </h2>
        <button
          type="button"
          onClick={onOpenCatalog}
          className="text-[11px] font-semibold text-[#143628] hover:underline cursor-pointer"
        >
          + Nego Baru
        </button>
      </div>

      {negotiations.length === 0 ? (
        <div className="text-center py-10 px-4 space-y-2">
          <p className="text-xs text-stone-500">Belum ada negosiasi berjalan.</p>
          <button
            type="button"
            onClick={onOpenCatalog}
            className="px-3.5 py-2 rounded-xl bg-[#143628] text-white text-xs font-semibold hover:bg-[#0e271d] cursor-pointer"
          >
            Cari Komoditas untuk Dinegosiasikan
          </button>
        </div>
      ) : (
        negotiations.map((neg) => {
          const isSeller = neg.sellerId === currentUserId;
          const partner = isSeller ? neg.buyer : neg.seller;
          const badge = NEGOTIATION_STATUS_BADGE[neg.status];
          const isSelected = selectedId === neg.id;

          return (
            <button
              key={neg.id}
              type="button"
              onClick={() => onSelect(neg.id)}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                isSelected
                  ? "bg-[#EBF1EC] border-[#143628]"
                  : "bg-white border-stone-200 hover:bg-stone-50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-xs text-stone-900 truncate">
                  {neg.product.name}
                </p>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>
              <div className="text-[11px] text-stone-600 flex items-center justify-between gap-2">
                <span>
                  {isSeller ? "Pembeli" : "Penjual"}:{" "}
                  <strong className="text-stone-800">{partner.name}</strong>
                </span>
                {neg.isDirectFarmer && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    Langsung Petani
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-stone-100">
                <span className="text-stone-500">
                  {neg.quantity} {neg.product.unit}
                </span>
                <span className="font-bold text-[#143628]">
                  Rp {neg.offeredPrice.toLocaleString("id-ID")}/{neg.product.unit}
                </span>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}
