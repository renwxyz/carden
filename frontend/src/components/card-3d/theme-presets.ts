import type {
  IconSet,
  ThemeOverrides,
  ThemePreset,
  ThemeTokens,
} from "@/types/api";

export const FALLBACK_THEME_PRESETS: Record<string, ThemePreset> = {
  "paper-light": {
    id: "22222222-2222-4222-8222-000000000001",
    pack_id: "11111111-1111-4111-8111-000000000001",
    pack_slug: "default-pack",
    tier_required: "free",
    slug: "paper-light",
    name: "Paper Light",
    tier_label: "Default · Freemium",
    font_display: "Inter",
    font_body: "Inter",
    font_meta: "JetBrains Mono",
    icon_set: "geo",
    card_radius_px: 12,
    inner_radius_px: 6,
    sort_order: 1,
    is_active: true,
    tokens: {
      swatch: "#1D4ED8",
      stage_bg: "#E5E7EB",
      canvas_dot: "rgba(17, 24, 39, 0.09)",
      page_ink: "#111827",
      card_bg: "#FFFFFF",
      surface_bg: "#F4F5F7",
      chip_bg: "#F4F5F7",
      ink: "#111827",
      accent: "#1D4ED8",
      muted: "#4B5563",
      border: "#E5E7EB",
      cta_bg: "#111827",
      cta_ink: "#FFFFFF",
      charm_bg: "#FFFFFF",
      motif: "",
      qr_fill: "#111827",
      edge_3d: { top: "#E5E7EB", side: "#D1D5DB", bottom: "#9CA3AF" },
    },
  },
  "obsidian-dark": {
    id: "22222222-2222-4222-8222-000000000002",
    pack_id: "11111111-1111-4111-8111-000000000001",
    pack_slug: "default-pack",
    tier_required: "free",
    slug: "obsidian-dark",
    name: "Obsidian Dark",
    tier_label: "Monochrome Dark · Freemium",
    font_display: "Inter",
    font_body: "Inter",
    font_meta: "JetBrains Mono",
    icon_set: "geo",
    card_radius_px: 12,
    inner_radius_px: 6,
    sort_order: 2,
    is_active: true,
    tokens: {
      swatch: "#111214",
      stage_bg: "#090A0C",
      canvas_dot: "rgba(243, 244, 246, 0.07)",
      page_ink: "#F3F4F6",
      card_bg: "#111214",
      surface_bg: "#1B1D21",
      chip_bg: "#1B1D21",
      ink: "#F3F4F6",
      accent: "#E5E7EB",
      muted: "#9CA3AF",
      border: "#262930",
      cta_bg: "#F3F4F6",
      cta_ink: "#111214",
      charm_bg: "#111214",
      motif: "",
      qr_fill: "#111214",
      edge_3d: { top: "#32363F", side: "#23262D", bottom: "#14161A" },
    },
  },
  "warm-stone": {
    id: "22222222-2222-4222-8222-000000000003",
    pack_id: "11111111-1111-4111-8111-000000000001",
    pack_slug: "default-pack",
    tier_required: "free",
    slug: "warm-stone",
    name: "Warm Stone",
    tier_label: "Warm Neutral · Freemium",
    font_display: "Inter",
    font_body: "Inter",
    font_meta: "JetBrains Mono",
    icon_set: "geo",
    card_radius_px: 12,
    inner_radius_px: 6,
    sort_order: 3,
    is_active: true,
    tokens: {
      swatch: "#7C4D33",
      stage_bg: "#E3DDD2",
      canvas_dot: "rgba(39, 35, 31, 0.10)",
      page_ink: "#27231F",
      card_bg: "#F7F4EF",
      surface_bg: "#EAE4DA",
      chip_bg: "#EAE4DA",
      ink: "#27231F",
      accent: "#7C4D33",
      muted: "#5C544C",
      border: "#D8D1C5",
      cta_bg: "#27231F",
      cta_ink: "#F7F4EF",
      charm_bg: "#F7F4EF",
      motif: "",
      qr_fill: "#27231F",
      edge_3d: { top: "#DDD6C9", side: "#C9C1B3", bottom: "#A9A091" },
    },
  },
  "strawberry-milk": {
    id: "22222222-2222-4222-8222-000000000004",
    pack_id: "11111111-1111-4111-8111-000000000002",
    pack_slug: "pastel-pack",
    tier_required: "premium",
    slug: "strawberry-milk",
    name: "Strawberry Milk",
    tier_label: "Coquette Minimal · Premium",
    font_display: "Fraunces",
    font_body: "Plus Jakarta Sans",
    font_meta: "Plus Jakarta Sans",
    icon_set: "strawberry",
    card_radius_px: 20,
    inner_radius_px: 12,
    sort_order: 1,
    is_active: true,
    tokens: {
      swatch: "#FF7AA2",
      stage_bg: "#FFF2F6",
      canvas_dot: "rgba(89, 28, 51, 0.11)",
      page_ink: "#591C33",
      card_bg: "#FFF7F9",
      surface_bg: "#FFE4EC",
      chip_bg: "#FFEAF0",
      ink: "#591C33",
      accent: "#8E284E",
      muted: "#7B3E55",
      border: "#F3CEDB",
      cta_bg: "#6E1E3B",
      cta_ink: "#FFF7F9",
      charm_bg: "#FFFFFF",
      motif: "polka-strawberry",
      qr_fill: "#591C33",
      edge_3d: { top: "#F7DCE4", side: "#EBC2D0", bottom: "#D6A4B6" },
    },
  },
  "matcha-butter": {
    id: "22222222-2222-4222-8222-000000000005",
    pack_id: "11111111-1111-4111-8111-000000000002",
    pack_slug: "pastel-pack",
    tier_required: "premium",
    slug: "matcha-butter",
    name: "Matcha & Butter",
    tier_label: "Soft Stationery · Premium",
    font_display: "Fraunces",
    font_body: "Plus Jakarta Sans",
    font_meta: "Plus Jakarta Sans",
    icon_set: "matcha",
    card_radius_px: 18,
    inner_radius_px: 10,
    sort_order: 2,
    is_active: true,
    tokens: {
      swatch: "#4A7C59",
      stage_bg: "#F1F5EC",
      canvas_dot: "rgba(35, 59, 44, 0.10)",
      page_ink: "#233B2C",
      card_bg: "#FCFBF4",
      surface_bg: "#E3F0DF",
      chip_bg: "#FFF3C4",
      ink: "#233B2C",
      accent: "#2F573D",
      muted: "#4A6353",
      border: "#D0DFC9",
      cta_bg: "#233B2C",
      cta_ink: "#FCFBF4",
      charm_bg: "#FFF3C4",
      motif: "gingham-matcha",
      qr_fill: "#233B2C",
      edge_3d: { top: "#E5EFE1", side: "#CEDCC8", bottom: "#B2C4AA" },
    },
  },
  "lavender-cloud": {
    id: "22222222-2222-4222-8222-000000000006",
    pack_id: "11111111-1111-4111-8111-000000000002",
    pack_slug: "pastel-pack",
    tier_required: "premium",
    slug: "lavender-cloud",
    name: "Lavender Cloud",
    tier_label: "Dreamy Pastel · Premium",
    font_display: "Quicksand",
    font_body: "Plus Jakarta Sans",
    font_meta: "Plus Jakarta Sans",
    icon_set: "lavender",
    card_radius_px: 20,
    inner_radius_px: 12,
    sort_order: 3,
    is_active: true,
    tokens: {
      swatch: "#6D4AFF",
      stage_bg: "#F2EEFC",
      canvas_dot: "rgba(49, 31, 84, 0.11)",
      page_ink: "#311F54",
      card_bg: "#F9F6FF",
      surface_bg: "#E9E0FF",
      chip_bg: "#F2ECFF",
      ink: "#311F54",
      accent: "#4F3585",
      muted: "#5D4A82",
      border: "#D9CCF5",
      cta_bg: "#412B6E",
      cta_ink: "#F9F6FF",
      charm_bg: "#FFF3C4",
      motif: "starry-lavender",
      qr_fill: "#311F54",
      edge_3d: { top: "#EAE2FC", side: "#D5C7F5", bottom: "#B9A7E3" },
    },
  },
};

export interface ResolvedTheme {
  slug: string;
  name: string;
  isPastel: boolean;
  isDarkStage: boolean;
  iconSet: IconSet;
  cardRadiusPx: number;
  innerRadiusPx: number;
  fontDisplayClass: string;
  fontBodyClass: string;
  fontMetaClass: string;
  fontSpec: string;
  motifClass: string;
  showCharm: boolean;
  tokens: ThemeTokens;
}

export function fontNameToClass(fontName: string): string {
  switch (fontName.trim().toLowerCase()) {
    case "fraunces":
      return "font-fraunces";
    case "quicksand":
      return "font-quicksand";
    case "plus jakarta sans":
      return "font-jakarta";
    case "jetbrains mono":
      return "font-mono-jb";
    default:
      return "font-inter";
  }
}

export function motifNameToClass(motif: string | undefined): string {
  switch ((motif || "").trim().toLowerCase()) {
    case "polka-strawberry":
    case "polka-rose":
      return "motif-polka-strawberry";
    case "gingham-matcha":
      return "motif-gingham-matcha";
    case "starry-lavender":
      return "motif-starry-lavender";
    default:
      return "";
  }
}

export function resolveTheme(
  preset?: ThemePreset | null,
  overrides?: ThemeOverrides | null
): ResolvedTheme {
  const base = preset ?? FALLBACK_THEME_PRESETS["paper-light"];
  const fallbackTokens =
    FALLBACK_THEME_PRESETS[base.slug]?.tokens ??
    FALLBACK_THEME_PRESETS["paper-light"].tokens;

  const baseTokens: ThemeTokens = {
    ...fallbackTokens,
    ...(base.tokens || {}),
    edge_3d: {
      ...fallbackTokens.edge_3d,
      ...(base.tokens?.edge_3d || {}),
    },
  };

  const mergedTokens: ThemeTokens = {
    ...baseTokens,
    ...(overrides?.accent ? { accent: overrides.accent } : {}),
    ...(overrides?.cta_bg ? { cta_bg: overrides.cta_bg } : {}),
    ...(overrides?.cta_ink ? { cta_ink: overrides.cta_ink } : {}),
    ...(overrides?.chip_bg ? { chip_bg: overrides.chip_bg } : {}),
  };

  const isPastel =
    base.icon_set !== "geo" ||
    base.pack_slug === "pastel-pack" ||
    base.tier_required === "premium";

  const showCharm =
    typeof overrides?.show_charm === "boolean"
      ? overrides.show_charm && isPastel
      : isPastel;

  const fontSpec =
    base.font_display === base.font_body
      ? `${base.font_display} + ${base.font_meta}`
      : `${base.font_display} + ${base.font_body}`;

  return {
    slug: base.slug,
    name: base.name,
    isPastel,
    isDarkStage: base.slug === "obsidian-dark",
    iconSet: base.icon_set || "geo",
    cardRadiusPx: base.card_radius_px ?? (isPastel ? 20 : 12),
    innerRadiusPx: base.inner_radius_px ?? (isPastel ? 12 : 6),
    fontDisplayClass: fontNameToClass(base.font_display),
    fontBodyClass: fontNameToClass(base.font_body),
    fontMetaClass: fontNameToClass(base.font_meta),
    fontSpec,
    motifClass: motifNameToClass(mergedTokens.motif),
    showCharm,
    tokens: mergedTokens,
  };
}
