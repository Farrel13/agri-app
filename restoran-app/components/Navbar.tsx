"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";

export default function Navbar() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuId = useId();

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
  }

  // Jangan render navbar dashboard di halaman login atau saat belum terotentikasi
  if (status === "loading" || !session || pathname === "/login") {
    return null;
  }

  const username = session.user?.username || "restoran";
  const restoName = session.user?.name || username;
  const publicMenuHref = `/menu/${encodeURIComponent(username)}`;

  return (
    <header className="bg-white border-b border-stone-200 sticky top-0 z-40 font-sans shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 h-15 flex justify-between items-center gap-4">
        <div className="flex items-center gap-3 lg:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuId}
            aria-label="Buka menu navigasi"
            className="lg:hidden p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

          <Link href="/" className="font-extrabold text-[#143628] text-lg flex items-center gap-2 tracking-tight whitespace-nowrap shrink-0">
            <span>RestoranApp</span>
            <span className="hidden xl:inline-block text-[10px] font-bold bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] px-2 py-0.5 rounded-full">
              {restoName}
            </span>
          </Link>

          <nav aria-label="Navigasi utama restoran" className="hidden lg:flex items-center gap-1.5 text-xs font-semibold">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                pathname === "/"
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA] underline decoration-2 underline-offset-4"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
              }`}
            >
              Menu &amp; Kasir
            </Link>
            <Link
              href="/keuangan"
              aria-current={pathname === "/keuangan" ? "page" : undefined}
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                pathname === "/keuangan"
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA] underline decoration-2 underline-offset-4"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
              }`}
            >
              Kelola Menu &amp; Keuangan
            </Link>
            <Link
              href={publicMenuHref}
              aria-current={pathname.startsWith("/menu/") ? "page" : undefined}
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                pathname.startsWith("/menu/")
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA] underline decoration-2 underline-offset-4"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
              }`}
            >
              Etalase Publik
            </Link>
          </nav>
        </div>

        <div className="flex gap-2 sm:gap-3 items-center">
          <div className="hidden sm:flex items-center gap-1.5 bg-stone-50 border border-stone-200 px-2.5 py-1 rounded-xl text-xs">
            <span className="font-semibold text-stone-800 max-w-35 truncate" title={restoName}>
              {username}
            </span>
            <span className="text-stone-400 font-light">/</span>
            <span className="font-bold text-[#143628] text-[11px] tracking-wide">
              Restoran
            </span>
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login", redirect: true })}
            className="text-xs bg-white text-rose-600 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl font-semibold hover:bg-rose-50 transition border border-rose-200 cursor-pointer shadow-2xs"
          >
            Logout
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div id={mobileMenuId} className="lg:hidden border-t border-stone-100 bg-white px-4 py-3 space-y-2">
          <div className="text-[11px] text-stone-500 font-medium px-2.5 py-1.5 bg-stone-50 rounded-xl border border-stone-100 flex justify-between items-center">
            <span>
              Restoran: <strong className="text-stone-800">{restoName}</strong>
            </span>
            <span className="bg-[#EBF1EC] text-[#143628] font-bold px-2 py-0.5 rounded-full text-[10px]">
              @{username}
            </span>
          </div>

          <nav aria-label="Navigasi seluler restoran" className="flex flex-col gap-1 pt-1">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                pathname === "/"
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                  : "text-stone-600 hover:bg-stone-50"
              }`}
            >
              Menu &amp; Kasir
            </Link>
            <Link
              href="/keuangan"
              aria-current={pathname === "/keuangan" ? "page" : undefined}
              className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                pathname === "/keuangan"
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                  : "text-stone-600 hover:bg-stone-50"
              }`}
            >
              Kelola Menu &amp; Keuangan
            </Link>
            <Link
              href={publicMenuHref}
              aria-current={pathname.startsWith("/menu/") ? "page" : undefined}
              className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                pathname.startsWith("/menu/")
                  ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                  : "text-stone-600 hover:bg-stone-50"
              }`}
            >
              Etalase Publik Pelanggan
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
