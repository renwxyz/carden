"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  formatIDR,
  formatPlanDuration,
  getPlanPromoDisplay,
} from "@/lib/pricing";
import { FALLBACK_THEME_PRESETS, resolveTheme } from "@/components/card-3d";
import { HERO_THEME_DECK, HeroStackedDeck } from "@/components/hero-stacked-deck";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://carden.my.id"
).replace(/\/+$/, "");

const DISPLAY_DOMAIN = APP_BASE_URL.replace(/^https?:\/\//i, "");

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

const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    id: "fallback-free",
    code: "free",
    name: "Free",
    description: "Mulai membangun kartu identitas digital Anda gratis selamanya.",
    tier: "free",
    price_idr: 0,
    duration_days: 0,
    max_personal_cards: 1,
    max_business_cards: 2,
    allow_pastel_pack: false,
    allow_theme_overrides: false,
    features: [
      "1 Personal Card + 2 Business Cards",
      "3 tema Default Pack (Paper Light, Obsidian Dark, Warm Stone)",
      "QR dinamis & simpan kontak (.vcf) sekali ketuk",
      "Statistik kunjungan & interaksi langsung di dashboard",
    ],
    sort_order: 1,
    is_featured: false,
    is_active: true,
  },
  {
    id: "fallback-monthly",
    code: "premium-monthly",
    name: "Premium Bulanan",
    description:
      "Harga peluncuran spesial dengan akses penuh Pastel Pack & kustomisasi warna.",
    tier: "premium",
    price_idr: 9999,
    duration_days: 30,
    max_personal_cards: 2,
    max_business_cards: 3,
    allow_pastel_pack: true,
    allow_theme_overrides: true,
    features: [
      "2 Personal Cards + 3 Business Cards",
      "Akses penuh Pastel Pack (Strawberry, Matcha, Lavender)",
      "Kustomisasi warna aksen & tombol yang selalu nyaman dibaca",
      "Aksen charm & motif permukaan eksklusif",
      "Statistik interaksi detail per kartu",
    ],
    sort_order: 2,
    is_featured: true,
    is_active: true,
  },
  {
    id: "fallback-yearly",
    code: "premium-yearly",
    name: "Premium Tahunan",
    description:
      "Paling hemat — akses penuh sepanjang tahun dengan harga peluncuran.",
    tier: "premium",
    price_idr: 89999,
    duration_days: 365,
    max_personal_cards: 2,
    max_business_cards: 3,
    allow_pastel_pack: true,
    allow_theme_overrides: true,
    features: [
      "Semua keunggulan Premium Bulanan selama 365 hari penuh",
      "2 Personal Cards + 3 Business Cards",
      "Akses penuh Pastel Pack & kustomisasi warna",
      "Hemat ~25% ekstra dibanding paket bulanan promo",
      "Statistik interaksi detail per kartu",
    ],
    sort_order: 3,
    is_featured: false,
    is_active: true,
  },
];

const EDITORIAL_INDEX = [
  {
    num: "01",
    title: "Personal & Business saling terhubung",
    desc: "Pisahkan sisi kasual dan profesional Anda tanpa kehilangan konteks. Pindah dari profil bio media sosial ke kartu nama ber-QR dalam satu ketukan.",
  },
  {
    num: "02",
    title: "Ubah isi kartu semudah mengetuknya",
    desc: "Lupakan formulir pengaturan yang panjang dan berbelit. Ketuk langsung bagian kartu yang ingin diubah—foto, teks, tautan, hingga warna—langsung dari ponsel.",
  },
  {
    num: "03",
    title: "Scan kamera, simpan kontak, tanpa install aplikasi",
    desc: "Tunjukkan QR kartu Anda saat bertemu langsung. Lawan bicara cukup mengarahkan kamera ponsel untuk membuka kartu dan menyimpan kontak (.vcf) seketika.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Apakah orang yang menerima kartu saya perlu mengunduh aplikasi?",
    a: "Tidak sama sekali. Kartu Cardén langsung terbuka cepat di browser ponsel siapa pun—cukup scan QR pakai kamera bawaan atau ketuk tautan dari bio maupun chat.",
  },
  {
    q: "Apakah paket Free benar-benar gratis selamanya?",
    a: "Ya. Paket Free memberi Anda 1 Personal Card dan 2 Business Cards, 3 tema Default Pack, QR dinamis, ekspor kontak .vcf, serta statistik kunjungan tanpa batas waktu.",
  },
  {
    q: "Bisakah saya mengganti nama tautan (slug) atau tema kapan saja?",
    a: "Bisa. Anda dapat mengganti slug, tema, foto, dan tautan kapan saja dari Studio di ponsel. Kode QR otomatis mengikuti tautan terbaru Anda.",
  },
  {
    q: "Bagaimana cara mengakses kartu saya dengan cepat saat sedang bertemu orang?",
    a: "Anda bisa memasang Cardén langsung ke layar utama ponsel (Add to Home Screen / Install App) agar terbuka layar penuh seperti aplikasi, lalu tampilkan QR langsung dari Dashboard.",
  },
];

export function HomeShowcase() {
  const { me } = useAuth();
  const router = useRouter();

  const [deckIndex, setDeckIndex] = useState<number>(0);
  const [cardType, setCardType] = useState<CardType>("personal");
  const [claimedSlug, setClaimedSlug] = useState<string>("");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    "monthly"
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);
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
        // Keep fallback plans seamlessly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeDeckItem =
    HERO_THEME_DECK[deckIndex % HERO_THEME_DECK.length] ?? HERO_THEME_DECK[0];
  const activePreset =
    FALLBACK_THEME_PRESETS[activeDeckItem.slug] ??
    FALLBACK_THEME_PRESETS["paper-light"];
  const theme = useMemo(() => resolveTheme(activePreset), [activePreset]);
  const t = theme.tokens;

  // Separate Free, Monthly Premium, Yearly Premium (+ any extra custom admin plans)
  const { freePlan, activePremiumPlan, extraPlans } = useMemo(() => {
    const free = plans.find((p) => p.tier === "free") ?? FALLBACK_PLANS[0];
    const monthly =
      plans.find(
        (p) =>
          p.tier === "premium" &&
          (p.code === "premium-monthly" ||
            (p.duration_days > 0 && p.duration_days <= 45))
      ) ?? FALLBACK_PLANS[1];
    const yearly =
      plans.find(
        (p) =>
          p.tier === "premium" &&
          (p.code === "premium-yearly" || p.duration_days >= 300)
      ) ?? FALLBACK_PLANS[2];

    const knownIds = new Set([free.id, monthly.id, yearly.id]);
    const extras = plans.filter((p) => !knownIds.has(p.id));

    return {
      freePlan: free,
      activePremiumPlan: billingCycle === "monthly" ? monthly : yearly,
      extraPlans: extras,
    };
  }, [plans, billingCycle]);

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

  const handleClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = claimedSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (me) {
      if (me.user.role === "admin") {
        router.push("/admin");
      } else {
        router.push(
          cleaned
            ? `/dashboard?slug=${encodeURIComponent(cleaned)}`
            : "/dashboard"
        );
      }
      return;
    }
    router.push(
      cleaned ? `/register?slug=${encodeURIComponent(cleaned)}` : "/register"
    );
  };

  const premiumPromo = getPlanPromoDisplay(activePremiumPlan);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#FAFAFA] text-[#111111] font-jakarta">
      {/* NAVBAR: Fixed 56px, flat architectural hairline, zero badges */}
      <header className="sticky top-0 z-40 bg-[#FAFAFA]/90 backdrop-blur-md border-b border-[#E5E5E5]">
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="text-[17px] sm:text-[18px] font-bold tracking-[-0.03em] text-[#111111] shrink-0"
          >
            Cardén
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            <a
              href="#pricing"
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#111111] inline-flex items-center transition"
            >
              Harga
            </a>
            <a
              href="#faq"
              className="hidden sm:inline-flex min-h-[36px] px-3 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#111111] items-center transition"
            >
              FAQ
            </a>

            {me ? (
              <Link
                href={dashboardHref}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#111111] text-white text-[13px] font-semibold inline-flex items-center hover:bg-[#262626] transition"
              >
                {me.user.role === "admin" ? "Admin" : "Dashboard"}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#111111] inline-flex items-center transition"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#111111] text-white text-[13px] font-semibold inline-flex items-center hover:bg-[#262626] transition"
                >
                  Mulai
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* SECTION 1: HERO SHOWCASE (Dynamic Stage + Claim-Link Hook + Looped Card Deck) */}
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
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 pt-10 pb-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* Left 5 Cols: Bold Clean Headline + Warm Professional-Casual Tagline + Claim-Link Hook */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left gap-5">
            <h1 className="text-[34px] sm:text-[42px] lg:text-[50px] font-bold tracking-[-0.035em] leading-[1.06] max-w-[14ch]">
              Satu kartu untuk semua perkenalan.
            </h1>

            <p className="text-[15px] leading-[1.65] font-normal opacity-80 max-w-[40ch]">
              Kenalkan diri dan bisnis Anda dengan cara yang lebih berkesan.
              Satu tautan rapi untuk profil, kontak, dan tautan penting Anda.
            </p>

            {/* Linktree-Inspired Claim Username / Slug Input */}
            <form
              onSubmit={handleClaimSubmit}
              className="w-full max-w-[420px] flex flex-col sm:flex-row gap-2 pt-1"
            >
              <div className="flex-1 min-h-[44px] flex items-center rounded-lg bg-white text-[#111111] border border-black/15 focus-within:border-[#111111] px-3 transition">
                <span className="font-mono-jb text-[12px] text-[#737373] select-none shrink-0">
                  {DISPLAY_DOMAIN}/
                </span>
                <input
                  type="text"
                  value={claimedSlug}
                  onChange={(e) =>
                    setClaimedSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                    )
                  }
                  placeholder="nama-anda"
                  aria-label="Klaim tautan kartu Anda"
                  className="w-full min-w-0 bg-transparent text-[13px] font-mono-jb text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none py-2.5"
                />
              </div>

              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg text-[14px] font-semibold tracking-[-0.01em] shrink-0 transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: t.cta_bg, color: t.cta_ink }}
              >
                {me ? "Buat Kartu" : "Klaim Gratis"}
              </button>
            </form>

            <div className="flex items-center gap-4 text-[13px] opacity-75">
              <span>Gratis selamanya</span>
              <span className="opacity-40">·</span>
              <a
                href="#pricing"
                className="underline decoration-current/40 underline-offset-4 hover:opacity-100 transition"
              >
                Harga peluncuran ↓
              </a>
            </div>
          </div>

          {/* Right 7 Cols: Context Switch + Looped Stacked Card Deck */}
          <div className="lg:col-span-7 flex flex-col items-center gap-4">
            {/* Clean 36px Segmented Switch (Personal | Business) */}
            <div
              className="inline-flex h-9 p-0.5 rounded-lg bg-black/5 border border-black/10"
              role="tablist"
              aria-label="Pilih Jenis Kartu"
            >
              <button
                type="button"
                role="tab"
                aria-selected={cardType === "personal"}
                onClick={() => setCardType("personal")}
                className={`px-4 rounded-[6px] text-[12px] font-semibold transition cursor-pointer ${
                  cardType === "personal"
                    ? "bg-white text-[#111111]"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Personal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cardType === "business"}
                onClick={() => setCardType("business")}
                className={`px-4 rounded-[6px] text-[12px] font-semibold transition cursor-pointer ${
                  cardType === "business"
                    ? "bg-white text-[#111111]"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                Business
              </button>
            </div>

            <HeroStackedDeck
              cardType={cardType}
              activeIndex={deckIndex}
              onIndexChange={setDeckIndex}
              appBaseUrl={APP_BASE_URL}
              personalData={DEMO_PERSONAL_DATA}
              businessData={DEMO_BUSINESS_DATA}
              links={DEMO_LINKS}
              socials={DEMO_SOCIALS}
              onSwitchCardType={() =>
                setCardType((prev) =>
                  prev === "personal" ? "business" : "personal"
                )
              }
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: SWISS EDITORIAL NUMBERED INDEX (Zero Generic Icon Cards) */}
      <section className="w-full bg-[#FAFAFA] border-b border-[#E5E5E5]">
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <p className="font-mono-jb text-[11px] font-medium uppercase tracking-[0.12em] text-[#737373]">
              Mengapa Cardén
            </p>
            <h2 className="mt-3 text-[26px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.12] text-[#111111]">
              Lebih berkesan dari sekadar daftar tautan.
            </h2>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#E5E5E5] border-t border-b border-[#E5E5E5]">
            {EDITORIAL_INDEX.map((item) => (
              <div
                key={item.num}
                className="py-6 sm:py-7 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-6 items-baseline"
              >
                <span className="sm:col-span-2 font-mono-jb text-[12px] font-medium text-[#737373]">
                  {item.num}
                </span>
                <div className="sm:col-span-10 space-y-2">
                  <h3 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[#111111]">
                    {item.title}
                  </h3>
                  <p className="text-[15px] leading-[1.65] font-normal text-[#525252] max-w-[46ch]">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: ARCHITECTURAL 2-COLUMN PRICING (Blinq/Linktree Pattern · Zero Pill Badges) */}
      <section
        id="pricing"
        className="w-full bg-white border-b border-[#E5E5E5] scroll-mt-14"
      >
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-16 lg:py-24">
          {/* Header + Billing Cycle Toggle */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-[#E5E5E5]">
            <div className="max-w-[48ch]">
              <p className="font-mono-jb text-[11px] font-medium uppercase tracking-[0.12em] text-[#B91C1C]">
                Harga Peluncuran · Diskon hingga 66%
              </p>
              <h2 className="mt-3 text-[26px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.12] text-[#111111]">
                Mulai gratis, naik kelas saat butuh lebih.
              </h2>
            </div>

            {/* Clean 36px Monthly / Yearly Switch */}
            <div
              className="inline-flex h-9 p-0.5 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5] self-start md:self-auto"
              role="tablist"
              aria-label="Periode Langganan"
            >
              <button
                type="button"
                role="tab"
                aria-selected={billingCycle === "monthly"}
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 rounded-[6px] text-[12px] font-semibold transition cursor-pointer ${
                  billingCycle === "monthly"
                    ? "bg-white text-[#111111] border border-[#E5E5E5]"
                    : "text-[#525252] hover:text-[#111111]"
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={billingCycle === "yearly"}
                onClick={() => setBillingCycle("yearly")}
                className={`px-4 rounded-[6px] text-[12px] font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  billingCycle === "yearly"
                    ? "bg-white text-[#111111] border border-[#E5E5E5]"
                    : "text-[#525252] hover:text-[#111111]"
                }`}
              >
                <span>Tahunan</span>
                <span className="font-mono-jb text-[10px] text-[#B91C1C]">
                  -25%
                </span>
              </button>
            </div>
          </div>

          {/* 2 Balanced Architectural Columns: Free vs Premium */}
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* FREE CARD */}
            <article className="rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#111111]">
                    {freePlan.name}
                  </h3>
                  <span className="font-mono-jb text-[11px] uppercase tracking-[0.1em] text-[#737373]">
                    Selamanya
                  </span>
                </div>

                <p className="mt-2 text-[14px] leading-[1.55] text-[#525252]">
                  {freePlan.description}
                </p>

                <div className="mt-7 pb-7 border-b border-[#E5E5E5]">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[34px] sm:text-[40px] font-bold tracking-[-0.035em] leading-[1.05] tabular-nums text-[#111111]">
                      {formatIDR(freePlan.price_idr)}
                    </span>
                    <span className="text-[13px] text-[#737373]">
                      / selamanya
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] text-[#737373]">
                    Tanpa kartu kredit · langsung aktif
                  </p>
                </div>

                <ul className="mt-6 space-y-3 text-[14px] text-[#404040]">
                  {(freePlan.features || []).map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="text-[#111111] font-medium shrink-0">
                        ✓
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={billingOrRegisterHref(freePlan)}
                className="mt-8 w-full min-h-[44px] rounded-lg border border-[#D4D4D4] bg-white text-[#111111] hover:border-[#111111] text-[13px] font-semibold inline-flex items-center justify-center transition"
              >
                Mulai Gratis
              </Link>
            </article>

            {/* PREMIUM CARD (Pure Dark Surface Inversion, Zero Pill Stickers) */}
            <article className="rounded-xl border border-[#111111] bg-[#111111] text-white p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[18px] font-semibold tracking-[-0.02em]">
                    {activePremiumPlan.name}
                  </h3>
                  <span className="font-mono-jb text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                    {billingCycle === "yearly" ? "Paling Hemat" : "Populer"}
                  </span>
                </div>

                <p className="mt-2 text-[14px] leading-[1.55] text-[#A3A3A3]">
                  {activePremiumPlan.description}
                </p>

                <div className="mt-7 pb-7 border-b border-white/15">
                  {premiumPromo.hasDiscount && premiumPromo.originalPriceIDR && (
                    <div className="flex items-baseline gap-2.5 mb-1">
                      <span className="font-mono-jb text-[13px] line-through text-[#737373]">
                        {formatIDR(premiumPromo.originalPriceIDR)}
                      </span>
                      <span className="font-mono-jb text-[12px] font-medium text-[#34D399]">
                        Hemat {premiumPromo.discountPercent}%
                      </span>
                    </div>
                  )}

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[34px] sm:text-[40px] font-bold tracking-[-0.035em] leading-[1.05] tabular-nums text-white">
                      {formatIDR(activePremiumPlan.price_idr)}
                    </span>
                    <span className="text-[13px] text-[#A3A3A3]">
                      {formatPlanDuration(activePremiumPlan.duration_days)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[12px] text-[#A3A3A3]">
                    {premiumPromo.monthlyEquivalentIDR
                      ? `Setara ${formatIDR(premiumPromo.monthlyEquivalentIDR)} / bulan · harga peluncuran`
                      : "Harga spesial periode peluncuran"}
                  </p>
                </div>

                <ul className="mt-6 space-y-3 text-[14px] text-[#E5E5E5]">
                  {(activePremiumPlan.features || []).map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="text-[#34D399] font-medium shrink-0">
                        ✓
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={billingOrRegisterHref(activePremiumPlan)}
                className="mt-8 w-full min-h-[44px] rounded-lg bg-white text-[#111111] hover:bg-[#E5E5E5] text-[13px] font-semibold inline-flex items-center justify-center transition"
              >
                Pilih {activePremiumPlan.name}
              </Link>
            </article>
          </div>

          {/* Any Additional Custom Admin Plans (if created via /admin/plans) */}
          {extraPlans.length > 0 && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              {extraPlans.map((plan) => (
                <article
                  key={plan.id}
                  className="rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[16px] font-semibold text-[#111111]">
                        {plan.name}
                      </h3>
                      <span className="font-mono-jb text-[12px] font-semibold text-[#111111]">
                        {formatIDR(plan.price_idr)}{" "}
                        {formatPlanDuration(plan.duration_days)}
                      </span>
                    </div>
                    {plan.description && (
                      <p className="mt-1.5 text-[13px] text-[#525252]">
                        {plan.description}
                      </p>
                    )}
                  </div>
                  <Link
                    href={billingOrRegisterHref(plan)}
                    className="w-full min-h-[44px] rounded-lg bg-[#111111] text-white hover:bg-[#262626] text-[13px] font-semibold inline-flex items-center justify-center transition"
                  >
                    Pilih {plan.name}
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: MINIMALIST FAQ ACCORDION (Blinq Friction-Reduction Pattern) */}
      <section id="faq" className="w-full bg-[#FAFAFA] scroll-mt-14">
        <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4">
            <p className="font-mono-jb text-[11px] font-medium uppercase tracking-[0.12em] text-[#737373]">
              Pertanyaan Umum
            </p>
            <h2 className="mt-3 text-[26px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.12] text-[#111111]">
              Hal yang sering ditanyakan.
            </h2>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#E5E5E5] border-t border-b border-[#E5E5E5]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full min-h-[56px] py-4 flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#111111] group-hover:opacity-75 transition">
                      {item.q}
                    </span>
                    <span className="font-mono-jb text-[16px] text-[#737373] shrink-0">
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-[15px] leading-[1.65] font-normal text-[#525252] max-w-[52ch]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* QUIET 1-ROW FOOTER */}
      <footer className="w-full bg-white border-t border-[#E5E5E5] py-7 px-5 sm:px-8">
        <div className="max-w-[1040px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] text-[#737373]">
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-[-0.02em] text-[#111111]">
              Cardén
            </span>
            <span>·</span>
            <span>Kenalkan diri dengan lebih berkesan</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#pricing" className="hover:text-[#111111] transition">
              Harga
            </a>
            <a href="#faq" className="hover:text-[#111111] transition">
              FAQ
            </a>
            <Link href="/login" className="hover:text-[#111111] transition">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-[#111111] transition">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
