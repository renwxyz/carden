"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

interface AdminShellProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/users", label: "Pengguna" },
  { href: "/admin/cards", label: "Moderasi Kartu" },
  { href: "/admin/plans", label: "Paket Langganan" },
  { href: "/admin/themes", label: "Tema" },
  { href: "/admin/billing", label: "Transaksi & Sub" },
];

export function AdminShell({
  children,
  title,
  subtitle,
  action,
}: AdminShellProps) {
  const { me, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) {
      router.replace("/login");
    } else if (me.user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [loading, me, router]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F5F7] text-zinc-600 text-sm">
        Memuat sesi Admin Cardén...
      </div>
    );
  }

  if (!me || me.user.role !== "admin") {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F5F7] text-[#111827]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-base font-semibold tracking-tight text-white"
            >
              <span>Cardén</span>
              <span className="t-mono font-mono-jb uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-[10px]">
                Admin
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {ADMIN_NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? "bg-white text-zinc-950"
                        : "text-zinc-300 hover:text-white hover:bg-zinc-800"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline text-xs text-zinc-400 truncate max-w-[200px]">
              {me.user.email}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-200 hover:bg-zinc-700 transition cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Nav Strip */}
        <nav className="lg:hidden border-t border-zinc-800 px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
          {ADMIN_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  active
                    ? "bg-white text-zinc-950"
                    : "text-zinc-300 bg-zinc-900 hover:bg-zinc-800"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>

        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
