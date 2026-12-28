export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import Link from "next/link";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import {
  getPublicRestaurantMenuByUsername,
  getPublicRestaurants,
  getRestoranFinancialData,
} from "@/lib/restoran-data";
import RestoranDashboardClient from "@/components/RestoranDashboardClient";
import PublicMenuClient from "@/components/PublicMenuClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  // Jika sudah login sebagai akun Restoran -> tampilkan Dashboard Khusus Restoran tersebut
  if (session && session.user.role === "RESTAURANT") {
    const financialData = await getRestoranFinancialData(session.user.id);

    return (
      <RestoranDashboardClient
        restaurant={{
          id: session.user.id,
          name: session.user.name || session.user.username,
          username: session.user.username,
        }}
        financialData={financialData}
      />
    );
  }

  // Jika belum login -> tampilkan Etalase Menu Publik Restoran (hanya menu restoran terpilih)
  const allRestaurants = await getPublicRestaurants();
  const preferredUsername = process.env.NEXT_PUBLIC_DEFAULT_RESTAURANT?.trim();
  const targetProfile =
    (preferredUsername
      ? allRestaurants.find((r) => r.username === preferredUsername)
      : undefined) ||
    allRestaurants.find((r) => r.menuCount > 0) ||
    allRestaurants[0];

  if (!targetProfile) {
    return (
      <main className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-4 shadow-xs">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA]">
            RestoranApp
          </span>
          <h1 className="text-xl font-extrabold text-stone-900">
            Belum Ada Akun Restoran Terdaftar
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 leading-relaxed">
            Daftarkan akun restoran melalui AgriApp atau jalankan seeding database terlebih dahulu, lalu masuk sebagai pengelola restoran.
          </p>
          <Link
            href="/login"
            className="inline-block w-full py-2.5 px-4 bg-[#143628] hover:bg-[#0e271d] text-white text-sm font-semibold rounded-xl transition"
          >
            Masuk Pengelola Restoran
          </Link>
        </div>
      </main>
    );
  }

  const { restaurant, menus } = await getPublicRestaurantMenuByUsername(
    targetProfile.username
  );

  if (!restaurant) {
    return null;
  }

  return (
    <PublicMenuClient
      restaurant={restaurant}
      menus={menus}
      allRestaurants={allRestaurants}
      isLoggedIn={false}
    />
  );
}
