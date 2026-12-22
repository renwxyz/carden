// Strictly synchronized with docs/openapi.yaml (Cardén API v1.1.0)

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, string>;
}

export interface ApiEnvelope<T, M = unknown> {
  success: boolean;
  data?: T;
  error?: ApiErrorBody;
  meta?: M;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export type UserRole = "user" | "admin";
export type PlanTier = "free" | "premium";
export type UserStatus = "active" | "suspended";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  plan_tier: PlanTier;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface Entitlement {
  plan_code: string;
  plan_name: string;
  plan_tier: PlanTier;
  max_personal_cards: number;
  max_business_cards: number;
  allow_pastel_pack: boolean;
  allow_theme_overrides: boolean;
}

export interface CardUsage {
  personal_cards: number;
  business_cards: number;
}

export interface UserMeResponse {
  user: User;
  entitlement: Entitlement;
  usage: CardUsage;
}

export interface AuthResponse {
  user: User;
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export type IconSet = "geo" | "strawberry" | "matcha" | "lavender";

export interface ThemeEdgeTokens {
  top: string;
  side: string;
  bottom: string;
}

export interface ThemeTokens {
  swatch: string;
  stage_bg: string;
  canvas_dot: string;
  page_ink: string;
  card_bg: string;
  surface_bg: string;
  chip_bg: string;
  ink: string;
  accent: string;
  muted: string;
  border: string;
  cta_bg: string;
  cta_ink: string;
  charm_bg: string;
  motif: string;
  qr_fill: string;
  edge_3d: ThemeEdgeTokens;
}

export interface ThemePreset {
  id: string;
  pack_id: string;
  pack_slug?: string;
  tier_required?: PlanTier;
  slug: string;
  name: string;
  tier_label: string;
  font_display: string;
  font_body: string;
  font_meta: string;
  icon_set: IconSet;
  card_radius_px: number;
  inner_radius_px: number;
  tokens: ThemeTokens;
  sort_order: number;
  is_active: boolean;
}

export interface ThemePack {
  id: string;
  slug: string;
  name: string;
  tier_required: PlanTier;
  sort_order: number;
  is_active: boolean;
  presets: ThemePreset[];
}

export type CardType = "personal" | "business";
export type LayoutPreset = "balanced-banner" | "left-rail-split";
export type ModerationStatus = "active" | "flagged" | "suspended";

export interface PersonalCardData {
  avatar_url?: string;
  display_name?: string;
  handle?: string;
  headline?: string;
  affiliation?: string;
  status?: string;
  tags?: string[];
  bio?: string;
}

export interface DirectChannel {
  kind: "phone" | "email" | "web" | "whatsapp";
  label: string;
  value: string;
  href: string;
}

export interface BusinessCardData {
  avatar_url?: string;
  monogram?: string;
  display_name?: string;
  headline?: string;
  company?: string;
  meta_footer?: string;
  direct_channels?: DirectChannel[];
}

export type CardData = PersonalCardData | BusinessCardData;

export interface ThemeOverrides {
  accent?: string;
  cta_bg?: string;
  cta_ink?: string;
  chip_bg?: string;
  show_charm?: boolean;
}

export type CardLinkKind = "portfolio" | "calendar" | "book" | "download" | "custom";

export interface CardLink {
  id: string;
  card_id: string;
  kind: CardLinkKind;
  title: string;
  subtitle?: string;
  url: string;
  is_primary: boolean;
  sort_order: number;
}

export type SocialPlatform =
  | "instagram"
  | "tiktok"
  | "linkedin"
  | "youtube"
  | "email"
  | "x"
  | "github"
  | "whatsapp";

export interface CardSocial {
  id: string;
  card_id: string;
  platform: SocialPlatform;
  handle_or_url: string;
  sort_order: number;
}

export interface LinkedCardSummary {
  id?: string;
  slug: string;
  card_type: CardType;
  display_name: string;
  company?: string;
}

export interface Card {
  id: string;
  user_id: string;
  theme_preset_id: string;
  linked_card_id: string | null;
  card_type: CardType;
  layout_preset: LayoutPreset;
  slug: string;
  is_published: boolean;
  moderation_status: ModerationStatus;
  moderation_note: string | null;
  card_data: CardData;
  theme_overrides: ThemeOverrides;
  theme_preset?: ThemePreset;
  links: CardLink[];
  socials: CardSocial[];
  linked_card?: LinkedCardSummary | null;
  created_at: string;
  updated_at: string;
}

export interface PublicCardView {
  id: string;
  card_type: CardType;
  layout_preset: LayoutPreset;
  slug: string;
  card_data: CardData;
  theme_overrides: ThemeOverrides;
  theme_preset?: ThemePreset;
  links: CardLink[];
  socials: CardSocial[];
  linked_card: LinkedCardSummary | null;
}

export interface CardQuotaMeta {
  plan_code: string;
  plan_tier: PlanTier;
  used_personal_cards: number;
  max_personal_cards: number;
  used_business_cards: number;
  max_business_cards: number;
}

export interface SlugAvailability {
  slug: string;
  available: boolean;
  reason?: string;
}

export interface MediaAsset {
  id: string;
  user_id: string;
  card_id: string | null;
  purpose: "avatar" | "brand_logo" | "cover";
  public_url: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export type CardEventType =
  | "view"
  | "flip"
  | "link_click"
  | "social_click"
  | "qr_scan"
  | "vcf_download"
  | "switch_card";

export interface CardAnalyticsSummary {
  card_id: string;
  range: "7d" | "30d" | "90d";
  totals: Record<string, number>;
  daily: Array<{ date: string; views: number; interactions: number }>;
  top_targets: Array<{ target_id: string; event_type: string; clicks: number }>;
  devices: Record<string, number>;
  top_referrers: Array<{ host: string; count: number }>;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  tier: PlanTier;
  price_idr: number;
  duration_days: number;
  max_personal_cards: number;
  max_business_cards: number;
  allow_pastel_pack: boolean;
  allow_theme_overrides: boolean;
  features: string[];
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  plan_tier: PlanTier;
  status: "active" | "past_due" | "expired" | "canceled";
  current_period_start: string;
  current_period_end: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  plan_id: string;
  subscription_id: string | null;
  order_id: string;
  provider: "midtrans" | "xendit" | "tripay" | "mock";
  provider_ref: string | null;
  payment_method: string | null;
  plan_tier: PlanTier;
  duration_days: number;
  amount_idr: number;
  status: "pending" | "paid" | "failed" | "expired" | "refunded";
  checkout_url: string | null;
  snap_token: string | null;
  paid_at: string | null;
  expired_at: string | null;
  created_at: string;
}

export interface UserSubscriptionOverview {
  active_subscription: Subscription | null;
  entitlement: Entitlement;
  recent_transactions: Transaction[];
}

export interface AdminOverview {
  total_users: number;
  active_users: number;
  suspended_users: number;
  free_users: number;
  premium_users: number;
  total_cards: number;
  personal_cards: number;
  business_cards: number;
  published_cards: number;
  events_last_30d: number;
  total_revenue_idr: number;
}
