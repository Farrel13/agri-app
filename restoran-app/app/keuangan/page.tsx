export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRestoranFinancialData } from "@/lib/restoran-data";
import RestoranKeuanganView from "@/components/RestoranKeuanganView";

export default async function KeuanganPage() {
  const session = await getServerSession(authOptions);

  if (!session || session.user.role !== "RESTAURANT") {
    redirect("/login");
  }

  const financialData = await getRestoranFinancialData(session.user.id);
  const restoName = session.user.name || session.user.username;

  return (
    <main className="min-h-screen bg-[#F8FAFC]">
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Kelola Menu &amp; Laporan Keuangan — {restoName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Kelola seluruh menu milik {restoName}, hitung modal hingga pendapatan, dan pantau laba bersih restoran.
            </p>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold shrink-0">
            <Link
              href="/"
              className="px-3 py-1.5 rounded-lg transition text-slate-600 hover:text-slate-900"
            >
              Menu &amp; Kasir
            </Link>
            <span className="px-3 py-1.5 rounded-lg bg-white text-[#143628] font-bold shadow-2xs">
              Kelola &amp; Keuangan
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
    </main>
  );
}
