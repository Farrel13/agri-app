"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect, useId } from "react";
import NotificationBell from "./NotificationBell";
import { getRoleLabel } from "@/lib/formatters";

export default function Navbar() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const drawerId = useId();

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    if (mobileMenuOpen && !drawer.open) {
      drawer.showModal();
    } else if (!mobileMenuOpen && drawer.open) {
      drawer.close();
    }
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut({ redirect: false });
    } finally {
      window.location.replace("/login");
    }
  };

  // Close mobile menu when route changes (Adjusting state during render)
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
  }

  // Jangan render navbar dashboard di halaman login/register atau saat belum terotentikasi
  if (
    status === "loading" ||
    !session ||
    pathname === "/login" ||
    pathname === "/register"
  ) {
    return null;
  }

  const role = session.user?.role;
  const username = session.user?.username || session.user?.name || "pengguna";

  return (
    <nav className="bg-white/95 backdrop-blur-md border-b border-[#E5E2DA] sticky top-0 z-40 font-sans">
      <div className="max-w-7xl mx-auto px-4 h-15 flex justify-between items-center gap-4">
        <div className="flex items-center gap-3 lg:gap-5 min-w-0">
          {/* Mobile & Tablet hamburger button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-controls={drawerId}
            className="lg:hidden min-h-10 min-w-10 flex items-center justify-center rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition focus:outline-none cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

          <Link href="/" className="font-serif font-bold text-[#143628] text-lg flex items-center gap-2 tracking-tight whitespace-nowrap shrink-0">
            <span>AgriApp</span>
          </Link>

          {/* Navigasi Khusus Restoran (Desktop) */}
          {role === "RESTAURANT" && (
            <div className="hidden lg:flex items-center gap-1 text-xs font-semibold">
              <Link
                href="/restoran"
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/restoran"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Katalog Bahan
              </Link>
              <Link
                href="/restoran/pesanan"
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/restoran/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Riwayat Pesanan
              </Link>
              <Link
                href="/restoran/keuangan"
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/restoran/keuangan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Laporan Keuangan
              </Link>
              <Link
                href={`/menu/${encodeURIComponent(username)}`}
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Etalase Publik
              </Link>
              <Link
                href="/menu"
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/menu"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Beli Menu
              </Link>
              <Link
                href="/negosiasi"
                className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {/* Navigasi Khusus Hub (Desktop) */}
          {role === "HUB" && (
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/hub"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/hub"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Verifikasi dan Etalase
              </Link>
              <Link
                href="/hub/pesanan"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/hub/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Pesanan Masuk
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {/* Navigasi Khusus Petani (Desktop) */}
          {role === "PETANI" && (
            <div className="hidden lg:flex items-center gap-2 text-xs font-semibold">
              <Link
                href="/petani"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/petani"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Panen dan Penjualan
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Ruang Negosiasi
              </Link>
              <Link
                href="/petani/tambah"
                className="bg-[#143628] text-white px-3 py-1.5 rounded-lg hover:bg-[#0e271d] transition font-medium shadow-xs flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>+</span> Upload Panen
              </Link>
            </div>
          )}

          {/* Navigasi Khusus Admin (Desktop) */}
          {role === "ADMIN" && (
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/admin"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/admin"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Pusat Kontrol Admin
              </Link>
            </div>
          )}

          {/* Navigasi Khusus Pembeli Makanan Restoran (Desktop) */}
          {role === "PEMBELI" && (
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/menu"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname === "/menu" || pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}
        </div>

        {/* Sisi Kanan: Notifikasi, Identitas (farrel / PETANI), dan Logout */}
        <div className="flex gap-2 sm:gap-3 items-center shrink-0">
          {/* Lonceng Notifikasi Terintegrasi */}
          <NotificationBell />

          {/* Identitas Pengguna + Label Peran (contoh: farel / Toko Hub) */}
          <div className="hidden sm:flex items-center gap-1.5 bg-[#F7F6F2] border border-[#E5E2DA] px-2.5 py-1 rounded-xl text-xs whitespace-nowrap">
            <span className="font-semibold text-stone-800 max-w-28 truncate" title={session.user?.name || username}>
              {username}
            </span>
            <span className="text-stone-400 font-light">/</span>
            <span className="font-bold text-[#143628] text-[11px] tracking-wide">
              {getRoleLabel(role)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="text-xs bg-white text-rose-700 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl font-semibold hover:bg-rose-50 transition border border-rose-200 cursor-pointer whitespace-nowrap"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Compact Mobile & Tablet Navigation Sheet (Auto-Height di bawah Navbar, tidak menutupi 3/4 layar) */}
      <dialog
        id={drawerId}
        ref={drawerRef}
        aria-label="Menu Navigasi"
        onCancel={(e) => {
          e.preventDefault();
          setMobileMenuOpen(false);
        }}
        onClick={(e) => {
          if (e.target === drawerRef.current) {
            setMobileMenuOpen(false);
          }
        }}
        className="mobile-nav-drawer lg:hidden fixed top-16 left-3 right-auto m-0 p-0 w-[min(15rem,68vw)] max-h-[calc(100svh-5rem)] h-auto rounded-2xl bg-white border border-[#E5E2DA] shadow-xl overflow-y-auto overscroll-contain"
      >
        <div className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <div className="min-w-0 flex items-center gap-1.5 text-xs">
              <span className="font-bold text-stone-900 truncate">{username}</span>
              <span className="text-stone-300">·</span>
              <span className="text-[11px] font-semibold text-[#143628] shrink-0">{getRoleLabel(role)}</span>
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Tutup menu navigasi"
              onClick={() => setMobileMenuOpen(false)}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>

          {role === "RESTAURANT" && (
            <div className="grid grid-cols-1 gap-1">
              <Link
                href="/restoran"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Katalog Bahan
              </Link>
              <Link
                href="/restoran/pesanan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran/pesanan"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Riwayat Pesanan
              </Link>
              <Link
                href="/restoran/keuangan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran/keuangan"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Laporan Keuangan
              </Link>
              <Link
                href={`/menu/${encodeURIComponent(username)}`}
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/menu/")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Etalase Publik
              </Link>
              <Link
                href="/menu"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/menu"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Beli Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {role === "HUB" && (
            <div className="flex flex-col gap-1">
              <Link
                href="/hub"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/hub"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Verifikasi dan Etalase
              </Link>
              <Link
                href="/hub/pesanan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/hub/pesanan"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Pesanan Masuk
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {role === "PETANI" && (
            <div className="flex flex-col gap-1">
              <Link
                href="/petani"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/petani"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Panen dan Penjualan
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
              <Link
                href="/petani/tambah"
                className="mt-1 bg-[#143628] text-white px-3 py-2 rounded-lg font-semibold text-xs shadow-xs text-center hover:bg-[#0e271d] transition"
              >
                + Upload Panen Baru
              </Link>
            </div>
          )}

          {role === "ADMIN" && (
            <div className="flex flex-col gap-1">
              <Link
                href="/admin"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/admin"
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Pusat Kontrol Admin
              </Link>
            </div>
          )}

          {role === "PEMBELI" && (
            <div className="flex flex-col gap-1">
              <Link
                href="/menu"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/menu" || pathname.startsWith("/menu/")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#EBF1EC] text-[#143628] font-bold border border-[#C5D7CA]"
                    : "text-stone-700 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}
        </div>
      </dialog>
    </nav>
  );
}
