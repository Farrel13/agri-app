import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import Link from "next/link";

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

  // Jika belum login, tampilkan Landing Page Publik
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-gray-800 flex flex-col font-sans scroll-smooth">
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-center text-xs sm:text-sm font-medium">
        <strong>Perhatian (Masa Percobaan):</strong> Aplikasi ini masih dalam tahap pengujian sistem, mohon jangan gunakan data identitas asli Anda.
      </div>

      {/* Navbar sticky */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xs border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          {/* Logo & Badge */}
          <div className="flex items-center gap-2.5">
            <span className="text-lg font-bold text-[#143628] tracking-tight">AgriApp</span>
            <span className="hidden sm:inline-block text-[11px] bg-lime-50 text-[#143628] font-semibold px-2.5 py-0.5 rounded-full border border-lime-200">
              Farm-to-Table B2B
            </span>
          </div>

          {/* Navigasi kanan */}
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="text-sm font-medium text-gray-700 hover:text-gray-900 px-4 py-2 rounded-xl border border-transparent hover:border-gray-200 hover:bg-gray-50 transition"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="text-sm font-semibold bg-[#143628] hover:bg-[#0e271d] text-white px-4 py-2 rounded-xl transition shadow-2xs"
            >
              Daftar Sekarang
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-white border-b border-gray-100 px-4 py-16 sm:py-24">
          <div className="max-w-3xl mx-auto text-center">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-lime-50 text-[#143628] border border-lime-200 mb-5">
              Ekosistem Rantai Pasok Pangan Terverifikasi
            </span>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-gray-900 leading-tight tracking-tight">
              Bahan Baku Segar,<br className="hidden sm:block" /> Langsung dari Petani.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-gray-500 leading-relaxed max-w-xl mx-auto">
              Platform B2B rantai pasok pangan yang menghubungkan Petani Pemasok, Toko Hub kurasi mutu, dan Restoran dalam satu ekosistem transparan.
            </p>

            {/* CTA Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center items-center">
              <Link
                href="/register"
                className="w-full sm:w-auto px-7 py-3 bg-[#143628] hover:bg-[#0e271d] text-white font-semibold rounded-xl transition text-sm shadow-sm"
              >
                Daftar &amp; Mulai Sekarang
              </Link>
              <a
                href="#cara-kerja"
                className="w-full sm:w-auto px-7 py-3 bg-white hover:bg-gray-50 text-gray-700 font-semibold border border-gray-300 rounded-xl transition text-sm"
              >
                Pelajari Cara Kerja
              </a>
            </div>

            <div className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div className="bg-[#F8FAFC] border border-gray-200 rounded-2xl p-5">
                <h3 className="font-bold text-gray-900 text-sm">Langsung dari Petani</h3>
                <p className="mt-1.5 text-xs text-gray-500 leading-relaxed">
                  Produk pangan segar dengan foto panen real-time dan acuan harga resmi pemerintah.
                </p>
              </div>

              <div className="bg-[#F8FAFC] border border-gray-200 rounded-2xl p-5">
                <h3 className="font-bold text-gray-900 text-sm">Dikurasi oleh Hub</h3>
                <p className="mt-1.5 text-xs text-gray-500 leading-relaxed">
                  Setiap bahan melewati verifikasi mutu oleh Toko Hub terpercaya sebelum masuk etalase.
                </p>
              </div>

              <div className="bg-[#F8FAFC] border border-gray-200 rounded-2xl p-5">
                <h3 className="font-bold text-gray-900 text-sm">Pengiriman ke Dapur</h3>
                <p className="mt-1.5 text-xs text-gray-500 leading-relaxed">
                  Pesanan diproses terjadwal dengan pelacakan armada kurir dan surat jalan digital.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Cara Kerja Ekosistem */}
        <section id="cara-kerja" className="px-4 py-16 max-w-5xl mx-auto">
          <div className="scroll-reveal text-center max-w-xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-[#143628]">
              Alur Terpadu
            </span>
            <h2 className="text-2xl font-bold text-gray-900 mt-1">
              Cara Kerja Ekosistem AgriApp
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 mt-2">
              Tiga peran saling terhubung untuk menjaga kualitas bahan baku dan keadilan harga dari hulu ke hilir.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="scroll-reveal bg-white border border-gray-200 rounded-2xl p-6 space-y-3 shadow-2xs hover:shadow-md transition-shadow">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#143628] text-white text-xs font-bold">
                01
              </span>
              <h3 className="font-bold text-gray-900 text-base">Petani Unggah Panen</h3>
              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                Petani mendaftarkan komoditas segar lengkap dengan foto panen, jumlah stok, modal tani, dan perbandingan harga acuan BPS/Bapanas.
              </p>
            </div>

            <div className="scroll-reveal bg-white border border-gray-200 rounded-2xl p-6 space-y-3 shadow-2xs hover:shadow-md transition-shadow">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#143628] text-white text-xs font-bold">
                02
              </span>
              <h3 className="font-bold text-gray-900 text-base">Toko Hub Kurasi &amp; Stok</h3>
              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                Toko Hub memeriksa kualitas hasil panen petani, membeli stok panen, dan menampilkannya di etalase dengan harga grosir terstandar.
              </p>
            </div>

            <div className="scroll-reveal bg-white border border-gray-200 rounded-2xl p-6 space-y-3 shadow-2xs hover:shadow-md transition-shadow">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#143628] text-white text-xs font-bold">
                03
              </span>
              <h3 className="font-bold text-gray-900 text-base">Restoran Pesan &amp; Terima</h3>
              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                Restoran memesan bahan dari satu atau banyak Hub sekaligus, memantau pengiriman kurir, dan mengonfirmasi penerimaan barang di dapur.
              </p>
            </div>
          </div>

          <div className="scroll-reveal mt-10 text-center">
            <Link
              href="/register"
              className="inline-block px-6 py-2.5 bg-[#143628] hover:bg-[#0e271d] text-white text-sm font-semibold rounded-xl transition"
            >
              Buat Akun Ekosistem
            </Link>
          </div>
        </section>
      </main>

      {/* Footer minimal */}
      <footer className="bg-white border-t border-gray-200 py-8">
        <p className="text-xs text-gray-400 text-center">
          © 2026 AgriApp Indonesia · Platform rantai pasok pangan
        </p>
      </footer>
    </div>
  );
}
