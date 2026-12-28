"use client";

import type { AdminStatsSummary } from "../_types";

interface AdminStatsOverviewProps {
  stats: AdminStatsSummary;
}

export default function AdminStatsOverview({ stats }: AdminStatsOverviewProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
        <span className="text-xs font-medium text-stone-500 block">Total Pengguna</span>
        <p className="text-lg font-bold text-stone-900 mt-1 break-words">{stats.totalUsers}</p>
      </div>
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
        <span className="text-xs font-medium text-stone-500 block">Petani Terdaftar</span>
        <p className="text-lg font-bold text-stone-900 mt-1 break-words">{stats.petaniCount}</p>
      </div>
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
        <span className="text-xs font-medium text-stone-500 block">Toko Hub Aktif</span>
        <p className="text-lg font-bold text-stone-900 mt-1 break-words">{stats.hubCount}</p>
      </div>
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#E5E2DA] shadow-2xs min-w-0">
        <span className="text-xs font-medium text-stone-500 block">Restoran Mitra</span>
        <p className="text-lg font-bold text-stone-900 mt-1 break-words">{stats.restaurantCount}</p>
      </div>
      <div className="bg-[#EBF1EC] p-3.5 sm:p-4 rounded-xl border border-[#C5D7CA] col-span-2 lg:col-span-1 shadow-2xs min-w-0">
        <span className="text-xs font-semibold text-[#143628] block">Perputaran GMV</span>
        <p className="text-base font-extrabold text-[#143628] mt-1 break-words">
          Rp {stats.totalGMV.toLocaleString("id-ID")}
        </p>
      </div>
    </div>
  );
}
