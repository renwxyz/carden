"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  Card,
  CardQuotaMeta,
  CardType,
  SlugAvailability,
  ThemePack,
} from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { DashboardShell } from "@/components/dashboard-shell";
import { DynamicQrCode } from "@/components/card-3d";
import { StackedCardDeck } from "@/components/dashboard/stacked-card-deck";
import { CardStatsPanel } from "@/components/dashboard/card-stats-panel";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/+$/, "");

export default function DashboardPage() {
  const { me, refreshMe } = useAuth();
  const router = useRouter();

  const [cards, setCards] = useState<Card[]>([]);
  const [quota, setQuota] = useState<CardQuotaMeta | null>(null);
  const [themePacks, setThemePacks] = useState<ThemePack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Switch between Personal / Business card decks
  const [activeType, setActiveType] = useState<CardType>("personal");
  const [deckIndexByType, setDeckIndexByType] = useState<
    Record<CardType, number>
  >({ personal: 0, business: 0 });

  // Create card modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newType, setNewType] = useState<CardType>("personal");
  const [newSlug, setNewSlug] = useState("");
  const [newPresetId, setNewPresetId] = useState("");
  const [newLinkedId, setNewLinkedId] = useState("");
  const [slugCheck, setSlugCheck] = useState<SlugAvailability | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Quick QR & Share sheet state
  const [qrCard, setQrCard] = useState<Card | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  // Pull-down gesture (at top of page) to reveal QR & Share sheet
  const [pullDistance, setPullDistance] = useState(0);
  const pullStartYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cardsRes, themesRes] = await Promise.all([
        apiRequest<Card[], CardQuotaMeta>("/api/v1/cards", { auth: true }),
        apiRequest<ThemePack[]>("/api/v1/themes"),
      ]);
      setCards(cardsRes.data || []);
      if (cardsRes.meta) setQuota(cardsRes.meta);
      setThemePacks(themesRes.data || []);

      const firstDefaultPreset = themesRes.data
        ?.find((p) => p.tier_required === "free")
        ?.presets?.[0];
      if (firstDefaultPreset) {
        setNewPresetId((prev) => prev || firstDefaultPreset.id);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal memuat daftar kartu."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    let cancelled = false;

    (async () => {
      try {
        const [cardsRes, themesRes] = await Promise.all([
          apiRequest<Card[], CardQuotaMeta>("/api/v1/cards", { auth: true }),
          apiRequest<ThemePack[]>("/api/v1/themes"),
        ]);
        if (cancelled) return;
        setCards(cardsRes.data || []);
        if (cardsRes.meta) setQuota(cardsRes.meta);
        setThemePacks(themesRes.data || []);

        const firstDefaultPreset = themesRes.data
          ?.find((p) => p.tier_required === "free")
          ?.presets?.[0];
        if (firstDefaultPreset) {
          setNewPresetId((prev) => prev || firstDefaultPreset.id);
        }

        // Honor claimed slug handed off from Hero -> Register -> Dashboard
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const claimed = params
            .get("slug")
            ?.trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "");
          if (claimed && claimed.length >= 3) {
            setNewType("personal");
            setNewSlug(claimed);
            setShowCreate(true);
            window.history.replaceState({}, "", "/dashboard");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar kartu."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [me]);

  // Debounced live slug availability check
  useEffect(() => {
    const cleaned = newSlug.trim().toLowerCase();
    if (!showCreate || cleaned.length < 3) {
      return;
    }

    const timer = setTimeout(() => {
      setCheckingSlug(true);
      apiRequest<SlugAvailability>(
        `/api/v1/cards/slug-availability?slug=${encodeURIComponent(cleaned)}`,
        { auth: true }
      )
        .then(({ data }) => setSlugCheck(data))
        .catch(() => setSlugCheck(null))
        .finally(() => setCheckingSlug(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [newSlug, showCreate]);

  const personalCards = cards.filter((c) => c.card_type === "personal");
  const businessCards = cards.filter((c) => c.card_type === "business");
  const visibleCards =
    activeType === "personal" ? personalCards : businessCards;

  const rawIndex = deckIndexByType[activeType] ?? 0;
  const activeIndex = Math.max(0, Math.min(rawIndex, visibleCards.length));
  const activeCard =
    activeIndex < visibleCards.length ? visibleCards[activeIndex] : null;

  const usedPersonal = quota?.used_personal_cards ?? personalCards.length;
  const maxPersonal =
    quota?.max_personal_cards ?? me?.entitlement.max_personal_cards ?? 1;
  const usedBusiness = quota?.used_business_cards ?? businessCards.length;
  const maxBusiness =
    quota?.max_business_cards ?? me?.entitlement.max_business_cards ?? 2;

  const activeUsed = activeType === "personal" ? usedPersonal : usedBusiness;
  const activeMax = activeType === "personal" ? maxPersonal : maxBusiness;
  const canAddMore = activeUsed < activeMax;

  const allowPastel = me?.entitlement.allow_pastel_pack ?? false;

  const openCreateSheet = (type: CardType) => {
    if (
      (type === "personal" && usedPersonal >= maxPersonal) ||
      (type === "business" && usedBusiness >= maxBusiness)
    ) {
      router.push("/dashboard/billing");
      return;
    }
    setCreateError(null);
    setNewType(type);
    setNewSlug("");
    setNewLinkedId("");
    setSlugCheck(null);
    setShowCreate(true);
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const { data } = await apiRequest<Card>("/api/v1/cards", {
        method: "POST",
        auth: true,
        body: {
          card_type: newType,
          slug: newSlug.trim().toLowerCase(),
          theme_preset_id: newPresetId,
          ...(newType === "personal" && newLinkedId
            ? { linked_card_id: newLinkedId }
            : {}),
          card_data: { display_name: me?.user.full_name || "" },
        },
      });
      await refreshMe();
      setShowCreate(false);
      router.push(`/studio/${data.id}`);
    } catch (err) {
      setCreateError(
        err instanceof ApiError ? err.message : "Gagal membuat kartu baru."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePublish = async (card: Card) => {
    setError(null);
    try {
      const { data } = await apiRequest<Card>(
        `/api/v1/cards/${card.id}/publish`,
        {
          method: "PATCH",
          auth: true,
          body: { is_published: !card.is_published },
        }
      );
      setCards((prev) => prev.map((c) => (c.id === card.id ? data : c)));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal mengubah status publikasi."
      );
    }
  };

  const handleDelete = async (card: Card) => {
    if (!window.confirm(`Hapus kartu /${card.slug}? Tindakan ini permanen.`)) {
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/v1/cards/${card.id}`, {
        method: "DELETE",
        auth: true,
      });
      setDeckIndexByType((prev) => ({
        ...prev,
        [activeType]: Math.max(0, (prev[activeType] ?? 0) - 1),
      }));
      await Promise.all([loadData(), refreshMe()]);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal menghapus kartu."
      );
    }
  };

  const getCardPublicUrl = (slug: string) => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/${slug}`;
    }
    return `${APP_BASE_URL}/${slug}`;
  };

  const handleCopyLink = async (card: Card) => {
    const url = getCardPublicUrl(card.slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(card.slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      window.prompt("Salin tautan kartu Anda:", url);
    }
  };

  const handleNativeShare = async (card: Card) => {
    const url = getCardPublicUrl(card.slug);
    const title = card.card_data.display_name || `Cardén /${card.slug}`;
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({
          title,
          text: `Kartu identitas digital 3D — ${title}`,
          url,
        });
        return;
      } catch {
        return;
      }
    }
    await handleCopyLink(card);
  };

  const isSuspended = activeCard?.moderation_status === "suspended";

  // Close the card actions popover on outside click
  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        actionsMenuRef.current &&
        !actionsMenuRef.current.contains(e.target as Node)
      ) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [actionsMenuOpen]);

  // Pull-down from scrollY === 0 opens the QR & Share sheet without triggering browser refresh
  useEffect(() => {
    if (typeof window === "undefined") return;
    const threshold = 68;

    const resetPull = () => {
      pullStartYRef.current = null;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (qrCard || showCreate || !activeCard) {
        pullStartYRef.current = null;
        return;
      }
      if (window.scrollY > 0 || e.touches.length !== 1) {
        pullStartYRef.current = null;
        return;
      }
      pullStartYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pullStartYRef.current === null || e.touches.length !== 1) return;
      if (window.scrollY > 0) {
        resetPull();
        return;
      }
      const dy = e.touches[0].clientY - pullStartYRef.current;
      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      if (dy > 8) {
        e.preventDefault();
      }
      const damped = Math.min(108, dy * 0.6);
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const onTouchEnd = () => {
      if (pullStartYRef.current === null) return;
      const pulled = pullDistanceRef.current;
      resetPull();
      if (pulled >= threshold && activeCard) {
        setActionsMenuOpen(false);
        setQrCard(activeCard);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [activeCard, qrCard, showCreate]);

  return (
    <div style={{ overscrollBehaviorY: "contain" }}>
      {/* Subtle pull-down QR indicator */}
      {pullDistance > 12 && (
        <div
          aria-hidden="true"
          className="sm:hidden fixed inset-x-0 top-14 z-40 flex justify-center pointer-events-none transition-transform duration-100"
          style={{
            transform: `translateY(${Math.min(pullDistance - 12, 44)}px)`,
          }}
        >
          <span
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border shadow-sm backdrop-blur-md transition ${
              pullDistance >= 68
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-white/95 text-zinc-700 border-zinc-200"
            }`}
          >
            {pullDistance >= 68 ? "Lepas untuk buka QR" : "Tarik untuk QR"}
          </span>
        </div>
      )}

      <DashboardShell
        title="Kartu Saya"
        subtitle="Geser untuk memilih kartu, ketuk 2× kartu di depan untuk mengedit di Studio."
      action={
        /* Clean Personal | Business Switch */
        <div className="inline-flex w-full sm:w-auto p-1 rounded-xl bg-zinc-200/80 border border-zinc-300/60">
          <button
            type="button"
            onClick={() => setActiveType("personal")}
            className={`flex-1 sm:flex-initial min-h-[38px] px-4 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeType === "personal"
                ? "bg-white text-zinc-950 shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <span>Personal</span>
            <span className="font-mono-jb text-[10px] opacity-65">
              {usedPersonal}/{maxPersonal}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveType("business")}
            className={`flex-1 sm:flex-initial min-h-[38px] px-4 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeType === "business"
                ? "bg-white text-zinc-950 shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <span>Business</span>
            <span className="font-mono-jb text-[10px] opacity-65">
              {usedBusiness}/{maxBusiness}
            </span>
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 h-[460px] rounded-2xl border border-zinc-200 bg-white/60 animate-pulse" />
          <div className="lg:col-span-7 h-[400px] rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        </div>
      ) : (
        /* Desktop 2-Column Split: Left = Stacked Card Deck, Right = Live Card Statistics */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-start">
          {/* LEFT SECTION: Stacked Card Deck + Active Card Quick Actions */}
          <div className="lg:col-span-5 flex flex-col items-center gap-4">
            <StackedCardDeck
              cardType={activeType}
              cards={visibleCards}
              activeIndex={activeIndex}
              onIndexChange={(nextIdx) =>
                setDeckIndexByType((prev) => ({
                  ...prev,
                  [activeType]: nextIdx,
                }))
              }
              onEditCard={(card) => router.push(`/studio/${card.id}`)}
              onAddCard={() => openCreateSheet(activeType)}
              canAddMore={canAddMore}
              usedCount={activeUsed}
              maxCount={activeMax}
            />

            {/* Contextual Action Strip for Active Front Card */}
            {activeCard ? (
              <div className="w-full max-w-[360px] flex flex-col items-center gap-2.5">
                {isSuspended && activeCard.moderation_note && (
                  <p className="w-full text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                    Moderasi: {activeCard.moderation_note}
                  </p>
                )}

                <div className="w-full flex items-center justify-center gap-2">
                  {activeCard.is_published && !isSuspended && (
                    <Link
                      href={`/${activeCard.slug}`}
                      target="_blank"
                      className="min-h-[40px] px-4 rounded-xl border border-zinc-200 bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-50 inline-flex items-center transition"
                    >
                      Lihat Publik ↗
                    </Link>
                  )}

                  <div className="relative" ref={actionsMenuRef}>
                    <button
                      type="button"
                      aria-label="Menu aksi kartu"
                      aria-expanded={actionsMenuOpen}
                      onClick={() => setActionsMenuOpen((prev) => !prev)}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 inline-flex items-center justify-center transition cursor-pointer"
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <circle cx="5" cy="12" r="1.75" />
                        <circle cx="12" cy="12" r="1.75" />
                        <circle cx="19" cy="12" r="1.75" />
                      </svg>
                    </button>

                    {actionsMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-44 rounded-xl border border-zinc-200 bg-white shadow-lg py-1.5 z-30"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            setQrCard(activeCard);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition cursor-pointer"
                        >
                          QR &amp; Share
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          disabled={isSuspended}
                          onClick={() => {
                            setActionsMenuOpen(false);
                            void handleTogglePublish(activeCard);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 transition cursor-pointer"
                        >
                          {activeCard.is_published ? "Unpublish" : "Publish"}
                        </button>

                        <div className="my-1 border-t border-zinc-100" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            void handleDelete(activeCard);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          Hapus Kartu
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-zinc-500 text-center">
                  <span className="sm:hidden">
                    Ketuk 2× untuk Edit Studio · Tarik ke bawah untuk QR
                  </span>
                  <span className="hidden sm:inline">
                    Ketuk 2× kartu di atas untuk mengedit di Studio
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500 text-center">
                Ketuk kartu transparan{" "}
                <span className="font-semibold text-zinc-700">+</span> di atas
                untuk membuat kartu baru
              </p>
            )}
          </div>

          {/* RIGHT SECTION: Live Inline Statistics for Active Front Card */}
          <div className="lg:col-span-7 w-full">
            <CardStatsPanel
              card={activeCard}
              cardType={activeType}
              quota={quota}
              canAddMore={canAddMore}
              onAddCard={() => openCreateSheet(activeType)}
            />
          </div>
        </div>
      )}

      {/* Quick QR & Share Sheet (Mobile Bottom Sheet / Desktop Modal) */}
      {qrCard && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Code dan Bagikan Kartu"
          onClick={() => setQrCard(null)}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-6 shadow-2xl"
            style={{
              paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 mx-auto mb-4 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="t-mono font-mono-jb uppercase text-zinc-500">
                  {qrCard.card_type} card
                </span>
                <h2 className="text-base font-semibold text-zinc-950 truncate">
                  {qrCard.card_data.display_name || `/${qrCard.slug}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQrCard(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {(!qrCard.is_published ||
              qrCard.moderation_status !== "active") && (
              <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
                {qrCard.moderation_status === "suspended"
                  ? "Kartu ini sedang ditangguhkan (suspended) dan tidak bisa diakses publik."
                  : "Kartu masih berstatus Draft. Publish dulu agar orang lain bisa membuka hasil scan QR."}
              </div>
            )}

            <div className="mt-5 flex flex-col items-center">
              <div className="p-3 rounded-2xl bg-zinc-100 border border-zinc-200">
                <DynamicQrCode
                  value={getCardPublicUrl(qrCard.slug)}
                  fillColor={qrCard.theme_preset?.tokens?.qr_fill || "#111827"}
                  borderRadiusPx={12}
                  sizePx={196}
                />
              </div>
              <p className="mt-3 text-xs font-mono-jb text-zinc-600 text-center break-all">
                {getCardPublicUrl(qrCard.slug)}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyLink(qrCard)}
                className="min-h-[44px] rounded-xl border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 transition cursor-pointer"
              >
                {copiedSlug === qrCard.slug ? "✓ Tersalin" : "Salin Tautan"}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShare(qrCard)}
                className="min-h-[44px] rounded-xl bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
              >
                Bagikan
              </button>
            </div>

            {qrCard.is_published && qrCard.moderation_status === "active" && (
              <Link
                href={`/${qrCard.slug}`}
                target="_blank"
                className="mt-2.5 w-full min-h-[42px] rounded-xl border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 inline-flex items-center justify-center transition"
              >
                Buka Kartu 3D Publik ↗
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Create Card Modal (Mobile Bottom Sheet / Desktop Modal) */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Buat Kartu Baru"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-6 shadow-xl max-h-[92dvh] overflow-y-auto"
            style={{
              paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
              <h2 className="text-base font-semibold text-zinc-950">
                Buat {newType === "personal" ? "Personal" : "Business"} Card
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-xs text-zinc-500 hover:text-zinc-950 cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>

            {createError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {createError}
              </div>
            )}

            <form
              onSubmit={handleCreateCard}
              className="mt-4 flex flex-col gap-4"
            >
              {/* Card Type Selector */}
              <div className="grid grid-cols-2 gap-2">
                {(["personal", "business"] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setNewType(ct)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      newType === ct
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : "border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
                    }`}
                  >
                    <p className="text-xs font-semibold capitalize">
                      {ct} Card
                    </p>
                    <p className="text-[11px] opacity-75 mt-0.5">
                      {ct === "personal"
                        ? "Portrait · Balanced Banner"
                        : "Landscape · Left-Rail QR"}
                    </p>
                  </button>
                ))}
              </div>

              {/* Slug Input + Live Check */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="card_slug"
                  className="text-xs font-medium text-zinc-700"
                >
                  Slug Publik (tautan kartu)
                </label>
                <div className="flex items-center border border-zinc-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-zinc-900">
                  <span className="px-3 py-2 text-xs font-mono-jb bg-zinc-50 text-zinc-500 border-r border-zinc-200">
                    carden.id/
                  </span>
                  <input
                    id="card_slug"
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    value={newSlug}
                    onChange={(e) => {
                      const next = e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, "");
                      setNewSlug(next);
                      if (next.length < 3) setSlugCheck(null);
                    }}
                    placeholder="nadiakusuma"
                    className="flex-1 min-h-[40px] px-3 text-sm font-mono-jb focus:outline-none"
                  />
                </div>
                {checkingSlug && (
                  <span className="text-[11px] text-zinc-500">
                    Mengecek ketersediaan slug...
                  </span>
                )}
                {!checkingSlug && slugCheck && (
                  <span
                    className={`text-[11px] ${
                      slugCheck.available
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {slugCheck.available
                      ? `✓ /${slugCheck.slug} tersedia`
                      : `✕ ${slugCheck.reason || "Slug tidak tersedia"}`}
                  </span>
                )}
              </div>

              {/* Theme Preset Selector */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="theme_preset"
                  className="text-xs font-medium text-zinc-700"
                >
                  Tema Awal (v1.1)
                </label>
                <select
                  id="theme_preset"
                  required
                  value={newPresetId}
                  onChange={(e) => setNewPresetId(e.target.value)}
                  className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900"
                >
                  {themePacks.map((pack) => {
                    const locked =
                      pack.tier_required === "premium" && !allowPastel;
                    return (
                      <optgroup
                        key={pack.id}
                        label={`${pack.name}${locked ? " (Premium)" : ""}`}
                      >
                        {pack.presets.map((preset) => (
                          <option
                            key={preset.id}
                            value={preset.id}
                            disabled={locked}
                          >
                            {preset.name}
                            {locked ? " — Butuh Premium" : ""}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>

              {/* Optional Linked Business Card */}
              {newType === "personal" && businessCards.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="linked_card"
                    className="text-xs font-medium text-zinc-700"
                  >
                    Tautkan ke Business Card (opsional)
                  </label>
                  <select
                    id="linked_card"
                    value={newLinkedId}
                    onChange={(e) => setNewLinkedId(e.target.value)}
                    className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  >
                    <option value="">Tidak ditautkan</option>
                    {businessCards.map((bc) => (
                      <option key={bc.id} value={bc.id}>
                        /{bc.slug} — {bc.card_data.display_name || "Business"}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-[42px] px-4 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    creating || (slugCheck !== null && !slugCheck.available)
                  }
                  className="min-h-[42px] px-4 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
                >
                  {creating ? "Membuat..." : "Buat & Buka Studio"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
    </div>
  );
}
