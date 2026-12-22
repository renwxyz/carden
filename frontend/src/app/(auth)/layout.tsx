import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-[#F4F5F7] text-[#111827] px-4 py-8">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight text-zinc-950 hover:opacity-80 transition"
        >
          Cardén
        </Link>
        <Link
          href="/"
          className="text-xs text-zinc-600 hover:text-zinc-950 transition"
        >
          ← Beranda
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          {children}
        </div>
      </main>

      <footer className="text-center">
        <span className="t-mono font-mono-jb text-zinc-500">
          Cardén v1.1 · User-as-Tenant 3D Digital Identity
        </span>
      </footer>
    </div>
  );
}
