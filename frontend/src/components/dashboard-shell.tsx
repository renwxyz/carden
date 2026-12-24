"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

interface DashboardShellProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Kartu Saya", shortLabel: "Kartu", icon: "cards" as const },
  { href: "/dashboard/pass", label: "Pass", shortLabel: "Pass", icon: "pass" as const },
  { href: "/dashboard/billing", label: "Langganan", shortLabel: "Paket", icon: "billing" as const },
  { href: "/dashboard/settings", label: "Pengaturan", shortLabel: "Akun", icon: "settings" as const },
];

function NavIcon({
  name,
  active,
}: {
  name: "cards" | "pass" | "billing" | "settings";
  active: boolean;
}) {
  const strokeWidth = active ? 2 : 1.5;
  switch (name) {
    case "cards":
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="3" width="16" height="18" rx="3" />
          <circle cx="12" cy="10" r="2.5" />
          <path d="M8.5 16.5c.8-1.4 2-2 3.5-2s2.7.6 3.5 2" />
        </svg>
      );
    case "pass":
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
          <path d="M9.5 12l1.8 1.8 3.4-3.6" />
        </svg>
      );
    case "billing":
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 10h19" />
          <path d="M6.5 15h4" />
        </svg>
      );
    case "settings":
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c1.3-3 3.9-4.5 7-4.5s5.7 1.5 7 4.5" />
        </svg>
      );
  }
}

export function DashboardShell({
  children,
  title,
  subtitle,
  action,
}: DashboardShellProps) {
  const { me, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) {
      router.replace("/login");
    } else if (me.user.role === "admin") {
      router.replace("/admin");
    }
  }, [loading, me, router]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F5F7] text-zinc-600 text-sm">
        Memuat sesi Cardén...
      </div>
    );
  }

  if (!me || me.user.role === "admin") {
    return null;
  }

  const isPremium = me.entitlement.plan_tier === "premium";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F5F7] text-[#111827]">
      {/* Compact Top Bar (Mobile-First) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="text-base font-semibold tracking-tight text-zinc-950"
            >
              Cardén
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden sm:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard" ||
                      pathname.startsWith("/dashboard/analytics")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? "bg-zinc-950 text-white"
                        : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`t-mono font-mono-jb uppercase px-2 py-1 rounded-md border ${
                isPremium
                  ? "bg-pink-50 text-pink-800 border-pink-200"
                  : "bg-zinc-100 text-zinc-700 border-zinc-200"
              }`}
            >
              {me.entitlement.plan_name}
            </span>

            <span className="hidden md:inline text-xs text-zinc-600 truncate max-w-[160px]">
              {me.user.full_name}
            </span>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with extra bottom clearance on mobile for Bottom Tab Bar */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-28 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 pb-5 sm:pb-6 border-b border-zinc-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">{subtitle}</p>
            )}
          </div>
          {action && <div className="w-full sm:w-auto shrink-0">{action}</div>}
        </div>

        <div className="mt-5 sm:mt-6">{children}</div>
      </main>

      {/* Mobile-First Fixed Bottom Navigation Bar (Thumb Zone) */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-4 h-16 max-w-md mx-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard" ||
                  pathname.startsWith("/dashboard/analytics")
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <NavIcon name={item.icon} active={active} />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
