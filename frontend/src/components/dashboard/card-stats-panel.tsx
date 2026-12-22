"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type {
  Card,
  CardAnalyticsSummary,
  CardQuotaMeta,
  CardType,
} from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";

const RANGES = ["7d", "30d", "90d"] as const;
type StatsRange = (typeof RANGES)[number];

interface CardStatsPanelProps {
  card: Card | null;
  cardType: CardType;
  quota: CardQuotaMeta | null;
  canAddMore: boolean;
  onAddCard: () => void;
}

export function CardStatsPanel({
  card,
  cardType,
  quota,
  canAddMore,
  onAddCard,
}: CardStatsPanelProps) {
  const [range, setRange] = useState<StatsRange>("30d");
  const [state, setState] = useState<{
    key: string | null;
    summary: CardAnalyticsSummary | null;
    error: string | null;
  }>({ key: null, summary: null, error: null });

  const requestKey = card ? `${card.id}:${range}` : null;

  useEffect(() => {
    if (!card || !requestKey) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await apiRequest<CardAnalyticsSummary>(
          `/api/v1/cards/${card.id}/analytics?range=${range}`,
          { auth: true }
        );
        if (!cancelled) {
          setState({ key: requestKey, summary: res.data, error: null });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            key: requestKey,
            summary: null,
            error:
              err instanceof ApiError
                ? err.message
                : "Gagal memuat statistik kartu.",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [card, range, requestKey]);

  // Empty / Add-Card Slot State
  if (!card) {
    const isPersonal = cardType === "personal";
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 flex flex-col justify-between gap-6">
        <div>
          <span className="t-mono font-mono-jb uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-600">
            Slot {isPersonal ? "Personal" : "Business"}
          </span>
          <h2 className="mt-3 text-lg font-semibold tracking-tight text-zinc-950">
            {canAddMore
              ? `Buat ${isPersonal ? "Personal" : "Business"} Card Baru`
              : `Kuota ${isPersonal ? "Personal" : "Business"} Card Tercapai`}
          </h2>
          <p className="mt-1.5 text-xs text-zinc-600 leading-relaxed">
            {isPersonal
              ? "Personal Card (Portrait) ideal untuk bio media sosial dengan tampilan identitas depan dan Link Hub + ikon sosial di sisi belakang."
              : "Business Card (Landscape) dilengkapi Dynamic QR scannable, 3 kanal kontak langsung, dan ekspor vCard (.vcf) untuk networking."}
          </p>

          {quota && (
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5">
                <p className="t-mono font-mono-jb uppercase text-zinc-500">
                  Personal
                </p>
                <p className="mt-1 text-xl font-semibold text-zinc-950">
                  {quota.used_personal_cards}
                  <span className="text-xs font-normal text-zinc-500">
                    {" "}
                    / {quota.max_personal_cards}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5">
                <p className="t-mono font-mono-jb uppercase text-zinc-500">
                  Business
                </p>
                <p className="mt-1 text-xl font-semibold text-zinc-950">
                  {quota.used_business_cards}
                  <span className="text-xs font-normal text-zinc-500">
                    {" "}
                    / {quota.max_business_cards}
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          {canAddMore ? (
            <button
              type="button"
              onClick={onAddCard}
              className="min-h-[42px] px-5 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 transition cursor-pointer"
            >
              + Buat {isPersonal ? "Personal" : "Business"} Card
            </button>
          ) : (
            <Link
              href="/dashboard/billing"
              className="min-h-[42px] px-5 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 inline-flex items-center transition"
            >
              Upgrade Paket Premium →
            </Link>
          )}
        </div>
      </section>
    );
  }

  const loading = state.key !== requestKey;
  const summary = state.key === requestKey ? state.summary : null;
  const error = state.key === requestKey ? state.error : null;

  const totals = summary?.totals || {};
  const clicksTotal = (totals.link_click || 0) + (totals.social_click || 0);
  const contactActions = (totals.vcf_download || 0) + (totals.qr_scan || 0);

  const kpis = [
    { label: "Views", value: totals.view || 0 },
    { label: "Flips 3D", value: totals.flip || 0 },
    { label: "Klik Tautan", value: clicksTotal },
    { label: "QR / vCard", value: contactActions },
  ];

  const maxDaily = Math.max(
    1,
    ...(summary?.daily || []).map((d) => d.views + d.interactions)
  );

  const deviceEntries = Object.entries(summary?.devices || {});
  const totalDeviceHits = deviceEntries.reduce((acc, [, n]) => acc + n, 0);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 flex flex-col gap-5">
      {/* Header: Active Card Meta + Range Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
              style={{
                backgroundColor: card.theme_preset?.tokens?.swatch || "#111827",
              }}
            />
            <h2 className="text-base font-semibold text-zinc-950 truncate">
              {card.card_data.display_name || `/${card.slug}`}
            </h2>
          </div>
          <p className="text-xs font-mono-jb text-zinc-500 mt-0.5 truncate">
            /{card.slug} · {card.theme_preset?.name || "Theme"}
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/80 shrink-0">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                range === r
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-zinc-50 border border-zinc-200/75 p-3.5"
          >
            <p className="t-mono font-mono-jb uppercase text-zinc-500">
              {item.label}
            </p>
            {loading ? (
              <div className="mt-2 h-6 w-12 rounded bg-zinc-200 animate-pulse" />
            ) : (
              <p className="mt-1 text-xl font-semibold text-zinc-950">
                {item.value.toLocaleString("id-ID")}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Daily Trend Chart */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-zinc-800">
            Aktivitas Harian ({range})
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-xs bg-zinc-900" /> Views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-xs bg-indigo-500" /> Interaksi
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-32 rounded-xl bg-zinc-50 border border-zinc-100 animate-pulse" />
        ) : !summary?.daily?.length ? (
          <div className="h-32 rounded-xl bg-zinc-50 border border-dashed border-zinc-200 flex items-center justify-center text-xs text-zinc-500 px-4 text-center">
            Belum ada aktivitas tercatat dalam {range} terakhir. Bagikan kartu
            Anda untuk mulai melihat statistik!
          </div>
        ) : (
          <div className="flex items-end gap-1.5 h-32 pt-3 pb-1 overflow-x-auto">
            {summary.daily.map((pt) => {
              const viewH = Math.round((pt.views / maxDaily) * 100);
              const intH = Math.round((pt.interactions / maxDaily) * 100);
              return (
                <div
                  key={pt.date}
                  className="flex flex-col items-center gap-1 min-w-[26px] flex-1 h-full justify-end"
                  title={`${pt.date}: ${pt.views} views, ${pt.interactions} interaksi`}
                >
                  <div className="w-full max-w-[20px] flex flex-col justify-end h-full gap-0.5">
                    {pt.interactions > 0 && (
                      <div
                        className="w-full bg-indigo-500 rounded-t-xs"
                        style={{ height: `${Math.max(intH, 5)}%` }}
                      />
                    )}
                    {pt.views > 0 && (
                      <div
                        className="w-full bg-zinc-900 rounded-t-xs"
                        style={{ height: `${Math.max(viewH, 5)}%` }}
                      />
                    )}
                  </div>
                  <span className="text-[9px] font-mono-jb text-zinc-400">
                    {pt.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Devices & Referrers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-zinc-100">
        <div>
          <h3 className="text-xs font-semibold text-zinc-800 mb-2.5">
            Perangkat Pengunjung
          </h3>
          {loading ? (
            <div className="h-14 rounded-lg bg-zinc-50 animate-pulse" />
          ) : deviceEntries.length === 0 ? (
            <p className="text-xs text-zinc-400">Belum ada data perangkat.</p>
          ) : (
            <div className="space-y-2">
              {deviceEntries.map(([dev, count]) => {
                const pct =
                  totalDeviceHits > 0
                    ? Math.round((count / totalDeviceHits) * 100)
                    : 0;
                return (
                  <div key={dev}>
                    <div className="flex justify-between text-[11px] mb-0.5">
                      <span className="capitalize text-zinc-700">{dev}</span>
                      <span className="font-mono-jb text-zinc-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className="h-full bg-zinc-900 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold text-zinc-800 mb-2.5">
            Sumber Kunjungan
          </h3>
          {loading ? (
            <div className="h-14 rounded-lg bg-zinc-50 animate-pulse" />
          ) : !summary?.top_referrers?.length ? (
            <p className="text-xs text-zinc-400">
              Direct / QR scan (belum ada referrer).
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {summary.top_referrers.slice(0, 4).map((ref) => (
                <li
                  key={ref.host}
                  className="flex items-center justify-between gap-2 text-zinc-700"
                >
                  <span className="truncate font-mono-jb text-[11px]">
                    {ref.host}
                  </span>
                  <span className="font-mono-jb text-[11px] text-zinc-500 shrink-0">
                    {ref.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
