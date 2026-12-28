"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const baseId = useId();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const getSafeCallbackUrl = (raw: string | null): string | null => {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (
      trimmed.startsWith("/") &&
      !trimmed.startsWith("//") &&
      !trimmed.startsWith("/\\") &&
      !trimmed.startsWith("/login")
    ) {
      return trimmed;
    }
    return null;
  };

  useEffect(() => {
    if (status === "authenticated" && session) {
      const params = new URLSearchParams(window.location.search);
      const safeCallback = getSafeCallbackUrl(params.get("callbackUrl"));
      router.replace(safeCallback || "/");
    }
  }, [status, session, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Username dan kata sandi wajib diisi.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        username: username.trim(),
        password,
        redirect: false,
      });

      if (res?.error) {
        setError(
          res.error === "CredentialsSignin"
            ? "Login gagal. Periksa kembali username dan password akun Restoran Anda."
            : res.error
        );
        setLoading(false);
      } else {
        const params = new URLSearchParams(window.location.search);
        const safeCallback = getSafeCallbackUrl(params.get("callbackUrl"));
        window.location.href = safeCallback || "/";
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat mencoba masuk.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#F7F6F2] font-sans">
      <div className="min-h-[min(100dvh,860px)] w-full flex items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="w-full max-w-md lg:max-w-5xl bg-white rounded-2xl lg:rounded-3xl border border-[#E5E2DA] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Panel Kiri: Branding RestoranApp (Hanya di desktop >= 1024px) */}
          <div className="hidden lg:flex lg:col-span-5 bg-linear-to-br from-[#143628] via-[#0e271d] to-[#081711] text-white p-8 xl:p-10 flex-col gap-6 relative overflow-hidden">
            <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#C68B2C]/12 blur-3xl pointer-events-none" />
            <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-white/5 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-5">
              <Link href="/" className="inline-flex items-center gap-2">
                <span className="font-serif text-xl font-bold tracking-tight text-white">RestoranApp</span>
              </Link>

              <div className="space-y-2.5">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2B563]">
                  Dashboard Khusus Menu &amp; Keuangan Restoran
                </span>
                <h1 className="font-serif text-2xl xl:text-3xl font-semibold text-white leading-tight text-balance">
                  Kelola semua menu restoran Anda dalam satu tempat
                </h1>
                <p className="text-white/80 text-xs xl:text-sm leading-relaxed">
                  Terhubung langsung dengan akun Restoran AgriApp Anda. Tampilkan seluruh menu khusus restoran, catat pesanan kasir, hitung HPP modal per porsi, dan pantau laba bersih.
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-2.5">
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <h2 className="text-xs font-bold text-[#E2B563]">Menu Eksklusif Restoran</h2>
                <p className="text-xs text-white/80 mt-0.5">
                  Hanya menampilkan daftar menu yang dimiliki oleh restoran yang sedang masuk.
                </p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <h2 className="text-xs font-bold text-[#E2B563]">Kasir &amp; Etalase Publik</h2>
                <p className="text-xs text-white/80 mt-0.5">
                  Catat pesanan meja secara cepat dan bagikan tautan menu digital untuk pelanggan.
                </p>
              </div>
            </div>

            <p className="relative z-10 mt-auto pt-4 border-t border-white/10 text-[11px] text-white/60">
              Ekosistem AgriApp · Modul Khusus Restoran
            </p>
          </div>

          {/* Panel Kanan: Form Login */}
          <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-8 lg:p-10">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#143628]">
                    Login Restoran
                  </span>
                  <Link
                    href="/"
                    className="text-xs font-semibold text-stone-500 hover:text-[#143628] transition"
                  >
                    ← Lihat Etalase Menu
                  </Link>
                </div>
                <h2 className="font-serif text-2xl font-bold text-stone-900">
                  Masuk ke Dashboard Restoran
                </h2>
                <p className="text-xs text-stone-500">
                  Gunakan akun dengan peran <strong>Restoran</strong> dari database AgriApp (contoh: <code>resto_sedap</code>).
                </p>
              </div>

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor={`${baseId}-username`}
                className="block text-xs font-semibold text-stone-700 mb-1.5"
              >
                Username Restoran <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${baseId}-username`}
                name="username"
                type="text"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                placeholder="cth: resto_sedap"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] transition"
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-password`}
                className="block text-xs font-semibold text-stone-700 mb-1.5"
              >
                Kata Sandi <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id={`${baseId}-password`}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 pr-16 text-sm outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-semibold text-stone-600 hover:text-[#143628] cursor-pointer"
                >
                  {showPassword ? "Tutup" : "Lihat"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#143628] hover:bg-[#0e271d] text-white font-bold text-sm rounded-xl transition shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Memverifikasi..." : "Masuk ke Restoran"}
            </button>
          </form>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
