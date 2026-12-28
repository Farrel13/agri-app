export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import Link from "next/link";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { getRestaurantBalanceSummary } from "@/lib/restaurant-balance";
import { getBuyerMenuOrders, getPublicRestaurants } from "@/lib/restoran-data";
import BuyerMenuOrdersClient from "@/components/BuyerMenuOrdersClient";

export default async function MenuDirectoryPage() {
  const [restaurants, session] = await Promise.all([
    getPublicRestaurants(),
    getServerSession(authOptions),
  ]);

  const isRestaurantUser = Boolean(session?.user?.role === "RESTAURANT");
  const [buyerOrders, balanceSummary] = await Promise.all([
    session?.user?.id ? getBuyerMenuOrders(session.user.id) : Promise.resolve([]),
    isRestaurantUser && session?.user?.id
      ? getRestaurantBalanceSummary(prisma, session.user.id)
      : Promise.resolve(null),
  ]);

  return (
    <div className="min-h-screen bg-[#F7F6F2] flex flex-col">
      {!session && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E5E2DA]">
          <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
            <Link href="/" className="font-serif text-lg font-bold text-[#143628] tracking-tight whitespace-nowrap shrink-0">
              AgriApp <span className="hidden sm:inline font-sans text-xs font-medium text-stone-500">· Etalase Restoran</span>
            </Link>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/login"
                className="text-xs sm:text-sm font-semibold text-stone-700 hover:text-stone-900 px-3 sm:px-3.5 py-2 rounded-xl border border-[#E5E2DA] hover:bg-[#F1EFE9] transition whitespace-nowrap"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className="text-xs sm:text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-3 sm:px-3.5 py-2 rounded-xl transition whitespace-nowrap"
              >
                Daftar
              </Link>
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-6">
        <section className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2B563]">
              Direktori Menu Restoran
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight">
              Pilih Restoran &amp; Pesan Makanan
            </h1>
            <p className="text-xs sm:text-sm text-white/80 max-w-xl leading-relaxed">
              Telusuri etalase menu resmi restoran yang terdaftar di AgriApp, pilih hidangan favorit Anda, dan buat ringkasan pesanan dengan cepat.
            </p>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 text-left sm:text-right shrink-0">
            <span className="text-[11px] text-[#E2B563] font-semibold block">
              Restoran Terdaftar
            </span>
            <span className="text-2xl font-extrabold text-white">
              {restaurants.length} <span className="text-xs font-medium text-white/80">mitra</span>
            </span>
          </div>
        </section>

        {restaurants.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E2DA] p-10 text-center space-y-2">
            <p className="text-sm font-bold text-stone-900">
              Belum ada restoran yang terdaftar
            </p>
            <p className="text-xs text-stone-500">
              Silakan daftarkan akun restoran terlebih dahulu untuk menampilkan etalase menu di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {restaurants.map((resto) => (
              <Link
                key={resto.id}
                href={`/menu/${encodeURIComponent(resto.username)}`}
                className="group bg-white rounded-2xl border border-[#E5E2DA] p-5 shadow-2xs hover:shadow-md hover:border-[#143628]/40 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#143628]">
                      @{resto.username}
                    </span>
                    <span className="font-medium text-stone-500">
                      {resto.menuCount} menu
                    </span>
                  </div>
                  <h2 className="font-serif text-lg font-semibold text-stone-900 group-hover:text-[#143628] transition">
                    {resto.name}
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Lihat daftar menu makanan &amp; minuman resmi dari {resto.name}.
                  </p>
                </div>

                <span className="inline-flex items-center justify-center w-full py-2.5 px-3 rounded-xl bg-[#143628] group-hover:bg-[#0e271d] text-white text-xs font-semibold transition">
                  Buka Etalase Menu →
                </span>
              </Link>
            ))}
          </div>
        )}

        {session && (
          <BuyerMenuOrdersClient
            orders={buyerOrders}
            isRestaurantUser={isRestaurantUser}
            restaurantBalance={balanceSummary?.availableBalance ?? 0}
          />
        )}
      </main>
    </div>
  );
}
