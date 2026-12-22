"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  BusinessCardData,
  CardLink,
  CardSocial,
  CardType,
  PersonalCardData,
  SubscriptionPlan,
} from "@/types/api";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  FALLBACK_THEME_PRESETS,
  resolveTheme,
  SolidCard3D,
  type SolidCard3DHandle,
} from "@/components/card-3d";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://carden.my.id"
).replace(/\/+$/, "");

const DEMO_PERSONAL_DATA: PersonalCardData = {
  avatar_url:
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
  display_name: "Nadia Kusuma",
  handle: "@nadiakusuma",
  headline: "Creative Director & Brand Strategist",
  affiliation: "Studio Karsa · Jakarta",
  status: "Open to collab",
  tags: ["Branding", "Art Direction", "Campaigns"],
  bio: "Helping boutique brands craft warm, memorable visual identities from Jakarta.",
};

const DEMO_BUSINESS_DATA: BusinessCardData = {
  avatar_url:
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
  monogram: "SK",
  display_name: "Nadia Kusuma",
  headline: "Creative Director",
  company: "Studio Karsa",
  meta_footer: "Jakarta, ID · studiokarsa.id",
  direct_channels: [
    {
      kind: "phone",
      label: "TEL",
      value: "+62 812-3456-7890",
      href: "tel:+6281234567890",
    },
    {
      kind: "email",
      label: "MAIL",
      value: "nadia@studiokarsa.id",
      href: "mailto:nadia@studiokarsa.id",
    },
    {
      kind: "web",
      label: "WEB",
      value: "studiokarsa.id",
      href: "https://studiokarsa.id",
    },
  ],
};

const DEMO_LINKS: CardLink[] = [
  {
    id: "demo-1",
    card_id: "demo",
    kind: "portfolio",
    title: "Rate Card & Portfolio 2026",
    url: "#portfolio",
    is_primary: true,
    sort_order: 0,
  },
  {
    id: "demo-2",
    card_id: "demo",
    kind: "calendar",
    title: "Book a 1-on-1 Brand Session",
    url: "#booking",
    is_primary: false,
    sort_order: 1,
  },
  {
    id: "demo-3",
    card_id: "demo",
    kind: "download",
    title: "Download Brand Kit Guide",
    url: "#guide",
    is_primary: false,
    sort_order: 2,
  },
];

const DEMO_SOCIALS: CardSocial[] = [
  { id: "s1", card_id: "demo", platform: "instagram", handle_or_url: "@nadiakusuma", sort_order: 0 },
  { id: "s2", card_id: "demo", platform: "tiktok", handle_or_url: "@nadiakusuma", sort_order: 1 },
  { id: "s3", card_id: "demo", platform: "linkedin", handle_or_url: "nadiakusuma", sort_order: 2 },
  { id: "s4", card_id: "demo", platform: "youtube", handle_or_url: "@nadiakusuma", sort_order: 3 },
  { id: "s5", card_id: "demo", platform: "email", handle_or_url: "nadia@studiokarsa.id", sort_order: 4 },
];

const ALL_THEME_SLUGS: Array<{ slug: string; premium: boolean }> = [
  { slug: "paper-light", premium: false },
  { slug: "obsidian-dark", premium: false },
  { slug: "warm-stone", premium: false },
  { slug: "strawberry-milk", premium: true },
  { slug: "matcha-butter", premium: true },
  { slug: "lavender-cloud", premium: true },
];

// Fallback matches seeded 000003_seed_plans.up.sql; live API overrides automatically on mount
const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    id: "fallback-free",
    code: "free",
    name: "Free",
    description: "Mulai identitas digital 3D Anda gratis selamanya.",
    tier: "free",
    price_idr: 0,
    duration_days: 0,
    max_personal_cards: 1,
    max_business_cards: 2,
    allow_pastel_pack: false,
    allow_theme_overrides: false,
    features: [
      "1 Personal Card (Portrait) + 2 Business Cards (Landscape)",
      "3 tema Default Pack (Paper Light, Obsidian Dark, Warm Stone)",
      "Dynamic QR Code scannable & ekspor kontak .vcf",
      "Analitik kunjungan & interaksi langsung di dashboard",
    ],
    sort_order: 1,
    is_featured: false,
    is_active: true,
  },
  {
    id: "fallback-monthly",
    code: "premium-monthly",
    name: "Premium Bulanan",
    description: "Tema pastel eksklusif, kuota kartu lebih besar, & kustom warna.",
    tier: "premium",
    price_idr: 29000,
    duration_days: 30,
    max_personal_cards: 2,
    max_business_cards: 3,
    allow_pastel_pack: true,
    allow_theme_overrides: true,
    features: [
      "2 Personal Cards + 3 Business Cards",
      "Akses penuh Pastel Pack (Strawberry, Matcha, Lavender)",
      "Kustomisasi warna aksen & CTA tervalidasi WCAG 2.2",
      "Pastel charm badge & motif permukaan eksklusif",
    ],
    sort_order: 2,
    is_featured: true,
    is_active: true,
  },
  {
    id: "fallback-yearly",
    code: "premium-yearly",
    name: "Premium Tahunan",
    description: "Hemat hampir 30% dibanding berlangganan bulanan.",
    tier: "premium",
    price_idr: 249000,
    duration_days: 365,
    max_personal_cards: 2,
    max_business_cards: 3,
    allow_pastel_pack: true,
    allow_theme_overrides: true,
    features: [
      "Semua fitur Premium Bulanan selama 365 hari penuh",
      "2 Personal Cards + 3 Business Cards",
      "Akses penuh Pastel Pack & kustom warna WCAG 2.2",
      "Hemat ~Rp99.000 per tahun",
    ],
    sort_order: 3,
    is_featured: false,
    is_active: true,
  },
];

const HIGHLIGHTS = [
  {
    eyebrow: "DUAL-CARD 3D",
    title: "Personal & Business saling terhubung",
    desc: "Satu profil portrait untuk bio sosial media dan kartu bisnis landscape dengan Dynamic QR serta simpan kontak .vcf instan.",
  },
  {
    eyebrow: "CANVAS STUDIO",
    title: "Edit langsung di atas kartu dari HP",
    desc: "Bukan form CMS yang rumit. Cukup ketuk bagian kartu untuk mengubah teks, foto, tautan, ikon sosial, hingga tema warna.",
  },
  {
    eyebrow: "LIVE INSIGHTS",
    title: "Tumpukan kartu & statistik real-time",
    desc: "Pantau views, 3D flips, klik tautan, dan unduhan kontak langsung di dashboard yang bisa dipasang di Home Screen HP (PWA).",
  },
];

function formatIDR(amount: number): string {
  if (amount <= 0) return "Rp0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDuration(days: number): string {
  if (days <= 0) return "selamanya";
  if (days === 30) return "/ bulan";
  if (days === 365) return "/ tahun";
  return `/ ${days} hari`;
}

export function HomeShowcase() {
  const { me } = useAuth();
  const cardRef = useRef<SolidCard3DHandle>(null);

  const [themeSlug, setThemeSlug] = useState<string>("paper-light");
  const [cardType, setCardType] = useState<CardType>("personal");
  const [plans, setPlans] = useState<SubscriptionPlan[]>(FALLBACK_PLANS);

  // Sync live active subscription plans from backend (respects FR-AD-06 admin customizations)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<SubscriptionPlan[]>("/api/v1/plans");
        if (!cancelled && Array.isArray(res.data) && res.data.length > 0) {
          setPlans(res.data);
        }
      } catch {
        // Keep seeded fallback plans seamlessly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activePreset =
    FALLBACK_THEME_PRESETS[themeSlug] ?? FALLBACK_THEME_PRESETS["paper-light"];
  const theme = useMemo(() => resolveTheme(activePreset), [activePreset]);
  const t = theme.tokens;

  const handleModeSwitch = (nextMode: CardType) => {
    setCardType(nextMode);
    cardRef.current?.resetToFront();
  };

  const dashboardHref = me
    ? me.user.role === "admin"
      ? "/admin"
      : "/dashboard"
    : "/register";

  const billingOrRegisterHref = (plan: SubscriptionPlan) => {
    if (me) {
      return me.user.role === "admin" ? "/admin/plans" : "/dashboard/billing";
    }
    return plan.tier === "free"
      ? "/register"
      : `/register?plan=${encodeURIComponent(plan.code)}`;
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F5F7] text-[#111827]">
      {/* Sticky Minimal Mobile-First Navbar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-zinc-950 shrink-0"
          >
            Cardén
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2.5">
            <a
              href="#pricing"
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 inline-flex items-center transition"
            >
              Harga
            </a>

            {me ? (
              <Link
                href={dashboardHref}
                className="min-h-[38px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center hover:bg-zinc-800 transition"
              >
                {me.user.role === "admin" ? "Admin Panel" : "Dashboard"}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-100 inline-flex items-center transition"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="min-h-[38px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold inline-flex items-center hover:bg-zinc-800 transition shadow-xs"
                >
                  Mulai Gratis
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* SECTION 1: Mobile-First Interactive 3D Hero Stage */}
      <section
        className="w-full transition-colors duration-300 border-b border-black/10"
        style={{
          backgroundColor: t.stage_bg,
          color: t.page_ink,
          backgroundImage: `radial-gradient(circle at 50% 0%, ${
            theme.isDarkStage
              ? "rgba(255,255,255,0.04)"
              : "rgba(255,255,255,0.72)"
          } 0%, transparent 65%), radial-gradient(${t.canvas_dot} 1px, transparent 1px)`,
          backgroundSize: "100% 100%, 22px 22px",
        }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-7 pb-10 sm:py-14 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Copy Column (Compact on mobile so 3D card lands right in view!) */}
          <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left gap-4">
            <h1 className="text-[28px] sm:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.12] max-w-md">
              Satu tautan, dua kartu 3D yang solid.
            </h1>

            <p className="text-sm sm:text-[15px] leading-relaxed opacity-80 max-w-md">
              Kartu identitas digital 3D yang bisa dibalik —{" "}
              <span className="font-medium">Personal Card</span> untuk bio &amp;
              tautan, terhubung langsung ke{" "}
              <span className="font-medium">Business Card</span> ber-QR dinamis
              &amp; ekspor kontak <code>.vcf</code>.
            </p>

            {/* Primary CTA row */}
            <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <Link
                href={dashboardHref}
                className="min-h-[46px] px-6 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center transition shadow-sm hover:opacity-90"
                style={{ backgroundColor: t.cta_bg, color: t.cta_ink }}
              >
                {me ? "Buka Dashboard Saya" : "Buat Kartu Gratis"}
              </Link>
              <a
                href="#pricing"
                className="min-h-[46px] px-5 rounded-xl border border-black/15 bg-white/85 text-slate-900 hover:bg-white text-xs sm:text-sm font-medium inline-flex items-center justify-center transition"
              >
                Lihat Harga
              </a>
            </div>
          </div>

          {/* Interactive 3D Card Showcase Column */}
          <div className="lg:col-span-6 flex flex-col items-center gap-4">
            {/* Compact Card Type Switch */}
            <div
              className="inline-flex p-0.5 rounded-xl bg-black/5 border border-black/10 backdrop-blur-xs"
              role="tablist"
              aria-label="Pilih Format Kartu"
            >
              <button
                type="button"
                role="tab"
                aria-selected={cardType === "personal"}
                onClick={() => handleModeSwitch("personal")}
                className={`min-h-[34px] px-4 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
                  cardType === "personal"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                Personal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cardType === "business"}
                onClick={() => handleModeSwitch("business")}
                className={`min-h-[34px] px-4 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
                  cardType === "business"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                Business
              </button>
            </div>

            {/* Live 3D Flippable Card */}
            <SolidCard3D
              ref={cardRef}
              cardType={cardType}
              slug={cardType === "personal" ? "nadiakusuma" : "nadia-biz"}
              canonicalUrl={`${APP_BASE_URL}/${
                cardType === "personal" ? "nadiakusuma" : "nadia-biz"
              }`}
              cardData={
                cardType === "personal" ? DEMO_PERSONAL_DATA : DEMO_BUSINESS_DATA
              }
              themePreset={activePreset}
              links={DEMO_LINKS}
              socials={DEMO_SOCIALS}
              linkedCard={{
                slug: cardType === "personal" ? "nadia-biz" : "nadiakusuma",
                card_type: cardType === "personal" ? "business" : "personal",
                display_name: "Nadia Kusuma",
                company: "Studio Karsa",
              }}
              callbacks={{
                onSwitchCard: () => {
                  const next = cardType === "personal" ? "business" : "personal";
                  handleModeSwitch(next);
                },
              }}
            />

            {/* Single-Row Scrollable 6-Theme Swatch Rail (Mobile-First Touch Friendly) */}
            <div className="w-full max-w-md flex flex-col items-center gap-2">
              <div className="w-full overflow-x-auto pb-1 flex items-center justify-start sm:justify-center gap-1.5 px-1">
                {ALL_THEME_SLUGS.map(({ slug, premium }) => {
                  const item = FALLBACK_THEME_PRESETS[slug];
                  const active = slug === themeSlug;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setThemeSlug(slug)}
                      className={`shrink-0 min-h-[36px] px-3 rounded-full border inline-flex items-center gap-1.5 text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? "bg-slate-950 text-white border-slate-950 shadow-sm"
                          : "bg-white/85 text-slate-800 border-black/10 hover:bg-white"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: item.tokens.swatch }}
                      />
                      <span>{item.name}</span>
                      {premium && (
                        <span
                          className={`text-[9px] uppercase font-mono-jb ${
                            active ? "text-pink-300" : "text-pink-700"
                          }`}
                        >
                          Pro
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="t-caption opacity-65 text-center">
                Geser atau ketuk sisi kiri/kanan kartu untuk membalik ↻
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Concise Mobile-First Product Highlights */}
      <section className="w-full bg-white border-b border-zinc-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-lg">
            <span className="t-mono font-mono-jb uppercase text-zinc-500">
              Dirancang untuk Mobile
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
              Ringkas dibuka pengunjung, instan diedit dari HP.
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {HIGHLIGHTS.map((item) => (
              <article
                key={item.eyebrow}
                className="rounded-2xl border border-zinc-200 bg-[#F9FAFB] p-5 flex flex-col gap-2"
              >
                <span className="t-mono font-mono-jb uppercase text-zinc-500">
                  {item.eyebrow}
                </span>
                <h3 className="text-sm sm:text-base font-semibold text-zinc-950">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-zinc-600 leading-relaxed">
                  {item.desc}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Dynamic Pricing Section (Synced with Admin subscription_plans) */}
      <section id="pricing" className="w-full bg-[#F4F5F7] scroll-mt-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="text-center max-w-xl mx-auto">
            <span className="t-mono font-mono-jb uppercase text-zinc-500">
              Harga Transparan
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950">
              Mulai gratis, upgrade kapan pun butuh lebih.
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-zinc-600">
              Tanpa kartu kredit untuk paket Free. Kuota kartu &amp; akses Pastel
              Pack langsung aktif otomatis setelah pembayaran terverifikasi.
            </p>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {plans.map((plan) => {
              const isFeatured = plan.is_featured;
              const isFree = plan.tier === "free" || plan.price_idr === 0;

              return (
                <article
                  key={plan.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between transition ${
                    isFeatured
                      ? "bg-zinc-950 text-white border border-zinc-900 shadow-xl ring-1 ring-zinc-900/10"
                      : "bg-white text-zinc-950 border border-zinc-200 shadow-xs"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold">{plan.name}</h3>
                      {isFeatured ? (
                        <span className="t-mono font-mono-jb uppercase px-2.5 py-1 rounded-full bg-pink-500/20 text-pink-200 border border-pink-400/30">
                          Populer
                        </span>
                      ) : isFree ? (
                        <span className="t-mono font-mono-jb uppercase px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-600">
                          Gratis
                        </span>
                      ) : (
                        <span className="t-mono font-mono-jb uppercase px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Hemat
                        </span>
                      )}
                    </div>

                    {plan.description && (
                      <p
                        className={`mt-2 text-xs leading-relaxed ${
                          isFeatured ? "text-zinc-300" : "text-zinc-600"
                        }`}
                      >
                        {plan.description}
                      </p>
                    )}

                    {/* Price */}
                    <div className="mt-5 flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold tracking-tight">
                        {formatIDR(plan.price_idr)}
                      </span>
                      <span
                        className={`text-xs ${
                          isFeatured ? "text-zinc-400" : "text-zinc-500"
                        }`}
                      >
                        {formatDuration(plan.duration_days)}
                      </span>
                    </div>

                    {/* Explicit Quota Chips */}
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                          isFeatured
                            ? "bg-white/10 text-zinc-100"
                            : "bg-zinc-100 text-zinc-800"
                        }`}
                      >
                        {plan.max_personal_cards} Personal
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                          isFeatured
                            ? "bg-white/10 text-zinc-100"
                            : "bg-zinc-100 text-zinc-800"
                        }`}
                      >
                        {plan.max_business_cards} Business
                      </span>
                      {plan.allow_pastel_pack && (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                            isFeatured
                              ? "bg-pink-500/20 text-pink-200"
                              : "bg-pink-50 text-pink-800"
                          }`}
                        >
                          Pastel Pack
                        </span>
                      )}
                    </div>

                    {/* Feature Checklist */}
                    <ul className="mt-5 space-y-2.5 text-xs">
                      {(plan.features || []).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span
                            className={`mt-0.5 font-bold shrink-0 ${
                              isFeatured ? "text-emerald-400" : "text-emerald-600"
                            }`}
                          >
                            ✓
                          </span>
                          <span
                            className={
                              isFeatured ? "text-zinc-200" : "text-zinc-700"
                            }
                          >
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={billingOrRegisterHref(plan)}
                    className={`mt-7 w-full min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center justify-center transition ${
                      isFeatured
                        ? "bg-white text-zinc-950 hover:bg-zinc-100"
                        : "bg-zinc-950 text-white hover:bg-zinc-800"
                    }`}
                  >
                    {isFree ? "Mulai Gratis" : `Pilih ${plan.name}`}
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 4: Minimal Footer */}
      <footer className="w-full bg-white border-t border-zinc-200 py-8 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-950">Cardén</span>
            <span>·</span>
            <span>3D Flippable Digital Identity</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#pricing" className="hover:text-zinc-950 transition">
              Harga
            </a>
            <Link href="/login" className="hover:text-zinc-950 transition">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-zinc-950 transition">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
