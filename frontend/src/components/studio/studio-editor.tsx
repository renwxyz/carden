"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  BusinessCardData,
  Card,
  CardLink,
  CardLinkKind,
  CardSocial,
  DirectChannel,
  Entitlement,
  MediaAsset,
  PersonalCardData,
  SlugAvailability,
  SocialPlatform,
  ThemeOverrides,
  ThemePack,
  ThemePreset,
} from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";
import { contrastRatio, isValidHexColor } from "@/lib/wcag";
import {
  resolveTheme,
  SolidCard3D,
  type CardEditTarget,
  type SolidCard3DHandle,
} from "@/components/card-3d";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const LINK_KINDS: Array<{ id: CardLinkKind; label: string }> = [
  { id: "portfolio", label: "Portfolio" },
  { id: "calendar", label: "Jadwal" },
  { id: "book", label: "Catatan" },
  { id: "download", label: "Unduhan" },
  { id: "custom", label: "Lainnya" },
];

const SOCIAL_PLATFORMS: Array<{ id: SocialPlatform; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "youtube", label: "YouTube" },
  { id: "x", label: "X" },
  { id: "github", label: "GitHub" },
  { id: "email", label: "Email" },
];

const CHANNEL_KINDS: Array<{
  id: DirectChannel["kind"];
  defaultLabel: string;
  placeholder: string;
}> = [
  { id: "phone", defaultLabel: "TEL", placeholder: "+62 812-3456-7890" },
  { id: "email", defaultLabel: "MAIL", placeholder: "nama@domain.id" },
  { id: "web", defaultLabel: "WEB", placeholder: "domain.id" },
  { id: "whatsapp", defaultLabel: "WA", placeholder: "+62 812-3456-7890" },
];

const STATUS_SUGGESTIONS = ["Open to collab", "Available", "Hiring", "Busy"];

type SheetTarget = CardEditTarget | { kind: "theme" };

interface DraftLink {
  id: string;
  kind: CardLinkKind;
  title: string;
  subtitle: string;
  url: string;
  is_primary: boolean;
}

interface DraftSocial {
  id: string;
  platform: SocialPlatform;
  handle_or_url: string;
}

interface StudioEditorProps {
  initialCard: Card;
  themePacks: ThemePack[];
  businessCards: Card[];
  entitlement: Entitlement;
  onCardSynced: (updated: Card) => void;
}

function toDraftLinks(links: CardLink[]): DraftLink[] {
  return (links || []).map((l) => ({
    id: l.id,
    kind: l.kind || "custom",
    title: l.title || "",
    subtitle: l.subtitle || "",
    url: l.url || "",
    is_primary: Boolean(l.is_primary),
  }));
}

function toDraftSocials(socials: CardSocial[]): DraftSocial[] {
  return (socials || []).map((s) => ({
    id: s.id,
    platform: s.platform,
    handle_or_url: s.handle_or_url || "",
  }));
}

function buildDefaultHref(kind: DirectChannel["kind"], value: string): string {
  const v = value.trim();
  if (!v) return "";
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  switch (kind) {
    case "phone":
      return `tel:${v.replace(/[^\d+]/g, "")}`;
    case "email":
      return `mailto:${v}`;
    case "whatsapp":
      return `https://wa.me/${v.replace(/[^\d]/g, "")}`;
    case "web":
      return `https://${v}`;
  }
}

export function StudioEditor({
  initialCard,
  themePacks,
  businessCards,
  entitlement,
  onCardSynced,
}: StudioEditorProps) {
  const cardRef = useRef<SolidCard3DHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [studioMode, setStudioMode] = useState<"edit" | "preview">("edit");
  const [faceSide, setFaceSide] = useState<"front" | "back">("front");
  const [activeSheet, setActiveSheet] = useState<SheetTarget | null>(null);

  // Core card draft state
  const [slug, setSlug] = useState(initialCard.slug);
  const [themePresetId, setThemePresetId] = useState(
    initialCard.theme_preset_id
  );
  const [linkedCardId, setLinkedCardId] = useState<string>(
    initialCard.linked_card_id || ""
  );
  const [isPublished, setIsPublished] = useState(initialCard.is_published);

  const initialPersonal = (initialCard.card_data || {}) as PersonalCardData;
  const initialBusiness = (initialCard.card_data || {}) as BusinessCardData;

  const [avatarUrl, setAvatarUrl] = useState(
    initialCard.card_data?.avatar_url || ""
  );
  const [displayName, setDisplayName] = useState(
    initialCard.card_data?.display_name || ""
  );
  const [headline, setHeadline] = useState(
    initialCard.card_data?.headline || ""
  );

  // Personal fields
  const [handle, setHandle] = useState(initialPersonal.handle || "");
  const [affiliation, setAffiliation] = useState(
    initialPersonal.affiliation || ""
  );
  const [statusBadge, setStatusBadge] = useState(initialPersonal.status || "");
  const [tags, setTags] = useState<string[]>(
    (initialPersonal.tags || []).slice(0, 3)
  );
  const [bio, setBio] = useState(initialPersonal.bio || "");

  // Business fields
  const [monogram, setMonogram] = useState(initialBusiness.monogram || "");
  const [company, setCompany] = useState(initialBusiness.company || "");
  const [metaFooter, setMetaFooter] = useState(
    initialBusiness.meta_footer || ""
  );
  const [directChannels, setDirectChannels] = useState<DirectChannel[]>(
    initialBusiness.direct_channels || []
  );

  // Links & Socials
  const [links, setLinks] = useState<DraftLink[]>(
    toDraftLinks(initialCard.links)
  );
  const [socials, setSocials] = useState<DraftSocial[]>(
    toDraftSocials(initialCard.socials)
  );

  // Premium Theme Overrides
  const [overrides, setOverrides] = useState<ThemeOverrides>(
    initialCard.theme_overrides || {}
  );

  // Temporary "Add new item" input state inside sheets
  const [newTagInput, setNewTagInput] = useState("");
  const [newLinkDraft, setNewLinkDraft] = useState<Omit<DraftLink, "id">>({
    kind: "portfolio",
    title: "",
    subtitle: "",
    url: "",
    is_primary: false,
  });
  const [newSocialDraft, setNewSocialDraft] = useState<{
    platform: SocialPlatform;
    handle_or_url: string;
  }>({ platform: "instagram", handle_or_url: "" });
  const [newChannelDraft, setNewChannelDraft] = useState<DirectChannel>({
    kind: "phone",
    label: "TEL",
    value: "",
    href: "",
  });

  // Feedback states
  const [slugCheck, setSlugCheck] = useState<SlugAvailability | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
    details?: Record<string, string>;
  } | null>(null);

  const isPersonal = initialCard.card_type === "personal";
  const isSuspended = initialCard.moderation_status === "suspended";

  const allPresets = useMemo<ThemePreset[]>(
    () => themePacks.flatMap((p) => p.presets),
    [themePacks]
  );

  const activePreset = useMemo(
    () =>
      allPresets.find((p) => p.id === themePresetId) ||
      initialCard.theme_preset ||
      null,
    [allPresets, themePresetId, initialCard.theme_preset]
  );

  const resolvedTheme = useMemo(
    () => resolveTheme(activePreset, overrides),
    [activePreset, overrides]
  );

  // Debounced live slug check
  useEffect(() => {
    const cleaned = slug.trim().toLowerCase();
    if (cleaned === initialCard.slug || cleaned.length < 3) {
      return;
    }

    const timer = setTimeout(() => {
      apiRequest<SlugAvailability>(
        `/api/v1/cards/slug-availability?slug=${encodeURIComponent(
          cleaned
        )}&exclude_card_id=${encodeURIComponent(initialCard.id)}`,
        { auth: true }
      )
        .then(({ data }) => setSlugCheck(data))
        .catch(() => setSlugCheck(null));
    }, 350);

    return () => clearTimeout(timer);
  }, [slug, initialCard.slug, initialCard.id]);

  // Build live card_data for 3D card preview
  const liveCardData = useMemo<PersonalCardData | BusinessCardData>(() => {
    if (isPersonal) {
      const cleanTags = tags.map((t) => t.trim()).filter(Boolean).slice(0, 3);
      return {
        ...(avatarUrl.trim() ? { avatar_url: avatarUrl.trim() } : {}),
        ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
        ...(handle.trim() ? { handle: handle.trim() } : {}),
        ...(headline.trim() ? { headline: headline.trim() } : {}),
        ...(affiliation.trim() ? { affiliation: affiliation.trim() } : {}),
        ...(statusBadge.trim() ? { status: statusBadge.trim() } : {}),
        ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
        ...(bio.trim() ? { bio: bio.trim() } : {}),
      };
    }

    const cleanChannels = directChannels.filter(
      (c) => c.label.trim() && c.value.trim() && c.href.trim()
    );
    return {
      ...(avatarUrl.trim() ? { avatar_url: avatarUrl.trim() } : {}),
      ...(monogram.trim() ? { monogram: monogram.trim().toUpperCase() } : {}),
      ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
      ...(headline.trim() ? { headline: headline.trim() } : {}),
      ...(company.trim() ? { company: company.trim() } : {}),
      ...(metaFooter.trim() ? { meta_footer: metaFooter.trim() } : {}),
      ...(cleanChannels.length > 0 ? { direct_channels: cleanChannels } : {}),
    };
  }, [
    isPersonal,
    avatarUrl,
    displayName,
    handle,
    headline,
    affiliation,
    statusBadge,
    tags,
    bio,
    monogram,
    company,
    metaFooter,
    directChannels,
  ]);

  const previewLinks = useMemo<CardLink[]>(
    () =>
      links
        .filter((l) => l.title.trim())
        .map((l, idx) => ({
          id: l.id,
          card_id: initialCard.id,
          kind: l.kind,
          title: l.title,
          subtitle: l.subtitle,
          url: l.url || "#",
          is_primary: l.is_primary,
          sort_order: idx,
        })),
    [links, initialCard.id]
  );

  const previewSocials = useMemo<CardSocial[]>(
    () =>
      socials
        .filter((s) => s.handle_or_url.trim())
        .map((s, idx) => ({
          id: s.id,
          card_id: initialCard.id,
          platform: s.platform,
          handle_or_url: s.handle_or_url,
          sort_order: idx,
        })),
    [socials, initialCard.id]
  );

  const linkedCardSummary = useMemo(() => {
    if (!isPersonal || !linkedCardId) return null;
    const found = businessCards.find((bc) => bc.id === linkedCardId);
    if (!found) return initialCard.linked_card || null;
    const bd = found.card_data as BusinessCardData;
    return {
      id: found.id,
      slug: found.slug,
      card_type: found.card_type,
      display_name: bd.display_name || found.slug,
      company: bd.company,
    };
  }, [isPersonal, linkedCardId, businessCards, initialCard.linked_card]);

  // Live WCAG 2.2 checks for Premium overrides
  const wcagChecks = useMemo(() => {
    const base = activePreset?.tokens;
    const cardBg = base?.card_bg || "#FFFFFF";
    const effAccent =
      overrides.accent && isValidHexColor(overrides.accent)
        ? overrides.accent
        : base?.accent || "#111827";
    const effCtaBg =
      overrides.cta_bg && isValidHexColor(overrides.cta_bg)
        ? overrides.cta_bg
        : base?.cta_bg || "#111827";
    const effCtaInk =
      overrides.cta_ink && isValidHexColor(overrides.cta_ink)
        ? overrides.cta_ink
        : base?.cta_ink || "#FFFFFF";
    const effChipBg =
      overrides.chip_bg && isValidHexColor(overrides.chip_bg)
        ? overrides.chip_bg
        : base?.chip_bg || "#F4F5F7";
    const ink = base?.ink || "#111827";

    return {
      accent: contrastRatio(effAccent, cardBg),
      cta: contrastRatio(effCtaInk, effCtaBg),
      chip: contrastRatio(ink, effChipBg),
    };
  }, [activePreset, overrides]);

  // Open an on-card edit target cleanly
  const handleSelectEditTarget = (target: CardEditTarget) => {
    setBanner(null);
    if (target.kind === "add_tag") {
      setNewTagInput("");
    } else if (target.kind === "add_link") {
      setNewLinkDraft({
        kind: "portfolio",
        title: "",
        subtitle: "",
        url: "",
        is_primary: links.length === 0,
      });
    } else if (target.kind === "add_social") {
      const used = new Set(socials.map((s) => s.platform));
      const firstAvailable =
        SOCIAL_PLATFORMS.find((p) => !used.has(p.id))?.id || "instagram";
      setNewSocialDraft({ platform: firstAvailable, handle_or_url: "" });
    } else if (target.kind === "add_channel") {
      const usedKinds = new Set(directChannels.map((c) => c.kind));
      const nextKind =
        CHANNEL_KINDS.find((c) => !usedKinds.has(c.id)) || CHANNEL_KINDS[0];
      setNewChannelDraft({
        kind: nextKind.id,
        label: nextKind.defaultLabel,
        value: "",
        href: "",
      });
    }
    setActiveSheet(target);
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBanner({ type: "error", text: "Ukuran gambar maksimal 2 MB." });
      return;
    }

    setUploading(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "avatar");
      fd.append("card_id", initialCard.id);

      const { data } = await apiRequest<MediaAsset>("/api/v1/media/upload", {
        method: "POST",
        auth: true,
        formData: fd,
      });
      setAvatarUrl(data.public_url);
      setBanner({
        type: "success",
        text: "Foto profil diunggah. Klik Simpan untuk menyimpan perubahan kartu.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.message : "Gagal mengunggah foto.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleReset = () => {
    setSlug(initialCard.slug);
    setThemePresetId(initialCard.theme_preset_id);
    setLinkedCardId(initialCard.linked_card_id || "");
    setIsPublished(initialCard.is_published);
    setAvatarUrl(initialCard.card_data?.avatar_url || "");
    setDisplayName(initialCard.card_data?.display_name || "");
    setHeadline(initialCard.card_data?.headline || "");
    setHandle(initialPersonal.handle || "");
    setAffiliation(initialPersonal.affiliation || "");
    setStatusBadge(initialPersonal.status || "");
    setTags((initialPersonal.tags || []).slice(0, 3));
    setBio(initialPersonal.bio || "");
    setMonogram(initialBusiness.monogram || "");
    setCompany(initialBusiness.company || "");
    setMetaFooter(initialBusiness.meta_footer || "");
    setDirectChannels(initialBusiness.direct_channels || []);
    setLinks(toDraftLinks(initialCard.links));
    setSocials(toDraftSocials(initialCard.socials));
    setOverrides(initialCard.theme_overrides || {});
    setSlugCheck(null);
    setActiveSheet(null);
    setBanner({
      type: "success",
      text: "Perubahan direset ke versi tersimpan terakhir.",
    });
  };

  const saveAllChanges = async (): Promise<Card | null> => {
    setSaving(true);
    setBanner(null);

    try {
      const cleanOverrides: ThemeOverrides = {};
      if (entitlement.allow_theme_overrides) {
        if (overrides.accent?.trim())
          cleanOverrides.accent = overrides.accent.trim();
        if (overrides.cta_bg?.trim())
          cleanOverrides.cta_bg = overrides.cta_bg.trim();
        if (overrides.cta_ink?.trim())
          cleanOverrides.cta_ink = overrides.cta_ink.trim();
        if (overrides.chip_bg?.trim())
          cleanOverrides.chip_bg = overrides.chip_bg.trim();
        if (typeof overrides.show_charm === "boolean") {
          cleanOverrides.show_charm = overrides.show_charm;
        }
      }

      const patchBody: Record<string, unknown> = {
        slug: slug.trim().toLowerCase(),
        theme_preset_id: themePresetId,
        card_data: liveCardData,
        theme_overrides: cleanOverrides,
      };
      if (isPersonal) {
        patchBody.linked_card_id = linkedCardId || null;
      }

      const { data: updatedCard } = await apiRequest<Card>(
        `/api/v1/cards/${initialCard.id}`,
        {
          method: "PATCH",
          auth: true,
          body: patchBody,
        }
      );

      let finalLinks = updatedCard.links;
      let finalSocials = updatedCard.socials;

      if (isPersonal) {
        const cleanLinks = links
          .filter((l) => l.title.trim() && l.url.trim())
          .slice(0, 3)
          .map((l, idx) => ({
            kind: l.kind,
            title: l.title.trim(),
            subtitle: l.subtitle.trim(),
            url: l.url.trim(),
            is_primary: l.is_primary,
            sort_order: idx,
          }));

        const linksRes = await apiRequest<CardLink[]>(
          `/api/v1/cards/${initialCard.id}/links`,
          {
            method: "PUT",
            auth: true,
            body: { links: cleanLinks },
          }
        );
        finalLinks = linksRes.data || [];

        const cleanSocials = socials
          .filter((s) => s.handle_or_url.trim())
          .slice(0, 5)
          .map((s, idx) => ({
            platform: s.platform,
            handle_or_url: s.handle_or_url.trim(),
            sort_order: idx,
          }));

        const socialsRes = await apiRequest<CardSocial[]>(
          `/api/v1/cards/${initialCard.id}/socials`,
          {
            method: "PUT",
            auth: true,
            body: { socials: cleanSocials },
          }
        );
        finalSocials = socialsRes.data || [];
      }

      const synced: Card = {
        ...updatedCard,
        links: finalLinks,
        socials: finalSocials,
      };
      onCardSynced(synced);
      setBanner({ type: "success", text: "Perubahan kartu berhasil disimpan." });
      return synced;
    } catch (err) {
      if (err instanceof ApiError) {
        setBanner({
          type: "error",
          text: err.message,
          details: err.details,
        });
      } else {
        setBanner({ type: "error", text: "Gagal menyimpan perubahan kartu." });
      }
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async () => {
    setPublishing(true);
    try {
      const saved = await saveAllChanges();
      if (!saved) return;

      const { data } = await apiRequest<Card>(
        `/api/v1/cards/${initialCard.id}/publish`,
        {
          method: "PATCH",
          auth: true,
          body: { is_published: !isPublished },
        }
      );
      setIsPublished(data.is_published);
      onCardSynced(data);
      setBanner({
        type: "success",
        text: data.is_published
          ? `Kartu dipublikasikan! Publik dapat membuka /${data.slug}`
          : "Kartu dikembalikan ke mode Draft.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mengubah status publikasi.",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteCard = async () => {
    if (
      !window.confirm(
        `Hapus kartu /${slug || initialCard.slug}? Tindakan ini permanen.`
      )
    ) {
      return;
    }
    setDeleting(true);
    setBanner(null);
    try {
      await apiRequest(`/api/v1/cards/${initialCard.id}`, {
        method: "DELETE",
        auth: true,
      });
      router.replace("/dashboard");
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError ? err.message : "Gagal menghapus kartu.",
      });
      setDeleting(false);
    }
  };

  const t = resolvedTheme.tokens;
  const activeCardTarget: CardEditTarget | null =
    activeSheet && activeSheet.kind !== "theme" ? activeSheet : null;

  const isEditing = studioMode === "edit";

  return (
    <div
      className="min-h-[100dvh] flex flex-col transition-colors duration-300 relative overflow-x-hidden"
      style={{
        backgroundColor: t.stage_bg,
        color: t.page_ink,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${
          resolvedTheme.isDarkStage
            ? "rgba(255,255,255,0.04)"
            : "rgba(255,255,255,0.72)"
        } 0%, transparent 65%), radial-gradient(${t.canvas_dot} 1px, transparent 1px)`,
        backgroundSize: "100% 100%, 22px 22px",
      }}
    >
      {/* Hidden File Input for Avatar Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleUploadAvatar(e)}
        className="hidden"
      />

      {/* Minimal Floating Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200/80 text-zinc-900 px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/dashboard"
            aria-label="Kembali ke Dashboard"
            className="min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 transition shrink-0"
          >
            <span>←</span>
            <span className="hidden sm:inline">Dashboard</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setStudioMode("edit");
              setActiveSheet({ kind: "slug" });
            }}
            className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 hover:bg-zinc-200/80 text-xs font-mono-jb text-zinc-800 truncate max-w-[130px] sm:max-w-[200px] transition cursor-pointer"
            title="Ubah slug publik"
          >
            /{slug || initialCard.slug}
          </button>
        </div>

        {/* Mode Toggle: Edit vs Preview */}
        <div className="flex items-center p-0.5 rounded-xl bg-zinc-100 border border-zinc-200/80 shrink-0">
          <button
            type="button"
            onClick={() => setStudioMode("edit")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              isEditing
                ? "bg-zinc-950 text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioMode("preview");
              setActiveSheet(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              !isEditing
                ? "bg-zinc-950 text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Preview
          </button>
        </div>

        {/* Desktop Explicit Actions: Reset, Simpan, Publish */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || publishing}
            className="min-h-[36px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 transition cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => void saveAllChanges()}
            disabled={saving || publishing}
            className="min-h-[36px] px-3.5 rounded-lg border border-zinc-900 bg-white text-xs font-semibold text-zinc-950 hover:bg-zinc-50 disabled:opacity-45 transition cursor-pointer"
          >
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
          <button
            type="button"
            disabled={isSuspended || saving || publishing}
            onClick={() => void handleTogglePublish()}
            className="min-h-[36px] px-3.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-45 transition cursor-pointer"
          >
            {publishing
              ? "Proses..."
              : isPublished
              ? "Unpublish"
              : "Publish"}
          </button>
        </div>
      </header>

      {/* Floating Feedback Banner */}
      {banner && (
        <div className="fixed top-16 inset-x-0 z-40 px-4 pointer-events-none flex justify-center">
          <div
            className={`pointer-events-auto max-w-md w-full px-4 py-2.5 rounded-xl border shadow-lg text-xs flex items-start justify-between gap-3 ${
              banner.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            <div>
              <p className="font-medium">{banner.text}</p>
              {banner.details && (
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-[11px]">
                  {Object.entries(banner.details).map(([k, v]) => (
                    <li key={k}>
                      <span className="font-mono-jb">{k}</span>: {v}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs opacity-60 hover:opacity-100 cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Canvas-First 3D Stage */}
      <main
        className={`flex-1 flex flex-col items-center justify-center px-3 sm:px-4 pt-4 transition-all duration-300 ${
          activeSheet
            ? "pb-[52dvh] lg:pb-24 lg:pr-[400px]"
            : "pb-44 sm:pb-28"
        }`}
      >
        {isEditing && !activeSheet && (
          <p className="mb-3 t-caption opacity-70 text-center">
            Ketuk ikon pensil atau tombol + di kartu untuk mengedit langsung
          </p>
        )}

        <SolidCard3D
          ref={cardRef}
          cardType={initialCard.card_type}
          slug={slug || initialCard.slug}
          canonicalUrl={`${APP_BASE_URL}/${slug || initialCard.slug}`}
          cardData={liveCardData}
          themePreset={activePreset}
          themeOverrides={overrides}
          links={previewLinks}
          socials={previewSocials}
          linkedCard={linkedCardSummary}
          onFaceChange={setFaceSide}
          disableTapToFlip={isEditing}
          editor={
            isEditing
              ? {
                  activeTarget: activeCardTarget,
                  onEdit: handleSelectEditTarget,
                }
              : undefined
          }
          callbacks={{
            onLinkClick: () => {},
            onSocialClick: () => {},
            onSwitchCard: () => {},
          }}
        />
      </main>

      {/* Floating Bottom Dock (Hidden on Mobile while a Bottom Sheet is open) */}
      <div
        className={`fixed bottom-0 inset-x-0 z-30 px-3 pt-2 pb-3 pointer-events-none transition-all ${
          activeSheet ? "hidden lg:flex" : "flex"
        } flex-col items-center gap-2`}
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        {/* Row 1: Face Switcher + Theme + Slug Dock */}
        <div className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-zinc-200 shadow-lg text-zinc-900">
          <div className="flex items-center p-0.5 rounded-xl bg-zinc-100">
            <button
              type="button"
              onClick={() => cardRef.current?.flipTo("front")}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition cursor-pointer ${
                faceSide === "front"
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Depan
            </button>
            <button
              type="button"
              onClick={() => cardRef.current?.flipTo("back")}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition cursor-pointer ${
                faceSide === "back"
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Belakang
            </button>
          </div>

          <div className="w-px h-5 bg-zinc-200 mx-0.5" />

          <button
            type="button"
            onClick={() => {
              setStudioMode("edit");
              setActiveSheet(
                activeSheet?.kind === "theme" ? null : { kind: "theme" }
              );
            }}
            className={`min-h-[36px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              activeSheet?.kind === "theme"
                ? "bg-zinc-950 text-white"
                : "hover:bg-zinc-100 text-zinc-800"
            }`}
          >
            <span
              className="w-3 h-3 rounded-full border border-black/20 shrink-0"
              style={{ backgroundColor: t.swatch }}
            />
            <span>Tema</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStudioMode("edit");
              setActiveSheet(
                activeSheet?.kind === "slug" ? null : { kind: "slug" }
              );
            }}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition cursor-pointer ${
              activeSheet?.kind === "slug"
                ? "bg-zinc-950 text-white"
                : "hover:bg-zinc-100 text-zinc-800"
            }`}
          >
            URL
          </button>

          {isPublished && !isSuspended && (
            <Link
              href={`/${slug || initialCard.slug}`}
              target="_blank"
              className="min-h-[36px] px-3 rounded-xl text-xs font-medium text-indigo-700 hover:bg-indigo-50 inline-flex items-center transition"
            >
              Publik ↗
            </Link>
          )}

          <div className="h-5 w-px bg-zinc-200 mx-0.5" />

          <button
            type="button"
            disabled={saving || publishing || deleting}
            onClick={() => void handleDeleteCard()}
            aria-label="Hapus kartu"
            title="Hapus kartu"
            className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 inline-flex items-center gap-1 transition cursor-pointer"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
            <span className="hidden sm:inline">
              {deleting ? "Menghapus..." : "Hapus"}
            </span>
          </button>
        </div>

        {/* Row 2: Mobile Explicit Save / Reset / Publish Bar */}
        <div className="sm:hidden pointer-events-auto w-full max-w-sm flex items-center gap-2 p-2 rounded-2xl bg-white/95 backdrop-blur-md border border-zinc-200 shadow-lg">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || publishing}
            className="min-h-[42px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 transition cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => void saveAllChanges()}
            disabled={saving || publishing}
            className="flex-1 min-h-[42px] px-3 rounded-xl border border-zinc-900 bg-white text-xs font-semibold text-zinc-950 hover:bg-zinc-50 disabled:opacity-45 transition cursor-pointer"
          >
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
          <button
            type="button"
            disabled={isSuspended || saving || publishing}
            onClick={() => void handleTogglePublish()}
            className="flex-1 min-h-[42px] px-3 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-45 transition cursor-pointer"
          >
            {publishing
              ? "Proses..."
              : isPublished
              ? "Unpublish"
              : "Publish"}
          </button>
        </div>
      </div>

      {/* Contextual Half-Screen Bottom Sheet (Mobile) / Floating Side Sheet (Desktop lg+) */}
      {activeSheet && (
        <>
          {/* Mobile tap-outside dismiss backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setActiveSheet(null)}
            className="lg:hidden fixed inset-0 z-30 bg-black/20"
          />
          <aside
            aria-label="Editor Bagian Kartu"
            className="fixed z-40 inset-x-0 bottom-0 lg:inset-x-auto lg:right-5 lg:top-20 lg:bottom-5 lg:w-[370px] bg-white text-zinc-900 rounded-t-3xl lg:rounded-2xl border-t lg:border border-zinc-200 shadow-2xl flex flex-col max-h-[72dvh] lg:max-h-none"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
          {/* Mobile Drag Handle */}
          <div className="pt-2.5 pb-1 flex justify-center lg:hidden">
            <div className="w-10 h-1 rounded-full bg-zinc-300" />
          </div>

          {/* Sheet Header */}
          <div className="px-5 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 shrink-0">
            <h2 className="text-sm font-semibold text-zinc-950">
              {getSheetTitle(activeSheet)}
            </h2>
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="min-h-[32px] px-3 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
            >
              Selesai
            </button>
          </div>

          {/* Sheet Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* AVATAR */}
            {activeSheet.kind === "avatar" && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
                  >
                    {uploading
                      ? "Mengunggah..."
                      : avatarUrl
                      ? "Ganti Foto dari Galeri"
                      : "Upload Foto Profil"}
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="min-h-[44px] px-3.5 rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500">
                  Format JPEG, PNG, atau WebP (maks. 2 MB).
                </p>

                {resolvedTheme.isPastel && entitlement.allow_theme_overrides && (
                  <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 cursor-pointer">
                    <span className="text-xs font-medium text-zinc-800">
                      Tampilkan Pastel Charm di Avatar
                    </span>
                    <input
                      type="checkbox"
                      checked={
                        overrides.show_charm !== undefined
                          ? overrides.show_charm
                          : true
                      }
                      onChange={(e) =>
                        setOverrides((prev) => ({
                          ...prev,
                          show_charm: e.target.checked,
                        }))
                      }
                    />
                  </label>
                )}
              </div>
            )}

            {/* STATUS BADGE */}
            {activeSheet.kind === "status" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={32}
                  value={statusBadge}
                  onChange={(e) => setStatusBadge(e.target.value)}
                  placeholder="mis. Open to collab"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusBadge(s)}
                      className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 text-[11px] text-zinc-700 cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {statusBadge && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusBadge("");
                      setActiveSheet(null);
                    }}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Hapus status badge
                  </button>
                )}
              </div>
            )}

            {/* DISPLAY NAME */}
            {activeSheet.kind === "display_name" && (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nadia Kusuma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <p className="text-[11px] text-zinc-500">
                  Nama utama yang tampil di sisi depan kartu.
                </p>
              </div>
            )}

            {/* HANDLE */}
            {activeSheet.kind === "handle" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={50}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@nadiakusuma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {handle && (
                  <button
                    type="button"
                    onClick={() => {
                      setHandle("");
                      setActiveSheet(null);
                    }}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Hapus handle
                  </button>
                )}
              </div>
            )}

            {/* HEADLINE */}
            {activeSheet.kind === "headline" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={100}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder={
                    isPersonal
                      ? "Creative Director & Brand Strategist"
                      : "Founder & Product Engineer"
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {headline && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeadline("");
                      setActiveSheet(null);
                    }}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Kosongkan baris ini
                  </button>
                )}
              </div>
            )}

            {/* AFFILIATION */}
            {activeSheet.kind === "affiliation" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  placeholder="Studio Karsa · Jakarta"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {affiliation && (
                  <button
                    type="button"
                    onClick={() => {
                      setAffiliation("");
                      setActiveSheet(null);
                    }}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Hapus afiliasi
                  </button>
                )}
              </div>
            )}

            {/* EDIT EXISTING TAG */}
            {activeSheet.kind === "tag" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={24}
                  value={tags[activeSheet.index] || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTags((prev) =>
                      prev.map((item, i) =>
                        i === activeSheet.index ? val : item
                      )
                    );
                  }}
                  placeholder="mis. Product"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    setTags((prev) =>
                      prev.filter((_, i) => i !== activeSheet.index)
                    );
                    setActiveSheet(null);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Hapus Tag Ini
                </button>
              </div>
            )}

            {/* ADD NEW TAG */}
            {activeSheet.kind === "add_tag" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newTagInput.trim();
                  if (!clean || tags.length >= 3) return;
                  setTags((prev) => [...prev, clean]);
                  setNewTagInput("");
                  setActiveSheet(null);
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  autoFocus
                  maxLength={24}
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  placeholder="mis. Branding, 3D Web, Go"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <button
                  type="submit"
                  disabled={!newTagInput.trim()}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-45 cursor-pointer"
                >
                  + Tambahkan ke Kartu
                </button>
              </form>
            )}

            {/* BIO */}
            {activeSheet.kind === "bio" && (
              <div className="space-y-3">
                <textarea
                  rows={3}
                  autoFocus
                  maxLength={220}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Ceritakan singkat tentang karya atau fokus Anda..."
                  className="w-full p-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{bio.length}/220 karakter</span>
                  {bio && (
                    <button
                      type="button"
                      onClick={() => {
                        setBio("");
                        setActiveSheet(null);
                      }}
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus bio
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* EDIT EXISTING LINK */}
            {activeSheet.kind === "link" && links[activeSheet.index] && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {LINK_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() =>
                        setLinks((prev) =>
                          prev.map((item, i) =>
                            i === activeSheet.index
                              ? { ...item, kind: k.id }
                              : item
                          )
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        links[activeSheet.index].kind === k.id
                          ? "bg-zinc-950 text-white"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    Judul Tautan
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={links[activeSheet.index].title}
                    onChange={(e) =>
                      setLinks((prev) =>
                        prev.map((item, i) =>
                          i === activeSheet.index
                            ? { ...item, title: e.target.value }
                            : item
                        )
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    URL Tujuan
                  </label>
                  <input
                    type="url"
                    value={links[activeSheet.index].url}
                    onChange={(e) =>
                      setLinks((prev) =>
                        prev.map((item, i) =>
                          i === activeSheet.index
                            ? { ...item, url: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="https://..."
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  />
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 cursor-pointer">
                  <span className="text-xs font-medium text-zinc-800">
                    Jadikan Tombol Utama (Primary CTA)
                  </span>
                  <input
                    type="checkbox"
                    checked={links[activeSheet.index].is_primary}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setLinks((prev) =>
                        prev.map((item, i) => ({
                          ...item,
                          is_primary: i === activeSheet.index ? checked : false,
                        }))
                      );
                    }}
                  />
                </label>

                <div className="flex items-center gap-2 pt-1">
                  {activeSheet.index > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const idx = activeSheet.index;
                        setLinks((prev) => {
                          const next = [...prev];
                          [next[idx - 1], next[idx]] = [
                            next[idx],
                            next[idx - 1],
                          ];
                          return next;
                        });
                        setActiveSheet({ kind: "link", index: idx - 1 });
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      ↑ Naik
                    </button>
                  )}
                  {activeSheet.index < links.length - 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const idx = activeSheet.index;
                        setLinks((prev) => {
                          const next = [...prev];
                          [next[idx + 1], next[idx]] = [
                            next[idx],
                            next[idx + 1],
                          ];
                          return next;
                        });
                        setActiveSheet({ kind: "link", index: idx + 1 });
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      ↓ Turun
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLinks((prev) =>
                        prev.filter((_, i) => i !== activeSheet.index)
                      );
                      setActiveSheet(null);
                    }}
                    className="ml-auto min-h-[38px] px-3 rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            )}

            {/* ADD NEW LINK */}
            {activeSheet.kind === "add_link" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newLinkDraft.title.trim() || !newLinkDraft.url.trim())
                    return;
                  setLinks((prev) => {
                    const cleared = newLinkDraft.is_primary
                      ? prev.map((l) => ({ ...l, is_primary: false }))
                      : prev;
                    return [
                      ...cleared,
                      {
                        id: `draft-link-${Date.now()}`,
                        ...newLinkDraft,
                        title: newLinkDraft.title.trim(),
                        url: newLinkDraft.url.trim(),
                      },
                    ];
                  });
                  setActiveSheet(null);
                }}
                className="space-y-3"
              >
                <div className="flex flex-wrap gap-1.5">
                  {LINK_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() =>
                        setNewLinkDraft((prev) => ({ ...prev, kind: k.id }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        newLinkDraft.kind === k.id
                          ? "bg-zinc-950 text-white"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={100}
                  value={newLinkDraft.title}
                  onChange={(e) =>
                    setNewLinkDraft((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  placeholder="Judul tautan (mis. Portofolio 2026)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <input
                  type="url"
                  required
                  value={newLinkDraft.url}
                  onChange={(e) =>
                    setNewLinkDraft((prev) => ({
                      ...prev,
                      url: e.target.value,
                    }))
                  }
                  placeholder="https://domain.id"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 cursor-pointer">
                  <span className="text-xs font-medium text-zinc-800">
                    Jadikan Tombol Utama (Primary CTA)
                  </span>
                  <input
                    type="checkbox"
                    checked={newLinkDraft.is_primary}
                    onChange={(e) =>
                      setNewLinkDraft((prev) => ({
                        ...prev,
                        is_primary: e.target.checked,
                      }))
                    }
                  />
                </label>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  + Tambahkan Tautan
                </button>
              </form>
            )}

            {/* EDIT EXISTING SOCIAL */}
            {activeSheet.kind === "social" && socials[activeSheet.index] && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {SOCIAL_PLATFORMS.map((p) => {
                    const takenByOther = socials.some(
                      (s, i) =>
                        i !== activeSheet.index && s.platform === p.id
                    );
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={takenByOther}
                        onClick={() =>
                          setSocials((prev) =>
                            prev.map((item, i) =>
                              i === activeSheet.index
                                ? { ...item, platform: p.id }
                                : item
                            )
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          socials[activeSheet.index].platform === p.id
                            ? "bg-zinc-950 text-white"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  autoFocus
                  value={socials[activeSheet.index].handle_or_url}
                  onChange={(e) =>
                    setSocials((prev) =>
                      prev.map((item, i) =>
                        i === activeSheet.index
                          ? { ...item, handle_or_url: e.target.value }
                          : item
                      )
                    )
                  }
                  placeholder="@username atau URL lengkap"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSocials((prev) =>
                      prev.filter((_, i) => i !== activeSheet.index)
                    );
                    setActiveSheet(null);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Hapus Akun Sosial
                </button>
              </div>
            )}

            {/* ADD NEW SOCIAL */}
            {activeSheet.kind === "add_social" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSocialDraft.handle_or_url.trim()) return;
                  setSocials((prev) => [
                    ...prev,
                    {
                      id: `draft-soc-${Date.now()}`,
                      platform: newSocialDraft.platform,
                      handle_or_url: newSocialDraft.handle_or_url.trim(),
                    },
                  ]);
                  setActiveSheet(null);
                }}
                className="space-y-3"
              >
                <div className="flex flex-wrap gap-1.5">
                  {SOCIAL_PLATFORMS.map((p) => {
                    const taken = socials.some((s) => s.platform === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={taken}
                        onClick={() =>
                          setNewSocialDraft((prev) => ({
                            ...prev,
                            platform: p.id,
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          newSocialDraft.platform === p.id
                            ? "bg-zinc-950 text-white"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newSocialDraft.handle_or_url}
                  onChange={(e) =>
                    setNewSocialDraft((prev) => ({
                      ...prev,
                      handle_or_url: e.target.value,
                    }))
                  }
                  placeholder="@username, email, atau nomor WA"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  + Tambahkan Ikon Sosial
                </button>
              </form>
            )}

            {/* LINKED BUSINESS CARD */}
            {activeSheet.kind === "linked_card" && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setLinkedCardId("");
                    setActiveSheet(null);
                  }}
                  className={`w-full p-3 rounded-xl border text-left text-xs font-medium cursor-pointer transition ${
                    !linkedCardId
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-200 hover:bg-zinc-50 text-zinc-800"
                  }`}
                >
                  Tidak ditautkan
                </button>
                {businessCards.map((bc) => {
                  const bd = bc.card_data as BusinessCardData;
                  const selected = linkedCardId === bc.id;
                  return (
                    <button
                      key={bc.id}
                      type="button"
                      onClick={() => {
                        setLinkedCardId(bc.id);
                        setActiveSheet(null);
                      }}
                      className={`w-full p-3 rounded-xl border text-left transition cursor-pointer ${
                        selected
                          ? "border-zinc-950 bg-zinc-950 text-white"
                          : "border-zinc-200 hover:bg-zinc-50 text-zinc-900"
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        {bd.display_name || bc.slug}
                      </div>
                      <div className="text-[11px] opacity-75 font-mono-jb mt-0.5">
                        /{bc.slug}
                        {bd.company ? ` · ${bd.company}` : ""}
                      </div>
                    </button>
                  );
                })}
                {businessCards.length === 0 && (
                  <p className="text-xs text-zinc-500">
                    Anda belum memiliki Business Card. Buat Business Card dulu
                    di Dashboard untuk menautkannya ke kartu ini.
                  </p>
                )}
              </div>
            )}

            {/* BUSINESS MONOGRAM */}
            {activeSheet.kind === "monogram" && (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  maxLength={4}
                  value={monogram}
                  onChange={(e) => setMonogram(e.target.value.toUpperCase())}
                  placeholder="CD"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm font-mono-jb uppercase focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <p className="text-[11px] text-zinc-500">
                  Inisial singkat (1–4 huruf) di bawah avatar Business Card.
                </p>
              </div>
            )}

            {/* BUSINESS COMPANY */}
            {activeSheet.kind === "company" && (
              <div className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Cardén Studio"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {company && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompany("");
                      setActiveSheet(null);
                    }}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Hapus nama perusahaan
                  </button>
                )}
              </div>
            )}

            {/* BUSINESS META FOOTER */}
            {activeSheet.kind === "meta_footer" && (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={metaFooter}
                  onChange={(e) => setMetaFooter(e.target.value)}
                  placeholder="JAKARTA · INDONESIA"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>
            )}

            {/* EDIT DIRECT CHANNEL */}
            {activeSheet.kind === "channel" &&
              directChannels[activeSheet.index] && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {CHANNEL_KINDS.map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() =>
                          setDirectChannels((prev) =>
                            prev.map((item, i) =>
                              i === activeSheet.index
                                ? {
                                    ...item,
                                    kind: k.id,
                                    label: k.defaultLabel,
                                    href: buildDefaultHref(k.id, item.value),
                                  }
                                : item
                            )
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                          directChannels[activeSheet.index].kind === k.id
                            ? "bg-zinc-950 text-white"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        {k.defaultLabel}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      Teks Tampil (Nomor / Email / Website)
                    </label>
                    <input
                      type="text"
                      autoFocus
                      value={directChannels[activeSheet.index].value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDirectChannels((prev) =>
                          prev.map((item, i) =>
                            i === activeSheet.index
                              ? {
                                  ...item,
                                  value: val,
                                  href: buildDefaultHref(item.kind, val),
                                }
                              : item
                          )
                        );
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      Tautan Aksi (otomatis terisi)
                    </label>
                    <input
                      type="text"
                      value={directChannels[activeSheet.index].href}
                      onChange={(e) =>
                        setDirectChannels((prev) =>
                          prev.map((item, i) =>
                            i === activeSheet.index
                              ? { ...item, href: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDirectChannels((prev) =>
                        prev.filter((_, i) => i !== activeSheet.index)
                      );
                      setActiveSheet(null);
                    }}
                    className="w-full min-h-[40px] rounded-xl border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Hapus Kontak Ini
                  </button>
                </div>
              )}

            {/* ADD DIRECT CHANNEL */}
            {activeSheet.kind === "add_channel" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newChannelDraft.value.trim()) return;
                  const finalHref =
                    newChannelDraft.href.trim() ||
                    buildDefaultHref(
                      newChannelDraft.kind,
                      newChannelDraft.value
                    );
                  setDirectChannels((prev) => [
                    ...prev,
                    {
                      ...newChannelDraft,
                      value: newChannelDraft.value.trim(),
                      href: finalHref,
                    },
                  ]);
                  setActiveSheet(null);
                }}
                className="space-y-3"
              >
                <div className="flex flex-wrap gap-1.5">
                  {CHANNEL_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() =>
                        setNewChannelDraft((prev) => ({
                          ...prev,
                          kind: k.id,
                          label: k.defaultLabel,
                          href: buildDefaultHref(k.id, prev.value),
                        }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        newChannelDraft.kind === k.id
                          ? "bg-zinc-950 text-white"
                          : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      {k.defaultLabel}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newChannelDraft.value}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewChannelDraft((prev) => ({
                      ...prev,
                      value: val,
                      href: buildDefaultHref(prev.kind, val),
                    }));
                  }}
                  placeholder={
                    CHANNEL_KINDS.find((c) => c.id === newChannelDraft.kind)
                      ?.placeholder || "Nilai kontak"
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  + Tambahkan Kontak
                </button>
              </form>
            )}

            {/* SLUG / PUBLIC URL */}
            {activeSheet.kind === "slug" && (
              <div className="space-y-2.5">
                <div className="flex items-center border border-zinc-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-zinc-900">
                  <span className="px-3 py-2.5 text-xs font-mono-jb bg-zinc-50 text-zinc-500 border-r border-zinc-200">
                    carden.id/
                  </span>
                  <input
                    type="text"
                    autoFocus
                    value={slug}
                    onChange={(e) => {
                      const next = e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, "");
                      setSlug(next);
                      if (next === initialCard.slug || next.length < 3) {
                        setSlugCheck(null);
                      }
                    }}
                    className="flex-1 min-h-[44px] px-3 text-sm font-mono-jb focus:outline-none"
                  />
                </div>
                {slugCheck && (
                  <p
                    className={`text-xs ${
                      slugCheck.available
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {slugCheck.available
                      ? `✓ /${slugCheck.slug} tersedia`
                      : `✕ ${slugCheck.reason}`}
                  </p>
                )}
                <p className="text-[11px] text-zinc-500">
                  QR Code pada Business Card otomatis mengikuti slug terbaru
                  ini.
                </p>
              </div>
            )}

            {/* THEME & PREMIUM WCAG OVERRIDES */}
            {activeSheet.kind === "theme" && (
              <div className="space-y-5">
                {themePacks.map((pack) => {
                  const locked =
                    pack.tier_required === "premium" &&
                    !entitlement.allow_pastel_pack;
                  return (
                    <div key={pack.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="t-mono font-mono-jb uppercase text-zinc-500">
                          {pack.name}
                        </span>
                        {locked && (
                          <Link
                            href="/dashboard/billing"
                            className="text-[11px] font-medium text-pink-700 hover:underline"
                          >
                            Upgrade Premium →
                          </Link>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {pack.presets.map((preset) => {
                          const selected = preset.id === themePresetId;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={locked}
                              onClick={() => setThemePresetId(preset.id)}
                              className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                selected
                                  ? "border-zinc-950 ring-2 ring-zinc-950/15 bg-zinc-50"
                                  : "border-zinc-200 hover:border-zinc-400 bg-white"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 mb-1.5">
                                <span
                                  className="w-4 h-4 rounded-full border border-black/15"
                                  style={{
                                    backgroundColor: preset.tokens.card_bg,
                                    boxShadow: `inset 0 0 0 2px ${preset.tokens.accent}`,
                                  }}
                                />
                                {locked && (
                                  <span className="text-[10px]">🔒</span>
                                )}
                              </div>
                              <div className="text-[11px] font-semibold text-zinc-900 truncate">
                                {preset.name}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Premium Color Overrides (WCAG 2.2) */}
                <div className="pt-4 border-t border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900">
                      Kustom Warna (WCAG 2.2)
                    </span>
                    {!entitlement.allow_theme_overrides ? (
                      <Link
                        href="/dashboard/billing"
                        className="text-[11px] font-medium text-pink-700 hover:underline"
                      >
                        Premium →
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOverrides({})}
                        className="text-[11px] text-zinc-500 hover:text-zinc-950 cursor-pointer"
                      >
                        Reset Warna
                      </button>
                    )}
                  </div>

                  {entitlement.allow_theme_overrides ? (
                    <div className="space-y-2.5">
                      {(
                        [
                          {
                            key: "accent",
                            label: "Aksen",
                            ratio: wcagChecks.accent,
                          },
                          {
                            key: "cta_bg",
                            label: "Tombol CTA",
                            ratio: wcagChecks.cta,
                          },
                          {
                            key: "cta_ink",
                            label: "Teks CTA",
                            ratio: wcagChecks.cta,
                          },
                          {
                            key: "chip_bg",
                            label: "Chip Tag",
                            ratio: wcagChecks.chip,
                          },
                        ] as const
                      ).map((field) => {
                        const val =
                          overrides[field.key] ||
                          activePreset?.tokens[field.key] ||
                          "#111827";
                        const pass =
                          field.ratio === null || field.ratio >= 4.5;
                        return (
                          <div
                            key={field.key}
                            className="flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="text-xs font-medium text-zinc-800">
                                {field.label}
                              </span>
                              {field.ratio !== null && (
                                <span
                                  className={`ml-2 text-[10px] font-mono-jb ${
                                    pass
                                      ? "text-emerald-700"
                                      : "text-red-600 font-semibold"
                                  }`}
                                >
                                  {field.ratio.toFixed(1)}:1
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={
                                  isValidHexColor(val) ? val : "#111827"
                                }
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                                className="w-8 h-8 rounded cursor-pointer border border-zinc-200"
                              />
                              <input
                                type="text"
                                value={overrides[field.key] || ""}
                                placeholder={
                                  activePreset?.tokens[field.key] || "#111827"
                                }
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                                className="w-22 px-2 py-1.5 rounded-lg border border-zinc-300 text-xs font-mono-jb"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">
                      Upgrade ke paket Premium untuk mengakses Pastel Pack dan
                      kustomisasi warna dengan validasi kontras WCAG 2.2.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
          </aside>
        </>
      )}
    </div>
  );
}

function getSheetTitle(target: SheetTarget): string {
  switch (target.kind) {
    case "avatar":
      return "Foto Profil";
    case "status":
      return "Status Badge";
    case "display_name":
      return "Nama Tampilan";
    case "handle":
      return "Handle (@username)";
    case "headline":
      return "Headline / Jabatan";
    case "affiliation":
      return "Afiliasi / Lokasi";
    case "tag":
      return "Ubah Tag";
    case "add_tag":
      return "Tambah Tag Baru";
    case "bio":
      return "Bio Singkat";
    case "link":
      return "Ubah Tautan";
    case "add_link":
      return "Tambah Tautan Baru";
    case "social":
      return "Ubah Akun Sosial";
    case "add_social":
      return "Tambah Akun Sosial";
    case "linked_card":
      return "Tautkan Business Card";
    case "monogram":
      return "Monogram";
    case "company":
      return "Perusahaan";
    case "meta_footer":
      return "Footer Lokasi / Domain";
    case "slug":
      return "URL Publik Kartu";
    case "channel":
      return "Ubah Kontak Langsung";
    case "add_channel":
      return "Tambah Kontak Langsung";
    case "theme":
      return "Tema & Warna v1.1";
  }
}
