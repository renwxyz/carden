"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { AdminOverview } from "@/types/api";

function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<AdminOverview>("/api/v1/admin/overview", {
          auth: true,
        });
        if (!cancelled) {
          setOverview(res.data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat ringkasan platform."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminOverview>("/api/v1/admin/overview", {
        auth: true,
      });
      setOverview(res.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal menyegarkan data overview."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminShell
      title="Platform Overview"
      subtitle="Ringkasan real-time pengguna, kartu 3D, interaksi 30 hari terakhir, dan pendapatan langganan."
      action={
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
        >
          {loading ? "Memuat..." : "Segarkan Data"}
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl border border-zinc-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : overview ? (
        <div className="space-y-8">
          {/* Primary KPIs */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Pendapatan (Paid)"
              value={formatIDR(overview.total_revenue_idr)}
              sub="Akumulasi transaksi berstatus paid"
              tone="emerald"
            />
            <StatCard
              label="Total Pengguna"
              value={overview.total_users.toLocaleString("id-ID")}
              sub={`${overview.active_users} aktif · ${overview.suspended_users} suspended`}
              tone="indigo"
            />
            <StatCard
              label="Total Kartu 3D"
              value={overview.total_cards.toLocaleString("id-ID")}
              sub={`${overview.published_cards} dipublikasikan`}
              tone="zinc"
            />
            <StatCard
              label="Interaksi (30 Hari)"
              value={overview.events_last_30d.toLocaleString("id-ID")}
              sub="View, flip, klik tautan, QR & .vcf"
              tone="amber"
            />
          </section>

          {/* Breakdown Row */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-zinc-950">
                  Distribusi Tier Pengguna
                </h2>
                <Link
                  href="/admin/users"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  Kelola Pengguna →
                </Link>
              </div>
              <div className="space-y-4">
                <RatioBar
                  label="Premium Users"
                  count={overview.premium_users}
                  total={overview.total_users}
                  barClass="bg-pink-500"
                />
                <RatioBar
                  label="Free Users"
                  count={overview.free_users}
                  total={overview.total_users}
                  barClass="bg-zinc-800"
                />
                <RatioBar
                  label="Suspended Users"
                  count={overview.suspended_users}
                  total={overview.total_users}
                  barClass="bg-red-500"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-zinc-950">
                  Komposisi Produk Kartu
                </h2>
                <Link
                  href="/admin/cards"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  Moderasi Kartu →
                </Link>
              </div>
              <div className="space-y-4">
                <RatioBar
                  label="Personal Card (balanced-banner)"
                  count={overview.personal_cards}
                  total={overview.total_cards}
                  barClass="bg-indigo-600"
                />
                <RatioBar
                  label="Business Card (left-rail-split)"
                  count={overview.business_cards}
                  total={overview.total_cards}
                  barClass="bg-emerald-600"
                />
                <RatioBar
                  label="Kartu Terpublikasi"
                  count={overview.published_cards}
                  total={overview.total_cards}
                  barClass="bg-amber-500"
                />
              </div>
            </div>
          </section>

          {/* Quick Module Links */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <QuickCard
              href="/admin/plans"
              badge="FR-AD-06"
              title="Customizer Paket Langganan"
              desc="Atur harga IDR, durasi hari, kuota kartu Personal/Business, dan feature flags secara dinamis."
            />
            <QuickCard
              href="/admin/themes"
              badge="FR-AD-04"
              title="Manajemen Tema v1.1"
              desc="Kelola preset Default Pack & Pastel Pack, status aktif, urutan tampil, dan design tokens."
            />
            <QuickCard
              href="/admin/billing"
              badge="FR-AD-05"
              title="Monitor Langganan & Transaksi"
              desc="Pantau histori pembayaran Midtrans/Xendit/Mock serta status periode langganan aktif."
            />
          </section>
        </div>
      ) : null}
    </AdminShell>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: "emerald" | "indigo" | "zinc" | "amber";
}) {
  const accentMap = {
    emerald: "border-l-emerald-500",
    indigo: "border-l-indigo-500",
    zinc: "border-l-zinc-900",
    amber: "border-l-amber-500",
  };
  return (
    <div
      className={`rounded-2xl border border-zinc-200 border-l-4 ${accentMap[tone]} bg-white p-5`}
    >
      <div className="text-xs font-medium text-zinc-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
        {value}
      </div>
      <div className="mt-1 text-[11px] text-zinc-500">{sub}</div>
    </div>
  );
}

function RatioBar({
  label,
  count,
  total,
  barClass,
}: {
  label: string;
  count: number;
  total: number;
  barClass: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="text-zinc-700 font-medium">{label}</span>
        <span className="font-mono-jb text-zinc-500">
          {count.toLocaleString("id-ID")} ({pct}%)
        </span>
      </div>
      <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function QuickCard({
  href,
  badge,
  title,
  desc,
}: {
  href: string;
  badge: string;
  title: string;
  desc: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-zinc-200 bg-white p-5 hover:border-zinc-400 transition block"
    >
      <span className="t-mono font-mono-jb text-[10px] uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-600">
        {badge}
      </span>
      <h3 className="mt-3 text-sm font-semibold text-zinc-950 group-hover:text-indigo-700 transition">
        {title}
      </h3>
      <p className="mt-1 text-xs text-zinc-600 leading-relaxed">{desc}</p>
    </Link>
  );
}
