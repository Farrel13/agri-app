"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  isValidEmail,
  isValidPhone,
  isValidPostalCode,
  isValidUsername,
} from "@/lib/security-validators";
import { INDONESIA_PROVINCES } from "@/lib/indonesia-provinces";

export default function RegisterPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    username: "",
    password: "",
    role: "PETANI",
    adminCode: "",
    phoneNumber: "",
    street: "",
    city: "",
    province: "",
    postalCode: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [regTicket, setRegTicket] = useState<string>("");
  const [faxNumber, setFaxNumber] = useState<string>(""); // Honeypot field
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Ambil ephemeral registration ticket bertanda tangan saat form pertama kali dimuat
  const loadTicket = () => {
    fetch("/api/register")
      .then((res) => res.json())
      .then((data) => {
        if (data?.ticket) setRegTicket(data.ticket);
      })
      .catch((err) => console.error("Gagal mengambil tiket pendaftaran:", err));
  };

  useEffect(() => {
    loadTicket();
  }, []);

  // Kriteria password
  const hasMinLen = formData.password.length >= 8;
  const hasUpper = /[A-Z]/.test(formData.password);
  const hasLower = /[a-z]/.test(formData.password);
  const hasNumber = /\d/.test(formData.password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(formData.password);
  const isPasswordStrong = hasMinLen && hasUpper && hasLower && hasNumber && hasSpecial;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!formData.name.trim() || !formData.username.trim() || !formData.email.trim()) {
      setError("Nama lengkap, username, dan email wajib diisi.");
      return;
    }

    if (!isValidUsername(formData.username.trim())) {
      setError("Username harus 3-32 karakter (hanya huruf, angka, titik, garis bawah, atau tanda hubung).");
      return;
    }

    if (!isValidEmail(formData.email.trim().toLowerCase())) {
      setError("Format alamat email tidak valid.");
      return;
    }

    if (formData.role === "ADMIN" && !formData.adminCode.trim()) {
      setError("Kode Otorisasi Admin wajib diisi untuk mendaftarkan akun Administrator.");
      return;
    }

    if (!isPasswordStrong) {
      setError("Pastikan password memenuhi semua kriteria keamanan.");
      return;
    }

    if (
      !formData.street.trim() ||
      !formData.city.trim() ||
      !formData.province.trim() ||
      !formData.phoneNumber.trim()
    ) {
      setError("Mohon lengkapi alamat operasional (termasuk provinsi) dan nomor telepon aktif.");
      return;
    }

    if (!isValidPhone(formData.phoneNumber.trim())) {
      setError("Format nomor WhatsApp / HP tidak valid (8-20 digit).");
      return;
    }

    if (formData.postalCode.trim() && !isValidPostalCode(formData.postalCode.trim())) {
      setError("Kode pos harus berupa 4-10 digit angka.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          faxNumber,
          regTicket,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        router.push("/login?registered=true");
      } else {
        setError(data.message || "Gagal mendaftar. Silakan periksa kembali data Anda.");
        if (data.message && data.message.includes("tiket")) {
          loadTicket();
        }
      }
    } catch {
      setError("Terjadi kesalahan koneksi pada server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F6F2] font-sans">
      <div className="min-h-[min(100dvh,860px)] w-full flex items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="w-full max-w-2xl lg:max-w-6xl bg-white rounded-2xl lg:rounded-3xl border border-[#E5E2DA] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Panel Kiri: Identitas Ekosistem (Sepasang dengan /login, hanya di desktop >= 1024px) */}
          <aside className="hidden lg:flex lg:col-span-4 bg-linear-to-br from-[#143628] via-[#0e271d] to-[#0a1d15] text-white p-8 xl:p-10 flex-col gap-6 relative overflow-hidden">
            <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#C68B2C]/12 blur-3xl pointer-events-none" />
            <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-white/5 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-5">
              <Link href="/" className="inline-flex items-center gap-2">
                <span className="font-serif text-2xl font-bold tracking-tight text-white">AgriApp</span>
              </Link>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold tracking-wide text-[#E2B563]">
                  Bergabung di Ekosistem Pangan
                </p>
                <h2 className="font-serif text-2xl xl:text-3xl font-bold text-white leading-tight text-balance">
                  Satu akun untuk rantai pasok pangan yang transparan
                </h2>
                <p className="text-stone-200/80 text-xs xl:text-sm leading-relaxed">
                  Pilih peran Anda sebagai Petani Pemasok, Toko Hub kurasi mutu, Restoran mitra, atau Pembeli Makanan.
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-[#E2B563]">01 · Transparansi Harga</p>
                <p className="text-xs text-stone-300 mt-0.5">Terhubung langsung dengan acuan harga BPS &amp; Bapanas.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-[#E2B563]">02 · Negosiasi Langsung</p>
                <p className="text-xs text-stone-300 mt-0.5">Tawar-menawar langsung antara penjual dan pembeli tanpa perantara.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-xs font-bold text-[#E2B563]">03 · Pembukuan Otomatis</p>
                <p className="text-xs text-stone-300 mt-0.5">Pantau arus kas, HPP menu, dan laba bersih setiap periode.</p>
              </div>
            </div>

            <div className="relative z-10 mt-auto pt-4 border-t border-white/10 text-xs text-stone-300/70 flex flex-col gap-2">
              <Link href="/login" className="text-xs text-[#E2B563] hover:underline font-medium">
                Sudah punya akun? Masuk →
              </Link>
              <span>&copy; {new Date().getFullYear()} AgriApp Indonesia</span>
            </div>
          </aside>

          {/* Panel Kanan: Formulir Pendaftaran */}
          <div className="lg:col-span-8 p-6 sm:p-8 lg:p-10 space-y-6">
            {/* Judul & Subjudul */}
            <div className="border-b border-stone-100 pb-4">
              <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143628] hover:text-[#0e271d] mb-2">
                ← Kembali ke Beranda
              </Link>
              <h1 className="font-serif text-2xl font-bold text-[#1C1F1D] tracking-tight">Daftar Akun AgriApp</h1>
              <p className="text-xs sm:text-sm text-stone-500 mt-1">
                Buat akun untuk mengakses ekosistem rantai pasok.
              </p>
            </div>

          {error && (
            <div className="bg-rose-50 text-rose-700 p-3.5 rounded-xl text-xs border border-rose-200 flex items-center gap-2">
              <svg className="w-4 h-4 text-rose-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Honeypot Field (Anti-Bot) */}
            <div
              aria-hidden="true"
              className="absolute left-[-9999px] top-[-9999px] opacity-0 pointer-events-none select-none"
              tabIndex={-1}
            >
              <label htmlFor="hp_fax_number">Nomor Fax Kantor</label>
              <input
                id="hp_fax_number"
                type="text"
                name="faxNumber"
                tabIndex={-1}
                autoComplete="off"
                value={faxNumber}
                onChange={(e) => setFaxNumber(e.target.value)}
              />
            </div>

            {/* Kelompok 1 — Identitas & Peran */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#143628] text-white text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-sm font-bold text-stone-900">Identitas &amp; Peran Akun</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Nama Lengkap / Usaha
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    autoComplete="name"
                    placeholder="contoh: Restoran Padang Sari"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    pattern="[a-zA-Z0-9_.\-]{3,32}"
                    autoComplete="username"
                    spellCheck={false}
                    placeholder="contoh: padangsari12"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    autoComplete="email"
                    placeholder="nama@domain.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Nomor WhatsApp / HP
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    autoComplete="tel"
                    placeholder="081234567890"
                    value={formData.phoneNumber}
                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-2">
                  Peran Akun
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {[
                    {
                      value: "PETANI",
                      title: "Petani",
                      desc: "Unggah hasil panen & pantau omzet kebun",
                    },
                    {
                      value: "HUB",
                      title: "Toko Hub",
                      desc: "Verifikasi mutu panen & kelola etalase",
                    },
                    {
                      value: "RESTAURANT",
                      title: "Restoran",
                      desc: "Belanja bahan segar & kelola menu dapur",
                    },
                    {
                      value: "PEMBELI",
                      title: "Pembeli Restoran",
                      desc: "Lihat etalase & pesan makanan di restoran",
                    },
                    {
                      value: "ADMIN",
                      title: "Admin",
                      desc: "Kelola pengguna, transaksi & sistem platform",
                    },
                  ].map((opt) => {
                    const selected = formData.role === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormData({ ...formData, role: opt.value })}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                          selected
                            ? "bg-[#EBF1EC] border-[#143628] ring-1 ring-[#143628]"
                            : "bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold ${selected ? "text-[#143628]" : "text-stone-900"}`}>
                            {opt.title}
                          </span>
                          <span
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              selected ? "border-[#143628] bg-[#143628]" : "border-stone-300"
                            }`}
                          >
                            {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 mt-1 leading-snug">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-stone-500 mt-1.5">
                  Pilih peran akun Anda dalam ekosistem AgriApp &amp; Restoran.
                </p>

                {formData.role === "ADMIN" && (
                  <div className="mt-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <label
                      htmlFor="admin-register-code"
                      className="block text-xs font-bold text-amber-900"
                    >
                      Kode Otorisasi Admin <span className="text-rose-700">*</span>
                    </label>
                    <input
                      id="admin-register-code"
                      type="password"
                      required
                      maxLength={128}
                      autoComplete="off"
                      placeholder="Masukkan kode rahasia ADMIN_REGISTER_SECRET"
                      value={formData.adminCode}
                      onChange={(e) => setFormData({ ...formData, adminCode: e.target.value })}
                      className="w-full border border-amber-300 bg-white rounded-xl px-3 py-2 text-xs text-stone-900 outline-none focus:border-[#143628]"
                    />
                    <p className="text-[11px] text-amber-900">
                      Perlindungan Anti-Privilege Escalation (OWASP A01): pendaftaran Administrator memerlukan kode otorisasi server.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Kelompok 2 — Alamat Operasional */}
            <div className="pt-5 border-t border-stone-200 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#143628] text-white text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-sm font-bold text-stone-900">
                  {formData.role === "PEMBELI"
                    ? "Alamat Pengantaran"
                    : formData.role === "ADMIN"
                    ? "Alamat Kantor / Operasional"
                    : "Alamat Operasional"}
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Alamat Jalan, Gedung / RT RW
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  placeholder="Jl. Melati No. 45 RT 02/RW 05, Kelurahan Cibinong"
                  value={formData.street}
                  onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                  className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">Kota / Kab</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="cth: Bogor"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">Provinsi</label>
                  <select
                    required
                    value={formData.province}
                    onChange={(e) => setFormData({ ...formData, province: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 bg-white outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  >
                    <option value="" disabled>
                      Pilih Provinsi...
                    </option>
                    {INDONESIA_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">Kode Pos</label>
                  <input
                    type="text"
                    maxLength={10}
                    pattern="[0-9]{4,10}"
                    placeholder="cth: 16911"
                    value={formData.postalCode}
                    onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                  />
                </div>
              </div>
            </div>

            {/* Kelompok 3 — Keamanan */}
            <div className="pt-5 border-t border-stone-200 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#143628] text-white text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <h2 className="text-sm font-bold text-stone-900">Keamanan Akun</h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Kata Sandi (Password)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full border border-stone-300 rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15 transition"
                    placeholder="Minimal 8 karakter kombinasi huruf besar, kecil, angka, simbol"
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

                {formData.password.length > 0 && (
                  <div className="mt-2.5 p-3 bg-[#F7F6F2] rounded-xl border border-[#E5E2DA] text-xs space-y-1.5">
                    <p className="font-semibold text-stone-700">Syarat Minimal Karakter:</p>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      <div className={`flex items-center gap-1.5 ${hasMinLen ? "text-[#143628] font-bold" : "text-stone-400"}`}>
                        <span>{hasMinLen ? "✓" : "○"}</span> Minimal 8 karakter
                      </div>
                      <div className={`flex items-center gap-1.5 ${hasUpper ? "text-[#143628] font-bold" : "text-stone-400"}`}>
                        <span>{hasUpper ? "✓" : "○"}</span> Huruf besar (A-Z)
                      </div>
                      <div className={`flex items-center gap-1.5 ${hasLower ? "text-[#143628] font-bold" : "text-stone-400"}`}>
                        <span>{hasLower ? "✓" : "○"}</span> Huruf kecil (a-z)
                      </div>
                      <div className={`flex items-center gap-1.5 ${hasNumber ? "text-[#143628] font-bold" : "text-stone-400"}`}>
                        <span>{hasNumber ? "✓" : "○"}</span> Angka (0-9)
                      </div>
                      <div className={`flex items-center gap-1.5 ${hasSpecial ? "text-[#143628] font-bold" : "text-stone-400"} col-span-2`}>
                        <span>{hasSpecial ? "✓" : "○"}</span> Simbol khusus (@, #, $, %, dll)
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#143628] text-white font-semibold py-3 px-4 rounded-xl hover:bg-[#0e271d] transition-colors shadow-2xs disabled:opacity-50 cursor-pointer text-sm mt-4"
            >
              {loading ? "Sedang Mendaftarkan..." : "Daftar Akun Baru"}
            </button>
          </form>

          <div className="pt-3 text-center text-xs sm:text-sm text-stone-600 border-t border-stone-100">
            Sudah memiliki akun?{" "}
            <Link href="/login" className="text-[#143628] font-semibold hover:underline">
              Masuk di sini
            </Link>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
