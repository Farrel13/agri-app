import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#F7F6F2] px-4 text-center">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-xs border border-[#E5E2DA]">
        <h1 className="font-serif text-6xl font-bold text-[#143628] mb-2">404</h1>
        <h2 className="text-xl font-bold text-[#1C1F1D] mb-2">
          Halaman Tidak Ditemukan
        </h2>
        <p className="text-stone-600 mb-6 text-sm leading-relaxed">
          Alamat yang Anda tuju tidak tersedia atau telah dipindahkan.
        </p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 bg-[#143628] text-white font-semibold text-sm rounded-xl hover:bg-[#0e271d] transition-colors shadow-2xs"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}
