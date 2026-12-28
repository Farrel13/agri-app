import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-4 shadow-xs">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          404 • Tidak Ditemukan
        </span>
        <h1 className="text-xl font-extrabold text-stone-900">
          Restoran atau Halaman Tidak Ditemukan
        </h1>
        <p className="text-xs sm:text-sm text-stone-500">
          Periksa kembali alamat etalase menu restoran atau masuk ke dashboard pengelola.
        </p>
        <div className="flex gap-2 justify-center pt-1">
          <Link
            href="/"
            className="px-4 py-2 bg-[#143628] hover:bg-[#0e271d] text-white text-xs font-semibold rounded-xl transition"
          >
            Kembali ke Beranda
          </Link>
          <Link
            href="/login"
            className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-xl transition"
          >
            Masuk Pengelola
          </Link>
        </div>
      </div>
    </main>
  );
}
