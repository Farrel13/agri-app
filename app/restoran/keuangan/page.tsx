export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getRestoranFinancialData } from "@/lib/restoran-data";
import RestoranKeuanganView from "../RestoranKeuanganView";

export default async function RestoranKeuanganPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "RESTAURANT") {
    redirect("/");
  }

  const financialData = await getRestoranFinancialData(session.user.id);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Laporan Keuangan &amp; Hitungan Menu Restoran
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Pantau arus kas restoran, hitung pengeluaran per menu hingga menjadi pendapatan, dan kelola laba bersih.
            </p>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold shrink-0">
            <Link
              href="/restoran"
              className="px-3 py-1.5 rounded-lg transition text-slate-600 hover:text-slate-900"
            >
              Katalog Bahan
            </Link>
            <span className="px-3 py-1.5 rounded-lg bg-white text-[#143628] font-bold shadow-2xs">
              Laporan Keuangan
            </span>
          </div>
        </div>

        <RestoranKeuanganView
          menus={financialData.menus}
          menuSales={financialData.menuSales}
          selfConsumptions={financialData.selfConsumptions}
          balanceMenuOrders={financialData.balanceMenuOrders}
          balanceSummary={financialData.balanceSummary}
          hubOrders={financialData.hubOrders}
          expenses={financialData.expenses}
          ingredients={financialData.ingredients}
          menuIngredientUsages={financialData.menuIngredientUsages}
        />
      </div>
    </div>
  );
}
