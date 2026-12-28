import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  // Jika sudah login, langsung alihkan ke dashboard role masing-masing
  if (session) {
    const role = session.user?.role;
    if (role === "PETANI") redirect("/petani");
    if (role === "HUB") redirect("/hub");
    if (role === "RESTAURANT") redirect("/restoran");
    if (role === "PEMBELI") redirect("/menu");
    if (role === "ADMIN") redirect("/admin");
  }

  // Landing Page Publik — Editorial Warm Farm-to-Table
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#1C1F1D] flex flex-col font-sans scroll-smooth">
      {/* Notice Banner Halus */}
      <div className="bg-[#1C1F1D] text-stone-200 px-4 py-2 text-center text-xs">
        <span className="font-semibold text-[#E2B563]">Masa Uji Coba Sistem</span>
        <span className="mx-2 text-stone-500">·</span>
        <span>Seluruh data pada aplikasi ini bersifat simulasi pengujian rantai pasok, mohon tidak menggunakan data identitas asli.</span>
      </div>

      {/* Navbar Sticky 3-Zona Bersih */}
      <header className="sticky top-0 z-50 bg-[#F7F6F2]/92 backdrop-blur-md border-b border-[#E5E2DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <Link
            href="/"
            className="font-serif text-xl font-bold text-[#143628] tracking-tight whitespace-nowrap shrink-0"
          >
            AgriApp
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a
              href="#cara-kerja"
              className="hover:text-[#143628] transition-colors whitespace-nowrap shrink-0"
            >
              Cara Kerja
            </a>
            <a
              href="#keunggulan"
              className="hover:text-[#143628] transition-colors whitespace-nowrap shrink-0"
            >
              Keunggulan
            </a>
            <Link
              href="/menu"
              className="hover:text-[#143628] transition-colors whitespace-nowrap shrink-0"
            >
              Etalase Restoran
            </Link>
            <Link
              href="/login"
              className="hover:text-[#143628] transition-colors whitespace-nowrap shrink-0"
            >
              Masuk
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/login"
              className="md:hidden text-xs font-semibold text-stone-700 hover:text-[#143628] px-2.5 py-2 transition whitespace-nowrap"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="text-xs sm:text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl transition shadow-2xs whitespace-nowrap shrink-0"
            >
              Daftar Sekarang
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section — Split 2 Kolom Editorial */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-5 sm:space-y-6">
              <p className="text-xs font-semibold tracking-wide text-[#9A6A1B]">
                Ekosistem Rantai Pasok Pangan Terverifikasi · Hulu ke Hilir
              </p>

              <h1 className="font-serif text-3xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-[#1C1F1D] text-balance">
                Bahan Baku Segar,{" "}
                <span className="text-[#143628]">Langsung dari Petani.</span>
              </h1>

              <p className="text-base sm:text-lg text-stone-600 max-w-xl leading-relaxed">
                Platform B2B pangan yang menghubungkan Petani Pemasok, Toko Hub kurasi mutu, dan Dapur Restoran dalam satu alur transparan berstandar harga acuan pemerintah.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href="/register"
                  className="px-6 py-3.5 bg-[#143628] hover:bg-[#0e271d] text-white font-semibold rounded-xl transition text-center shadow-sm text-sm whitespace-nowrap"
                >
                  Daftar &amp; Mulai Sekarang
                </Link>
                <Link
                  href="/menu"
                  className="px-6 py-3.5 bg-white hover:bg-[#EFECE4] text-[#143628] font-semibold border border-[#D9D4C8] rounded-xl transition text-center text-sm whitespace-nowrap"
                >
                  Lihat Etalase Restoran
                </Link>
              </div>

              {/* Pilar Nilai Tanpa Kotak Berat */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 mt-2 border-t border-[#E5E2DA]">
                <div>
                  <p className="font-serif text-xl font-bold text-[#143628]">100% Transparan</p>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                    Harga asal petani tercatat jelas hingga ke etalase dapur.
                  </p>
                </div>
                <div>
                  <p className="font-serif text-xl font-bold text-[#143628]">Acuan Bapanas</p>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                    Pemantauan deviasi harga otomatis berbasis standar resmi.
                  </p>
                </div>
                <div>
                  <p className="font-serif text-xl font-bold text-[#143628]">Kurasi Mutu</p>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                    Verifikasi stok dan kesegaran harian oleh Toko Hub mitra.
                  </p>
                </div>
              </div>
            </div>

            {/* Kolom Visual Foto Lokal */}
            <div className="lg:col-span-5 relative min-h-[260px] sm:min-h-[340px] lg:min-h-[480px]">
              <div className="relative h-full w-full rounded-3xl overflow-hidden border border-[#E5E2DA] bg-[#EAE6DC] shadow-sm">
                <Image
                  src="/images/hero-harvest.jpg"
                  alt="Hasil panen sayuran segar lokal dalam keranjang anyaman bambu"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                  priority
                  unoptimized
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D231A]/80 via-[#0D231A]/20 to-transparent flex flex-col justify-end p-5 sm:p-6 text-white">
                  <p className="text-xs font-medium text-[#E2B563]">
                    Pasokan Harian Terverifikasi
                  </p>
                  <p className="font-serif text-lg sm:text-xl font-semibold leading-snug mt-0.5">
                    Komoditas Kebun Segar Siap Masuk Dapur Restoran
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cara Kerja Ekosistem — Kontras Gelap Forest Penuh */}
        <section id="cara-kerja" className="bg-[#143628] text-white py-14 sm:py-20 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto space-y-10 sm:space-y-12">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold tracking-wide text-[#E2B563]">
                Alur Terpadu Ekosistem
              </p>
              <h2 className="font-serif text-2xl sm:text-4xl font-bold tracking-tight text-balance">
                Cara Kerja Ekosistem AgriApp
              </h2>
              <p className="text-stone-300 text-sm sm:text-base leading-relaxed">
                Tiga peran utama yang saling terhubung untuk menjaga kualitas bahan baku, kestabilan harga, dan ketepatan pasokan harian.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              <div className="bg-white/[0.05] border border-white/12 p-5 sm:p-7 rounded-2xl space-y-3">
                <span className="font-serif text-3xl font-bold text-[#E2B563] block">01</span>
                <h3 className="text-lg font-bold text-white">Petani Unggah Panen</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Petani mendaftarkan komoditas segar lengkap dengan foto panen aktual, stok kebun, modal tani, serta perbandingan harga acuan BPS/Bapanas.
                </p>
              </div>

              <div className="bg-white/[0.05] border border-white/12 p-5 sm:p-7 rounded-2xl space-y-3">
                <span className="font-serif text-3xl font-bold text-[#E2B563] block">02</span>
                <h3 className="text-lg font-bold text-white">Toko Hub Kurasi Mutu</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Toko Hub memeriksa mutu hasil panen, bernegosiasi atau membeli putus stok petani, dan menampilkannya di etalase grosir terstandar.
                </p>
              </div>

              <div className="bg-white/[0.05] border border-white/12 p-5 sm:p-7 rounded-2xl space-y-3">
                <span className="font-serif text-3xl font-bold text-[#E2B563] block">03</span>
                <h3 className="text-lg font-bold text-white">Restoran Pesan &amp; Olah</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Restoran memesan bahan lintas Hub, menghitung HPP menu dapur secara otomatis, dan menerbitkan etalase menu publik untuk pelanggan.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Keunggulan Ekosistem */}
        <section id="keunggulan" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-10 sm:space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E2DA] pb-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#9A6A1B]">
                Fitur Inti Platform
              </p>
              <h2 className="font-serif text-3xl font-bold tracking-tight text-[#1C1F1D] text-balance">
                Dirancang untuk Efisiensi Dapur dan Keadilan Harga Tani
              </h2>
            </div>
            <Link
              href="/menu"
              className="text-sm font-semibold text-[#143628] hover:underline whitespace-nowrap shrink-0"
            >
              Buka Direktori Etalase Restoran →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-[#E5E2DA] space-y-2.5">
              <p className="text-xs font-bold text-[#9A6A1B]">01</p>
              <h3 className="font-bold text-[#143628] text-base">Acuan Harga Bapanas</h3>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Deteksi otomatis deviasi harga di atas batas acuan pemerintah demi transparansi transaksi.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E5E2DA] space-y-2.5">
              <p className="text-xs font-bold text-[#9A6A1B]">02</p>
              <h3 className="font-bold text-[#143628] text-base">Ruang Negosiasi Langsung</h3>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Tawar-menawar langsung antara penjual dan pembeli dengan kesepakatan harga yang langsung menjadi pesanan resmi.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E5E2DA] space-y-2.5">
              <p className="text-xs font-bold text-[#9A6A1B]">03</p>
              <h3 className="font-bold text-[#143628] text-base">Kalkulasi HPP &amp; Laba</h3>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Pembukuan arus kas otomatis untuk Petani, Toko Hub, hingga perhitungan modal per porsi Restoran.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E5E2DA] space-y-2.5">
              <p className="text-xs font-bold text-[#9A6A1B]">04</p>
              <h3 className="font-bold text-[#143628] text-base">Etalase Menu Publik</h3>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Setiap mitra restoran memiliki halaman menu digital untuk pemesanan langsung oleh pelanggan.
              </p>
            </div>
          </div>

          {/* CTA Penutup Hangat */}
          <div className="bg-[#EBF1EC] border border-[#CFDCD2] rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#143628]">
                Siap bergabung dalam ekosistem rantai pasok pangan?
              </h3>
              <p className="text-sm text-stone-600">
                Daftar sebagai Petani, Toko Hub, Restoran, atau Pembeli Makanan hanya dalam beberapa menit.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0 w-full sm:w-auto">
              <Link
                href="/register"
                className="flex-1 sm:flex-initial text-center px-6 py-3 bg-[#143628] hover:bg-[#0e271d] text-white text-sm font-semibold rounded-xl transition whitespace-nowrap"
              >
                Buat Akun Sekarang
              </Link>
              <Link
                href="/login"
                className="flex-1 sm:flex-initial text-center px-6 py-3 bg-white hover:bg-[#F7F6F2] text-[#143628] border border-[#C5D4C9] text-sm font-semibold rounded-xl transition whitespace-nowrap"
              >
                Masuk Akun
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E5E2DA] py-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500 text-center sm:text-left">
          <p className="font-serif font-bold text-sm text-[#143628]">AgriApp</p>
          <p>© 2026 AgriApp Indonesia · Platform Rantai Pasok Pangan Terpadu</p>
          <div className="flex items-center gap-4">
            <Link href="/menu" className="hover:text-[#143628] transition">
              Etalase Restoran
            </Link>
            <Link href="/login" className="hover:text-[#143628] transition">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-[#143628] transition">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
