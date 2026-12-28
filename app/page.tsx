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

  // Jika belum login, tampilkan Landing Page Publik dengan Desain Editorial Warm & Profesional
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#1C1F1D] flex flex-col font-sans scroll-smooth">
      {/* Notice Banner */}
      <div className="bg-[#1C1F1D] text-amber-200 px-4 py-2 text-center text-xs font-medium">
        <strong>Pemberitahuan Uji Coba Sistem:</strong> Seluruh data pada platform ini bersifat simulasi rantai pasok pangan.
      </div>

      {/* Navbar Sticky */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-[#E5E2DA]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xl font-black text-[#143628] tracking-tight">AgriApp</span>
            <span className="hidden sm:inline-block text-[11px] bg-[#143628]/5 text-[#143628] font-semibold px-3 py-1 rounded-full border border-[#143628]/15">
              B2B Farm-to-Table Hub
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-stone-600">
            <a href="#cara-kerja" className="hover:text-[#143628] transition-colors">Cara Kerja</a>
            <a href="#keunggulan" className="hover:text-[#143628] transition-colors">Keunggulan Ekosistem</a>
            <Link href="/menu" className="hover:text-[#143628] transition-colors font-semibold text-[#143628]">
              Etalase Restoran
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-xs sm:text-sm font-semibold text-stone-700 hover:text-stone-900 px-4 py-2 rounded-xl transition"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="text-xs sm:text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-4 py-2.5 rounded-xl transition shadow-sm"
            >
              Daftar Sekarang
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section (Split 2-Column with Editorial Visual) */}
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#143628]/8 text-[#143628] border border-[#143628]/20">
                <span>Rantai Pasok Pangan Terverifikasi</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1] text-[#1C1F1D]">
                Bahan Baku Segar, <br className="hidden sm:inline" />
                <span className="text-[#143628]">Langsung dari Petani.</span>
              </h1>

              <p className="text-base sm:text-lg text-stone-600 max-w-xl leading-relaxed">
                Menghubungkan Petani Pemasok, Toko Hub kurasi mutu, dan Dapur Restoran dalam satu ekosistem B2B transparan, bebas tengkulak, dan berstandar harga acuan pemerintah.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link
                  href="/register"
                  className="px-6 py-3.5 bg-[#143628] hover:bg-[#0e271d] text-white font-bold rounded-xl transition text-center shadow-md text-sm"
                >
                  Daftar &amp; Mulai Sekarang
                </Link>
                <Link
                  href="/menu"
                  className="px-6 py-3.5 bg-white hover:bg-stone-100 text-[#143628] font-bold border border-stone-300 rounded-xl transition text-center text-sm"
                >
                  Jelajahi Etalase Restoran →
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-stone-300/60">
                <div>
                  <p className="text-2xl font-black text-[#143628]">100%</p>
                  <p className="text-xs text-stone-500 mt-0.5">Asal Petani Transparan</p>
                </div>
                <div>
                  <p className="text-2xl font-black text-[#143628]">Bapanas</p>
                  <p className="text-xs text-stone-500 mt-0.5">Acuan Harga Pemerintah</p>
                </div>
                <div>
                  <p className="text-2xl font-black text-[#143628]">Real-Time</p>
                  <p className="text-xs text-stone-500 mt-0.5">Kurasi Mutu &amp; Stok</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 relative">
              <div className="relative h-96 lg:h-[480px] w-full rounded-3xl overflow-hidden shadow-xl border border-stone-200 bg-stone-200">
                <Image
                  src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=1000"
                  alt="Hasil panen segar pertanian"
                  fill
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  className="object-cover"
                  priority
                  unoptimized
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex flex-col justify-end p-6 text-white">
                  <span className="text-xs uppercase tracking-widest text-emerald-300 font-bold">Kualitas Terjamin</span>
                  <p className="text-lg font-bold">Pasokan Sayur &amp; Komoditas Segar Harian</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cara Kerja Ekosistem (Full-width Dark Forest Contrast Band) */}
        <section id="cara-kerja" className="bg-[#143628] text-white py-20 px-6">
          <div className="max-w-7xl mx-auto space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full">
                Alur Terpadu
              </span>
              <h2 className="text-3xl font-black tracking-tight">
                Cara Kerja Ekosistem AgriApp
              </h2>
              <p className="text-stone-200 text-sm">
                Tiga pilar peran yang saling bersinergi untuk menjaga kualitas bahan baku dan keadilan harga dari hulu ke hilir.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white/5 border border-white/10 p-8 rounded-2xl backdrop-blur-sm space-y-4">
                <span className="text-3xl font-black text-amber-400">01</span>
                <h3 className="text-lg font-bold">Petani Unggah Panen</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Petani mendaftarkan komoditas segar dengan foto panen real-time, jumlah stok, modal tani, dan perbandingan harga acuan pemerintah.
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 p-8 rounded-2xl backdrop-blur-sm space-y-4">
                <span className="text-3xl font-black text-amber-400">02</span>
                <h3 className="text-lg font-bold">Toko Hub Kurasi Mutu</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Toko Hub memeriksa kualitas hasil panen, membeli putus stok petani, dan menampilkannya di etalase grosir terstandar.
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 p-8 rounded-2xl backdrop-blur-sm space-y-4">
                <span className="text-3xl font-black text-amber-400">03</span>
                <h3 className="text-lg font-bold">Restoran Pesan &amp; Terima</h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Restoran memesan bahan baku langsung, mengelola HPP menu dapur, dan menerima pengiriman terjadwal dengan surat jalan digital.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Keunggulan & Etalase Callout */}
        <section id="keunggulan" className="max-w-7xl mx-auto px-6 py-20 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#143628]">
              Teknologi &amp; Transparansi
            </span>
            <h2 className="text-3xl font-black tracking-tight text-[#1C1F1D]">
              Dirancang untuk Efisiensi Dapur &amp; Kesejahteraan Tani
            </h2>
            <p className="text-stone-600 text-sm">
              Fitur lengkap yang mendampingi setiap transaksi dari kebun hingga meja penyajian.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-2">
              <h3 className="font-bold text-[#143628]">Harga Acuan Bapanas</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Pemantauan deviasi harga otomatis terhadap standar pemerintah untuk melindungi stabilitas pasar.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-2">
              <h3 className="font-bold text-[#143628]">Kalkulator HPP Menu</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Restoran dapat menghitung modal per porsi menu berdasarkan bahan baku yang dibeli dari Hub.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-2">
              <h3 className="font-bold text-[#143628]">Ruang Negosiasi</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Komunikasi tawar-menawar langsung antara penjual dan pembeli tanpa perantara tengkulak.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-xs space-y-2">
              <h3 className="font-bold text-[#143628]">Etalase Publik Restoran</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Setiap restoran memiliki etalase menu digital yang dapat dibagikan kepada pelanggan umum.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-stone-200 py-8 px-6 text-center text-xs text-stone-500">
        <p>© 2026 AgriApp Indonesia · Platform Rantai Pasok Pangan Terpadu</p>
      </footer>
    </div>
  );
}
