import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 min-h-[100dvh] flex flex-col items-center justify-center px-6 py-16 text-center bg-[#F4F5F7] text-[#111827]">
      <div className="max-w-md w-full flex flex-col items-center gap-4">
        <span className="t-mono font-mono-jb uppercase px-2.5 py-1 rounded bg-zinc-900 text-white">
          404 · Card Not Found
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">
          Kartu tidak ditemukan atau belum dipublikasikan
        </h1>
        <p className="text-sm text-zinc-600 leading-relaxed">
          Periksa kembali tautan yang Anda buka, atau buat kartu identitas
          digital 3D Anda sendiri di Cardén.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <Link
            href="/"
            className="min-h-[44px] px-5 rounded-lg bg-zinc-950 text-white text-sm font-medium inline-flex items-center justify-center hover:bg-zinc-800 transition"
          >
            Kembali ke Beranda
          </Link>
          <Link
            href="/register"
            className="min-h-[44px] px-5 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-sm font-medium inline-flex items-center justify-center hover:bg-zinc-50 transition"
          >
            Buat Kartu
          </Link>
        </div>
      </div>
    </main>
  );
}
