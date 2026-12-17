"use client";

import type { AdminStatsSummary } from "../_types";

interface AdminStatsOverviewProps {
  stats: AdminStatsSummary;
}

export default function AdminStatsOverview({ stats }: AdminStatsOverviewProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
        <span className="text-xs font-medium text-gray-500 block">Total Pengguna</span>
        <p className="text-lg font-bold text-gray-900 mt-1">{stats.totalUsers}</p>
      </div>
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
        <span className="text-xs font-medium text-gray-500 block">Petani Terdaftar</span>
        <p className="text-lg font-bold text-gray-900 mt-1">{stats.petaniCount}</p>
      </div>
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
        <span className="text-xs font-medium text-gray-500 block">Toko Hub Aktif</span>
        <p className="text-lg font-bold text-gray-900 mt-1">{stats.hubCount}</p>
      </div>
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs">
        <span className="text-xs font-medium text-gray-500 block">Restoran Mitra</span>
        <p className="text-lg font-bold text-gray-900 mt-1">{stats.restaurantCount}</p>
      </div>
      <div className="bg-white p-4 rounded-2xl border border-gray-200 border-l-4 border-l-[#84cc16] col-span-2 lg:col-span-1 shadow-2xs">
        <span className="text-xs font-medium text-gray-500 block">Perputaran GMV</span>
        <p className="text-base font-bold text-[#143628] mt-1">
          Rp {stats.totalGMV.toLocaleString("id-ID")}
        </p>
      </div>
    </div>
  );
}
