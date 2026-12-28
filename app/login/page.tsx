"use client";

import { getSession, signIn, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  getRoleHomePath,
  isCallbackAllowedForRole,
  sanitizeCallbackUrl,
} from "@/lib/security-validators";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const isSubmittingRef = useRef(false);

  // Validasi callbackUrl secara ketat terhadap celah Open Redirect (OWASP A01)
  const getSafeCallbackUrl = (raw: string | null): string | null =>
    sanitizeCallbackUrl(
      raw,
      typeof window !== "undefined" ? window.location.origin : undefined
    );

  // Bersihkan parameter sensitif di URL jika terbawa dari riwayat/cache peramban
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("username") || params.has("password")) {
        params.delete("username");
        params.delete("password");
        const newSearch = params.toString();
        const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : "");
        window.history.replaceState(null, "", cleanUrl);
      }
    }
  }, []);

  // Jika sudah terotentikasi (bukan saat form sedang memproses login baru), alihkan sesuai role
  useEffect(() => {
    if (isSubmittingRef.current) return;
    if (status === "authenticated" && session) {
      const role = session.user?.role;
      const params = new URLSearchParams(window.location.search);
      const safeCallback = getSafeCallbackUrl(params.get("callbackUrl"));
      const target =
        safeCallback && isCallbackAllowedForRole(safeCallback, role)
          ? safeCallback
          : getRoleHomePath(role);
      window.location.replace(target);
    }
  }, [status, session]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Username dan kata sandi wajib diisi.");
      return;
    }
    setError("");
    setLoading(true);
    isSubmittingRef.current = true;

    try {
      const res = await signIn("credentials", {
        username: username.trim(),
        password,
        redirect: false,
      });

      if (!res || res.error || !res.ok) {
        isSubmittingRef.current = false;
        if (res?.status === 429) {
          setError("Terlalu banyak percobaan login. Silakan tunggu 1 menit lalu coba lagi.");
        } else {
          setError("Login gagal. Periksa kembali username dan password Anda.");
        }
        setLoading(false);
        return;
      }

      // Ambil session terbaru langsung dari server dan bersihkan Router Cache sebelum navigasi
      const freshSession = await getSession();
      const role = freshSession?.user?.role;
      const roleHome = getRoleHomePath(role);
      const params = new URLSearchParams(window.location.search);
      const safeCallback = getSafeCallbackUrl(params.get("callbackUrl"));
      const target =
        safeCallback && isCallbackAllowedForRole(safeCallback, role)
          ? safeCallback
          : roleHome;

      window.location.replace(target);
    } catch (err) {
      console.error("Login error:", err);
      isSubmittingRef.current = false;
      setError("Terjadi kesalahan jaringan saat mencoba masuk.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F6F2] font-sans">
      <div className="min-h-[min(100dvh,860px)] w-full flex items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="w-full max-w-md lg:max-w-5xl bg-white rounded-2xl lg:rounded-3xl border border-[#E5E2DA] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Panel Kiri: Identitas Ekosistem (Hanya tampil di layar desktop >= 1024px) */}
          <div className="hidden lg:flex lg:col-span-5 bg-linear-to-br from-[#143628] via-[#0e271d] to-[#0a1d15] text-white p-8 xl:p-10 flex-col gap-6 relative overflow-hidden">
            <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#C68B2C]/12 blur-3xl pointer-events-none" />
            <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-white/5 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-5">
              <Link href="/" className="inline-flex items-center gap-2">
                <span className="font-serif text-2xl font-bold tracking-tight text-white">AgriApp</span>
              </Link>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold tracking-wide text-[#E2B563]">
                  Jaringan Rantai Pasok Pangan Terpadu
                </p>
                <h2 className="font-serif text-2xl xl:text-3xl font-bold text-white leading-tight text-balance">
                  Masuk ke ruang kerja rantai pasok
                </h2>
                <p className="text-stone-200/80 text-xs xl:text-sm leading-relaxed">
                  Integrasi langsung komoditas pertanian segar antara Petani Pemasok, Toko Hub, dan Restoran dengan transparansi stok serta efisiensi harga pangan.
                </p>
              </div>
            </div>

            {/* Pilar Peran Ekosistem */}
            <div className="relative z-10 space-y-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-white">Petani &amp; Toko Hub</p>
                <p className="text-xs text-stone-300 mt-0.5">Kelola panen, verifikasi mutu, dan distribusi stok bahan segar.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-white">Restoran &amp; Pembeli Makanan</p>
                <p className="text-xs text-stone-300 mt-0.5">Restoran kelola menu &amp; bahan baku; Pembeli pesan hidangan langsung dari etalase restoran.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-white">Administrator Platform</p>
                <p className="text-xs text-stone-300 mt-0.5">Awasi pengguna, transaksi, harga acuan pangan, dan keamanan sistem.</p>
              </div>
            </div>

            <div className="relative z-10 mt-auto pt-4 border-t border-white/10 text-xs text-stone-300/70 flex justify-between items-center gap-3">
              <span>&copy; {new Date().getFullYear()} AgriApp Indonesia</span>
              <Link href="/menu" className="text-xs text-[#E2B563] hover:underline font-medium whitespace-nowrap">
                Lihat Etalase Restoran →
              </Link>
            </div>
          </div>

          {/* Sisi Kanan: Form Login */}
          <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-8 lg:p-10">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-1">
                <div className="flex items-center justify-between lg:hidden mb-2">
                  <Link href="/" className="font-serif text-lg font-bold text-[#143628] tracking-tight">
                    AgriApp
                  </Link>
                  <Link href="/" className="text-xs font-semibold text-stone-500 hover:text-[#143628] transition">
                    ← Beranda
                  </Link>
                </div>
                <h1 className="font-serif text-2xl font-bold text-[#1C1F1D] tracking-tight">Masuk ke AgriApp</h1>
                <p className="text-xs sm:text-sm text-stone-500">Platform rantai pasok pangan digital</p>
              </div>

          {error && (
            <div className="bg-rose-50 text-rose-700 p-3.5 rounded-xl text-xs border border-rose-200 flex items-center gap-2">
              <svg className="w-4 h-4 text-rose-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Username
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                spellCheck={false}
                maxLength={64}
                required
                placeholder="cth: padangsari12"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                disabled={loading}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  placeholder="Masukkan kata sandi akun Anda"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-stone-300 rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-1 cursor-pointer transition"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {showPassword ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#143628] text-white font-semibold py-2.5 px-4 rounded-xl hover:bg-[#0e271d] transition-colors shadow-2xs disabled:opacity-50 cursor-pointer text-sm mt-2"
            >
              {loading ? "Memproses Masuk..." : "Masuk"}
            </button>
          </form>

          <div className="pt-3 text-center text-xs sm:text-sm text-stone-600 border-t border-stone-100">
            Belum punya akun?{" "}
            <Link href="/register" className="text-[#143628] font-semibold hover:underline">
              Daftar di sini
            </Link>
          </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
