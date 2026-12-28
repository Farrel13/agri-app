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
        <div className="flex items-center gap-3 sm:gap-6">
          {/* Mobile hamburger button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-controls={drawerId}
            className="sm:hidden p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition focus:outline-none cursor-pointer"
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
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/restoran"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/restoran"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Katalog Bahan
              </Link>
              <Link
                href="/restoran/pesanan"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/restoran/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Riwayat Pesanan
              </Link>
              <Link
                href="/restoran/keuangan"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/restoran/keuangan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Laporan Keuangan
              </Link>
              <Link
                href={`/menu/${encodeURIComponent(username)}`}
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Etalase Publik
              </Link>
              <Link
                href="/menu"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/menu"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Beli Menu
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition ${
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
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/hub"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/hub"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Verifikasi dan Etalase
              </Link>
              <Link
                href="/hub/pesanan"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/hub/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Pesanan Masuk
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition ${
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
            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold">
              <Link
                href="/petani"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/petani"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Panen dan Penjualan
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Ruang Negosiasi
              </Link>
              <Link
                href="/petani/tambah"
                className="bg-[#143628] text-white px-3 py-1.5 rounded-lg hover:bg-[#0e271d] transition font-medium shadow-xs flex items-center gap-1"
              >
                <span>+</span> Upload Panen
              </Link>
            </div>
          )}

          {/* Navigasi Khusus Admin (Desktop) */}
          {role === "ADMIN" && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/admin"
                className={`px-3 py-1.5 rounded-lg transition ${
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
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/menu"
                className={`px-3 py-1.5 rounded-lg transition ${
                  pathname === "/menu" || pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                }`}
              >
                Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-1.5 rounded-lg transition ${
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
        <div className="flex gap-2 sm:gap-3 items-center">
          {/* Lonceng Notifikasi Terintegrasi */}
          <NotificationBell />

          {/* Identitas Pengguna + Label Peran (contoh: farel / Toko Hub) */}
          <div className="hidden sm:flex items-center gap-1.5 bg-[#F7F6F2] border border-[#E5E2DA] px-2.5 py-1 rounded-xl text-xs">
            <span className="font-semibold text-stone-800 max-w-32.5 truncate" title={session.user?.name || username}>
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
            className="text-xs bg-white text-rose-700 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl font-semibold hover:bg-rose-50 transition border border-rose-200 cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (Native Top-Layer <dialog>) */}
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
        className="mobile-nav-drawer sm:hidden m-0 p-0 h-[100svh] max-h-[100svh] w-[min(19rem,82dvw)] max-w-[82dvw] bg-white border-r border-[#E5E2DA] shadow-2xl fixed inset-y-0 left-0 right-auto overflow-y-auto overscroll-contain"
      >
        <div className="px-4 py-4 space-y-3">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <span className="font-serif font-bold text-[#143628] text-base tracking-tight">AgriApp</span>
            <button
              type="button"
              autoFocus
              aria-label="Tutup menu navigasi"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="text-[11px] text-stone-600 font-medium px-2.5 py-1.5 bg-[#F7F6F2] rounded-xl border border-[#E5E2DA] flex justify-between items-center">
            <span>Masuk: <strong className="text-stone-900">{username}</strong></span>
            <span className="bg-[#EBF1EC] text-[#143628] font-bold px-2 py-0.5 rounded-md text-[10px]">{getRoleLabel(role)}</span>
          </div>

          {role === "RESTAURANT" && (
            <div className="flex flex-col gap-1 pt-1">
              <Link
                href="/restoran"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Katalog Bahan
              </Link>
              <Link
                href="/restoran/pesanan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Riwayat Pesanan
              </Link>
              <Link
                href="/restoran/keuangan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/restoran/keuangan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Laporan Keuangan
              </Link>
              <Link
                href={`/menu/${encodeURIComponent(username)}`}
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Etalase Publik
              </Link>
              <Link
                href="/menu"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/menu"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Beli Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {role === "HUB" && (
            <div className="flex flex-col gap-1 pt-1">
              <Link
                href="/hub"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/hub"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Verifikasi dan Etalase
              </Link>
              <Link
                href="/hub/pesanan"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/hub/pesanan"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Pesanan Masuk
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
            </div>
          )}

          {role === "PETANI" && (
            <div className="flex flex-col gap-1 pt-1">
              <Link
                href="/petani"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/petani"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Panen dan Penjualan
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Ruang Negosiasi
              </Link>
              <Link
                href="/petani/tambah"
                className="bg-[#143628] text-white px-3 py-2 rounded-lg font-semibold text-xs shadow-xs text-center"
              >
                + Upload Panen Baru
              </Link>
            </div>
          )}

          {role === "ADMIN" && (
            <div className="flex flex-col gap-1 pt-1">
              <Link
                href="/admin"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/admin"
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Pusat Kontrol Admin
              </Link>
            </div>
          )}

          {role === "PEMBELI" && (
            <div className="flex flex-col gap-1 pt-1">
              <Link
                href="/menu"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname === "/menu" || pathname.startsWith("/menu/")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
                }`}
              >
                Menu Restoran
              </Link>
              <Link
                href="/negosiasi"
                className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                  pathname.startsWith("/negosiasi")
                    ? "bg-[#143628]/10 text-[#143628] font-bold border border-[#143628]/25"
                    : "text-stone-600 hover:bg-stone-50"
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
