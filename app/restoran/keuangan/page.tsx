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
    <div className="min-h-screen bg-[#F7F6F2]">
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#E5E2DA] pb-4">
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight">
              Laporan Keuangan &amp; Hitungan Menu Restoran
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              Pantau arus kas restoran, hitung pengeluaran per menu hingga menjadi pendapatan, dan kelola laba bersih.
            </p>
          </div>

          <div className="w-full sm:w-auto max-w-full overflow-x-auto flex bg-[#F1EFE9] p-1 rounded-xl border border-[#E5E2DA] text-xs font-semibold shrink-0">
            <Link
              href="/restoran"
              className="flex-1 sm:flex-initial text-center whitespace-nowrap px-3 py-1.5 rounded-lg transition text-stone-600 hover:text-stone-900"
            >
              Katalog Bahan
            </Link>
            <span className="flex-1 sm:flex-initial text-center whitespace-nowrap px-3 py-1.5 rounded-lg bg-white text-[#143628] font-bold shadow-2xs">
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
