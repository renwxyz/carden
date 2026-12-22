"use client";

import type {
  BusinessCardData,
  CardLink,
  CardSocial,
  LinkedCardSummary,
  PersonalCardData,
  SocialPlatform,
} from "@/types/api";
import type { ResolvedTheme } from "./theme-presets";
import {
  ChannelKindIcon,
  CharmIcon,
  LinkKindIcon,
  PinIcon,
  SocialPlatformIcon,
  TagIcon,
} from "./icons";
import { DynamicQrCode } from "./qr-code";

export interface CardFaceCallbacks {
  onLinkClick?: (link: CardLink) => void;
  onSocialClick?: (social: CardSocial) => void;
  onSwitchCard?: (linkedSlug: string) => void;
  onSaveVCard?: () => void;
}

export type CardEditTarget =
  | { kind: "avatar" }
  | { kind: "status" }
  | { kind: "display_name" }
  | { kind: "handle" }
  | { kind: "headline" }
  | { kind: "affiliation" }
  | { kind: "tag"; index: number }
  | { kind: "add_tag" }
  | { kind: "bio" }
  | { kind: "link"; index: number }
  | { kind: "add_link" }
  | { kind: "social"; index: number }
  | { kind: "add_social" }
  | { kind: "linked_card" }
  | { kind: "monogram" }
  | { kind: "company" }
  | { kind: "meta_footer" }
  | { kind: "slug" }
  | { kind: "channel"; index: number }
  | { kind: "add_channel" };

export interface CardEditorHooks {
  activeTarget: CardEditTarget | null;
  onEdit: (target: CardEditTarget) => void;
}

function isSameTarget(
  a: CardEditTarget | null | undefined,
  b: CardEditTarget
): boolean {
  if (!a || a.kind !== b.kind) return false;
  if ("index" in a && "index" in b) return a.index === b.index;
  return true;
}

function EditPencilIcon({ className = "w-3 h-3" }: { className?: string }) {
  return (
    <svg
      className={`${className} shrink-0`}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11.4 2.4a1.4 1.4 0 0 1 2 2L5.3 12.5 2 13.5l1-3.3 8.4-7.8Z" />
      <path d="M9.8 4l2.2 2.2" />
    </svg>
  );
}

function PlusMiniIcon({ className = "w-3 h-3" }: { className?: string }) {
  return (
    <svg
      className={`${className} shrink-0`}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M8 3.5v9M3.5 8h9" />
    </svg>
  );
}

function getInitials(name?: string, fallback = "C"): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveSocialHref(
  platform: SocialPlatform,
  raw: string
): string {
  const val = raw.trim();
  if (!val) return "#";
  if (/^(https?:|mailto:|tel:)/i.test(val)) return val;

  const clean = val.replace(/^@/, "");
  switch (platform) {
    case "instagram":
      return `https://instagram.com/${clean}`;
    case "tiktok":
      return `https://tiktok.com/@${clean}`;
    case "linkedin":
      return `https://linkedin.com/in/${clean}`;
    case "youtube":
      return `https://youtube.com/@${clean}`;
    case "github":
      return `https://github.com/${clean}`;
    case "x":
      return `https://x.com/${clean}`;
    case "whatsapp":
      return `https://wa.me/${clean.replace(/[^\d]/g, "")}`;
    case "email":
      return `mailto:${val}`;
    default:
      return "#";
  }
}

function AvatarCircle({
  avatarUrl,
  displayName,
  theme,
  sizeClass,
  editor,
}: {
  avatarUrl?: string;
  displayName?: string;
  theme: ResolvedTheme;
  sizeClass: string;
  editor?: CardEditorHooks;
}) {
  const t = theme.tokens;
  const active = isSameTarget(editor?.activeTarget, { kind: "avatar" });

  const inner = (
    <div className={`relative ${sizeClass}`}>
      <div
        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center transition"
        style={{
          border: `3px solid ${t.card_bg}`,
          boxShadow: active
            ? `0 0 0 2px ${t.accent}`
            : `0 0 0 1px ${t.border}`,
          backgroundColor: t.surface_bg,
          color: t.ink,
        }}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={displayName || "Avatar"}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className={`t-body-md ${theme.fontDisplayClass} font-semibold`}>
            {getInitials(displayName)}
          </span>
        )}
      </div>

      {theme.showCharm && !editor && (
        <span
          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center shadow-sm"
          style={{
            backgroundColor: t.charm_bg,
            border: `1.5px solid ${t.border}`,
            color: t.accent,
          }}
          aria-hidden="true"
        >
          <CharmIcon iconSet={theme.iconSet} className="w-3.5 h-3.5" />
        </span>
      )}

      {editor && (
        <span
          className="absolute bottom-0 right-0 w-5 h-5 rounded-full flex items-center justify-center shadow-xs"
          style={{
            backgroundColor: t.card_bg,
            color: active ? t.accent : t.muted,
            border: active
              ? `1.5px solid ${t.accent}`
              : `1px solid ${t.border}`,
          }}
          aria-hidden="true"
        >
          <EditPencilIcon className="w-2.5 h-2.5" />
        </span>
      )}
    </div>
  );

  if (!editor) return inner;

  return (
    <button
      type="button"
      data-card-editable="true"
      aria-label="Ubah foto profil"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        editor.onEdit({ kind: "avatar" });
      }}
      className="block rounded-full cursor-pointer text-left focus:outline-none hover:scale-[1.03] transition"
    >
      {inner}
    </button>
  );
}

function EditableRowButton({
  target,
  editor,
  accentColor,
  borderColor,
  label,
  className = "",
  children,
}: {
  target: CardEditTarget;
  editor: CardEditorHooks;
  accentColor: string;
  borderColor: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const active = isSameTarget(editor.activeTarget, target);
  return (
    <button
      type="button"
      data-card-editable="true"
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        editor.onEdit(target);
      }}
      className={`group/edit w-full min-h-[28px] flex items-center justify-between gap-2.5 text-left rounded-md transition cursor-pointer active:opacity-75 ${
        active ? "px-1.5 py-0.5" : "py-0.5"
      } ${className}`}
      style={{
        backgroundColor: active ? `${accentColor}12` : undefined,
        boxShadow: active ? `inset 0 0 0 1px ${accentColor}55` : undefined,
        borderColor,
      }}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <span
        className={`shrink-0 flex items-center justify-center transition ${
          active
            ? "opacity-100"
            : "opacity-35 group-hover/edit:opacity-80"
        }`}
        style={{ color: active ? accentColor : undefined }}
      >
        <EditPencilIcon className="w-3 h-3" />
      </span>
    </button>
  );
}

/**
 * 1. Personal Front (Balanced Banner · 276x438px) — Passive identity showcase (or Direct-Edit in Studio).
 */
export function PersonalFrontFace({
  data,
  theme,
  editor,
}: {
  data: PersonalCardData;
  theme: ResolvedTheme;
  editor?: CardEditorHooks;
}) {
  const t = theme.tokens;
  const tags = (data.tags || []).slice(0, 3);
  const statusActive = isSameTarget(editor?.activeTarget, { kind: "status" });

  return (
    <div className={`w-full h-full flex flex-col ${theme.fontBodyClass}`}>
      {/* Banner (108px) */}
      <div
        className={`h-[108px] w-full shrink-0 relative ${theme.motifClass}`}
        style={{
          backgroundColor: t.surface_bg,
          borderBottom: `1px solid ${t.border}`,
        }}
      >
        {editor ? (
          <button
            type="button"
            data-card-editable="true"
            aria-label="Ubah status badge"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              editor.onEdit({ kind: "status" });
            }}
            className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: t.card_bg,
              border: statusActive
                ? `1.5px solid ${t.accent}`
                : data.status
                ? `1px solid ${t.border}`
                : `1px dashed ${t.muted}`,
              color: data.status ? t.ink : t.muted,
            }}
          >
            {data.status ? (
              <>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: t.accent }}
                />
                <span className="t-mono truncate max-w-[116px]">
                  {data.status}
                </span>
                <EditPencilIcon className="w-2.5 h-2.5 opacity-65" />
              </>
            ) : (
              <>
                <PlusMiniIcon className="w-2.5 h-2.5" />
                <span className="t-mono">Status</span>
              </>
            )}
          </button>
        ) : (
          data.status && (
            <div
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: t.card_bg,
                border: `1px solid ${t.border}`,
                color: t.ink,
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: t.accent }}
              />
              <span className="t-mono truncate max-w-[140px]">
                {data.status}
              </span>
            </div>
          )
        )}
      </div>

      {/* Body (uniform 20px padding) */}
      <div className="flex-1 p-[20px] pt-0 flex flex-col justify-between min-h-0">
        <div>
          {/* 50% overlapping avatar */}
          <div className="relative z-10 -mt-[36px]">
            <AvatarCircle
              avatarUrl={data.avatar_url}
              displayName={data.display_name}
              theme={theme}
              sizeClass="w-[72px] h-[72px]"
              editor={editor}
            />
          </div>

          <div className="mt-4 flex flex-col gap-1">
            {/* Display Name */}
            {editor ? (
              <EditableRowButton
                target={{ kind: "display_name" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah nama tampilan"
              >
                <h1
                  className={`t-display ${theme.fontDisplayClass} truncate`}
                  style={{ color: data.display_name ? t.ink : t.muted }}
                >
                  {data.display_name || "Nama Anda"}
                </h1>
              </EditableRowButton>
            ) : (
              <h1
                className={`t-display ${theme.fontDisplayClass} truncate`}
                style={{ color: t.ink }}
              >
                {data.display_name || "Your Name"}
              </h1>
            )}

            {/* Handle */}
            {editor ? (
              <EditableRowButton
                target={{ kind: "handle" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah handle"
              >
                <p
                  className={`t-mono ${theme.fontMetaClass} truncate`}
                  style={{ color: t.muted, opacity: data.handle ? 1 : 0.7 }}
                >
                  {data.handle || "+ Tambah @handle"}
                </p>
              </EditableRowButton>
            ) : (
              data.handle && (
                <p
                  className={`t-mono ${theme.fontMetaClass} mt-1.5 truncate`}
                  style={{ color: t.muted }}
                >
                  {data.handle}
                </p>
              )
            )}

            {/* Headline */}
            {editor ? (
              <EditableRowButton
                target={{ kind: "headline" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah headline"
                className="mt-1"
              >
                <p
                  className="t-body-sb line-clamp-2"
                  style={{
                    color: data.headline ? t.accent : t.muted,
                    opacity: data.headline ? 1 : 0.7,
                  }}
                >
                  {data.headline || "+ Tambah headline / peran"}
                </p>
              </EditableRowButton>
            ) : (
              data.headline && (
                <p
                  className="t-body-sb mt-3 line-clamp-2"
                  style={{ color: t.accent }}
                >
                  {data.headline}
                </p>
              )
            )}

            {/* Affiliation */}
            {editor ? (
              <EditableRowButton
                target={{ kind: "affiliation" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah afiliasi atau lokasi"
              >
                <p
                  className="t-caption flex items-center gap-1.5 truncate"
                  style={{
                    color: t.muted,
                    opacity: data.affiliation ? 1 : 0.7,
                  }}
                >
                  <span
                    className="shrink-0"
                    style={{ color: theme.isPastel ? t.accent : t.muted }}
                  >
                    {theme.isPastel ? (
                      <CharmIcon iconSet={theme.iconSet} className="w-3 h-3" />
                    ) : (
                      <PinIcon className="w-3 h-3" />
                    )}
                  </span>
                  <span className="truncate">
                    {data.affiliation || "+ Tambah afiliasi / lokasi"}
                  </span>
                </p>
              </EditableRowButton>
            ) : (
              data.affiliation && (
                <p
                  className="t-caption mt-1.5 flex items-center gap-1.5 truncate"
                  style={{ color: t.muted }}
                >
                  <span
                    className="shrink-0"
                    style={{ color: theme.isPastel ? t.accent : t.muted }}
                  >
                    {theme.isPastel ? (
                      <CharmIcon iconSet={theme.iconSet} className="w-3 h-3" />
                    ) : (
                      <PinIcon className="w-3 h-3" />
                    )}
                  </span>
                  <span className="truncate">{data.affiliation}</span>
                </p>
              )
            )}
          </div>
        </div>

        {/* Tags (max 3) */}
        <div
          className="pt-3 flex flex-wrap items-center gap-1.5"
          style={{ borderTop: `1px solid ${t.border}` }}
        >
          {tags.map((tag, idx) =>
            editor ? (
              <button
                key={`${tag}-${idx}`}
                type="button"
                data-card-editable="true"
                aria-label={`Ubah tag ${tag}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  editor.onEdit({ kind: "tag", index: idx });
                }}
                className="t-cap-sb inline-flex items-center gap-1 px-2 py-1 transition cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: t.chip_bg,
                  color: t.ink,
                  border: isSameTarget(editor.activeTarget, {
                    kind: "tag",
                    index: idx,
                  })
                    ? `1.5px solid ${t.accent}`
                    : `1px solid ${t.border}`,
                  borderRadius: `${theme.innerRadiusPx}px`,
                }}
              >
                {theme.isPastel && (
                  <span style={{ color: t.accent }}>
                    <TagIcon iconSet={theme.iconSet} index={idx} />
                  </span>
                )}
                <span>{tag}</span>
                <EditPencilIcon className="w-2.5 h-2.5 opacity-55" />
              </button>
            ) : (
              <span
                key={`${tag}-${idx}`}
                className="t-cap-sb inline-flex items-center gap-1.5 px-2.5 py-1"
                style={{
                  backgroundColor: t.chip_bg,
                  color: t.ink,
                  border: `1px solid ${t.border}`,
                  borderRadius: `${theme.innerRadiusPx}px`,
                }}
              >
                {theme.isPastel && (
                  <span style={{ color: t.accent }}>
                    <TagIcon iconSet={theme.iconSet} index={idx} />
                  </span>
                )}
                <span>{tag}</span>
              </span>
            )
          )}

          {editor && tags.length < 3 && (
            <button
              type="button"
              data-card-editable="true"
              aria-label="Tambah tag baru"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                editor.onEdit({ kind: "add_tag" });
              }}
              className="t-cap-sb inline-flex items-center gap-1 px-2 py-1 transition cursor-pointer hover:opacity-90"
              style={{
                color: t.muted,
                border: isSameTarget(editor.activeTarget, { kind: "add_tag" })
                  ? `1.5px solid ${t.accent}`
                  : `1px dashed ${t.muted}`,
                borderRadius: `${theme.innerRadiusPx}px`,
              }}
            >
              <PlusMiniIcon className="w-2.5 h-2.5" />
              <span>Tag</span>
            </button>
          )}

          {!editor && tags.length === 0 && (
            <span className="t-caption" style={{ color: t.muted }}>
              Tap or drag to flip ↻
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 2. Personal Back (276x438px) — Active Link Hub (>=48px primary, >=44px secondary, 40x40px socials).
 */
export function PersonalBackFace({
  data,
  links,
  socials,
  linkedCard,
  theme,
  callbacks,
  editor,
  disableExternalLinks = false,
}: {
  data: PersonalCardData;
  links: CardLink[];
  socials: CardSocial[];
  linkedCard?: LinkedCardSummary | null;
  theme: ResolvedTheme;
  callbacks?: CardFaceCallbacks;
  editor?: CardEditorHooks;
  disableExternalLinks?: boolean;
}) {
  const t = theme.tokens;
  const visibleLinks = links.slice(0, 3);
  const visibleSocials = socials.slice(0, 5);
  const innerRad = `${theme.innerRadiusPx}px`;

  return (
    <div
      className={`w-full h-full p-[20px] flex flex-col justify-between ${theme.fontBodyClass}`}
    >
      <div className="flex flex-col gap-3.5 min-h-0">
        {/* Bio */}
        {editor ? (
          <EditableRowButton
            target={{ kind: "bio" }}
            editor={editor}
            accentColor={t.accent}
            borderColor={t.border}
            label="Ubah bio singkat"
          >
            <p
              className="t-body line-clamp-3"
              style={{ color: t.muted, opacity: data.bio ? 1 : 0.75 }}
            >
              {data.bio || "+ Tambah bio singkat..."}
            </p>
          </EditableRowButton>
        ) : (
          data.bio && (
            <p className="t-body line-clamp-3" style={{ color: t.muted }}>
              {data.bio}
            </p>
          )
        )}

        {/* Featured Links (max 3) */}
        <div className="flex flex-col gap-2">
          {visibleLinks.map((link, idx) => {
            const isPrimary = link.is_primary;
            const active = isSameTarget(editor?.activeTarget, {
              kind: "link",
              index: idx,
            });

            if (editor) {
              return (
                <button
                  key={link.id || `${link.title}-${idx}`}
                  type="button"
                  data-card-editable="true"
                  aria-label={`Ubah tautan ${link.title}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    editor.onEdit({ kind: "link", index: idx });
                  }}
                  className={`${
                    isPrimary ? "min-h-[48px]" : "min-h-[44px]"
                  } px-3 flex items-center justify-between gap-2 transition hover:opacity-90 cursor-pointer text-left`}
                  style={
                    isPrimary
                      ? {
                          backgroundColor: t.cta_bg,
                          color: t.cta_ink,
                          borderRadius: innerRad,
                          outline: active ? `2px solid ${t.accent}` : undefined,
                          outlineOffset: "1px",
                        }
                      : {
                          backgroundColor: t.card_bg,
                          color: t.ink,
                          border: active
                            ? `1.5px solid ${t.accent}`
                            : `1px solid ${t.border}`,
                          borderRadius: innerRad,
                        }
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span style={isPrimary ? undefined : { color: t.accent }}>
                      <LinkKindIcon iconSet={theme.iconSet} kind={link.kind} />
                    </span>
                    <span
                      className={`${
                        isPrimary ? "t-body-md" : "t-body-sb"
                      } truncate`}
                    >
                      {link.title || "(Tautan tanpa judul)"}
                    </span>
                  </span>
                  <span className="opacity-75 shrink-0">
                    <EditPencilIcon className="w-3 h-3" />
                  </span>
                </button>
              );
            }

            if (disableExternalLinks) {
              return (
                <div
                  key={link.id || link.title}
                  className={`${
                    isPrimary ? "min-h-[48px]" : "min-h-[44px]"
                  } px-3.5 flex items-center justify-between gap-2.5`}
                  style={
                    isPrimary
                      ? {
                          backgroundColor: t.cta_bg,
                          color: t.cta_ink,
                          borderRadius: innerRad,
                        }
                      : {
                          backgroundColor: t.card_bg,
                          color: t.ink,
                          border: `1px solid ${t.border}`,
                          borderRadius: innerRad,
                        }
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span style={isPrimary ? undefined : { color: t.accent }}>
                      <LinkKindIcon iconSet={theme.iconSet} kind={link.kind} />
                    </span>
                    <span
                      className={`${
                        isPrimary ? "t-body-md" : "t-body-sb"
                      } truncate`}
                    >
                      {link.title}
                    </span>
                  </span>
                  <span
                    className="t-body shrink-0"
                    style={isPrimary ? undefined : { color: t.muted }}
                    aria-hidden="true"
                  >
                    ↗
                  </span>
                </div>
              );
            }

            return (
              <a
                key={link.id || link.title}
                href={link.url}
                target={link.url.startsWith("http") ? "_blank" : undefined}
                rel={
                  link.url.startsWith("http")
                    ? "noopener noreferrer"
                    : undefined
                }
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (link.url.startsWith("#")) e.preventDefault();
                  callbacks?.onLinkClick?.(link);
                }}
                className={`${
                  isPrimary ? "min-h-[48px]" : "min-h-[44px]"
                } px-3.5 flex items-center justify-between gap-2.5 transition hover:opacity-85`}
                style={
                  isPrimary
                    ? {
                        backgroundColor: t.cta_bg,
                        color: t.cta_ink,
                        borderRadius: innerRad,
                      }
                    : {
                        backgroundColor: t.card_bg,
                        color: t.ink,
                        border: `1px solid ${t.border}`,
                        borderRadius: innerRad,
                      }
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span style={isPrimary ? undefined : { color: t.accent }}>
                    <LinkKindIcon iconSet={theme.iconSet} kind={link.kind} />
                  </span>
                  <span
                    className={`${isPrimary ? "t-body-md" : "t-body-sb"} truncate`}
                  >
                    {link.title}
                  </span>
                </span>
                <span
                  className="t-body shrink-0"
                  style={isPrimary ? undefined : { color: t.muted }}
                  aria-hidden="true"
                >
                  ↗
                </span>
              </a>
            );
          })}

          {editor && visibleLinks.length < 3 && (
            <button
              type="button"
              data-card-editable="true"
              aria-label="Tambah tautan baru"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                editor.onEdit({ kind: "add_link" });
              }}
              className="min-h-[42px] px-3 flex items-center justify-center gap-1.5 t-cap-sb transition cursor-pointer hover:opacity-90"
              style={{
                color: t.muted,
                border: isSameTarget(editor.activeTarget, { kind: "add_link" })
                  ? `1.5px solid ${t.accent}`
                  : `1px dashed ${t.muted}`,
                borderRadius: innerRad,
              }}
            >
              <PlusMiniIcon className="w-3 h-3" />
              <span>Tambah Tautan ({visibleLinks.length}/3)</span>
            </button>
          )}
        </div>

        {/* Social Buttons (max 5, 40x40px touch targets) */}
        {(visibleSocials.length > 0 || editor) && (
          <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
            {visibleSocials.map((soc, idx) => {
              const href = resolveSocialHref(soc.platform, soc.handle_or_url);
              const active = isSameTarget(editor?.activeTarget, {
                kind: "social",
                index: idx,
              });

              if (editor) {
                return (
                  <button
                    key={soc.id || `${soc.platform}-${idx}`}
                    type="button"
                    data-card-editable="true"
                    aria-label={`Ubah ${soc.platform}`}
                    title={`Edit ${soc.platform}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      editor.onEdit({ kind: "social", index: idx });
                    }}
                    className="relative w-[40px] h-[40px] shrink-0 flex items-center justify-center transition hover:opacity-80 cursor-pointer"
                    style={{
                      border: active
                        ? `1.5px solid ${t.accent}`
                        : `1px solid ${t.border}`,
                      borderRadius: theme.isPastel ? "9999px" : innerRad,
                      color: t.ink,
                      backgroundColor: theme.isPastel ? t.chip_bg : t.card_bg,
                    }}
                  >
                    <SocialPlatformIcon
                      platform={soc.platform}
                      themeSlug={theme.slug}
                    />
                    <span
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center"
                      style={{
                        backgroundColor: t.cta_bg,
                        color: t.cta_ink,
                      }}
                    >
                      <EditPencilIcon className="w-2 h-2" />
                    </span>
                  </button>
                );
              }

              if (disableExternalLinks) {
                return (
                  <span
                    key={soc.id || soc.platform}
                    aria-label={soc.platform}
                    className="w-[40px] h-[40px] shrink-0 flex items-center justify-center"
                    style={{
                      border: `1px solid ${t.border}`,
                      borderRadius: theme.isPastel ? "9999px" : innerRad,
                      color: t.ink,
                      backgroundColor: theme.isPastel ? t.chip_bg : t.card_bg,
                    }}
                  >
                    <SocialPlatformIcon
                      platform={soc.platform}
                      themeSlug={theme.slug}
                    />
                  </span>
                );
              }

              return (
                <a
                  key={soc.id || soc.platform}
                  href={href}
                  target={href.startsWith("http") ? "_blank" : undefined}
                  rel={
                    href.startsWith("http") ? "noopener noreferrer" : undefined
                  }
                  aria-label={soc.platform}
                  title={soc.platform}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (href === "#") e.preventDefault();
                    callbacks?.onSocialClick?.(soc);
                  }}
                  className="w-[40px] h-[40px] shrink-0 flex items-center justify-center transition hover:opacity-75"
                  style={{
                    border: `1px solid ${t.border}`,
                    borderRadius: theme.isPastel ? "9999px" : innerRad,
                    color: t.ink,
                    backgroundColor: theme.isPastel ? t.chip_bg : t.card_bg,
                  }}
                >
                  <SocialPlatformIcon
                    platform={soc.platform}
                    themeSlug={theme.slug}
                  />
                </a>
              );
            })}

            {editor && visibleSocials.length < 5 && (
              <button
                type="button"
                data-card-editable="true"
                aria-label="Tambah akun sosial"
                title="Tambah sosial"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  editor.onEdit({ kind: "add_social" });
                }}
                className="w-[40px] h-[40px] shrink-0 flex items-center justify-center transition hover:opacity-85 cursor-pointer"
                style={{
                  border: isSameTarget(editor.activeTarget, {
                    kind: "add_social",
                  })
                    ? `1.5px solid ${t.accent}`
                    : `1px dashed ${t.muted}`,
                  borderRadius: theme.isPastel ? "9999px" : innerRad,
                  color: t.muted,
                }}
              >
                <PlusMiniIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer switch to linked Business Card */}
      <div
        className="pt-3 flex items-center justify-end"
        style={{ borderTop: `1px solid ${t.border}` }}
      >
        {editor ? (
          <EditableRowButton
            target={{ kind: "linked_card" }}
            editor={editor}
            accentColor={t.accent}
            borderColor={t.border}
            label="Tautkan Business Card"
          >
            <span className="t-cap-sb block truncate" style={{ color: t.muted }}>
              {linkedCard
                ? `Terhubung: /${linkedCard.slug}`
                : "+ Tautkan Business Card"}
            </span>
          </EditableRowButton>
        ) : linkedCard ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              callbacks?.onSwitchCard?.(linkedCard.slug);
            }}
            className="t-cap-sb hover:underline py-1 cursor-pointer"
            style={{ color: t.muted }}
          >
            Business Card →
          </button>
        ) : (
          <span className="t-caption" style={{ color: t.muted }}>
            Cardén · Personal
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * 3. Business Front (Left-Rail Split · 438x276px).
 */
export function BusinessFrontFace({
  data,
  theme,
  editor,
}: {
  data: BusinessCardData;
  theme: ResolvedTheme;
  editor?: CardEditorHooks;
}) {
  const t = theme.tokens;
  const monogramActive = isSameTarget(editor?.activeTarget, {
    kind: "monogram",
  });

  return (
    <div className={`w-full h-full flex flex-row ${theme.fontBodyClass}`}>
      {/* Left Rail (~33%) */}
      <div
        className={`w-[33%] shrink-0 flex flex-col items-center justify-center gap-3 p-4 ${theme.motifClass}`}
        style={{
          backgroundColor: t.surface_bg,
          borderRight: `1px solid ${t.border}`,
        }}
      >
        <AvatarCircle
          avatarUrl={data.avatar_url}
          displayName={data.display_name}
          theme={theme}
          sizeClass="w-[72px] h-[72px]"
          editor={editor}
        />

        {editor ? (
          <button
            type="button"
            data-card-editable="true"
            aria-label="Ubah monogram"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              editor.onEdit({ kind: "monogram" });
            }}
            className={`t-mono ${theme.fontMetaClass} uppercase inline-flex items-center gap-1 px-2.5 py-1 transition cursor-pointer hover:opacity-90`}
            style={{
              backgroundColor: t.card_bg,
              color: t.ink,
              border: monogramActive
                ? `1.5px solid ${t.accent}`
                : `1px solid ${t.border}`,
              borderRadius: `${theme.innerRadiusPx}px`,
            }}
          >
            <span>
              {data.monogram ||
                getInitials(data.company || data.display_name, "ID")}
            </span>
            <EditPencilIcon className="w-2.5 h-2.5 opacity-60" />
          </button>
        ) : (
          <span
            className={`t-mono ${theme.fontMetaClass} uppercase px-2.5 py-1`}
            style={{
              backgroundColor: t.card_bg,
              color: t.ink,
              border: `1px solid ${t.border}`,
              borderRadius: `${theme.innerRadiusPx}px`,
            }}
          >
            {data.monogram ||
              getInitials(data.company || data.display_name, "ID")}
          </span>
        )}
      </div>

      {/* Right Identity Block (20px uniform padding, compact on narrow mobile edit mode) */}
      <div
        className={`flex-1 min-w-0 ${
          editor ? "p-3.5 sm:p-[20px] overflow-y-auto" : "p-[20px]"
        } flex flex-col justify-between`}
      >
        <div className={editor ? "my-auto flex flex-col gap-1.5" : "my-auto"}>
          {editor ? (
            <>
              <EditableRowButton
                target={{ kind: "display_name" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah nama lengkap"
              >
                <h1
                  className={`t-display ${theme.fontDisplayClass} truncate`}
                  style={{ color: data.display_name ? t.ink : t.muted }}
                >
                  {data.display_name || "Nama Anda"}
                </h1>
              </EditableRowButton>

              <EditableRowButton
                target={{ kind: "headline" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah jabatan"
              >
                <p
                  className="t-body-sb truncate"
                  style={{
                    color: data.headline ? t.accent : t.muted,
                    opacity: data.headline ? 1 : 0.7,
                  }}
                >
                  {data.headline || "+ Tambah jabatan"}
                </p>
              </EditableRowButton>

              <EditableRowButton
                target={{ kind: "company" }}
                editor={editor}
                accentColor={t.accent}
                borderColor={t.border}
                label="Ubah perusahaan"
              >
                <p
                  className="t-caption truncate"
                  style={{
                    color: t.muted,
                    opacity: data.company ? 1 : 0.7,
                  }}
                >
                  {data.company || "+ Tambah perusahaan"}
                </p>
              </EditableRowButton>
            </>
          ) : (
            <>
              <h1
                className={`t-display ${theme.fontDisplayClass} truncate`}
                style={{ color: t.ink }}
              >
                {data.display_name || "Your Name"}
              </h1>
              {data.headline && (
                <p
                  className="t-body-sb mt-2 truncate"
                  style={{ color: t.accent }}
                >
                  {data.headline}
                </p>
              )}
              {data.company && (
                <p
                  className="t-caption mt-1 truncate"
                  style={{ color: t.muted }}
                >
                  {data.company}
                </p>
              )}
            </>
          )}
        </div>

        <div className="pt-2.5" style={{ borderTop: `1px solid ${t.border}` }}>
          {editor ? (
            <EditableRowButton
              target={{ kind: "meta_footer" }}
              editor={editor}
              accentColor={t.accent}
              borderColor={t.border}
              label="Ubah footer lokasi atau domain"
            >
              <p
                className={`t-mono ${theme.fontMetaClass} truncate`}
                style={{ color: t.muted }}
              >
                {data.meta_footer || "+ Tambah lokasi / domain"}
              </p>
            </EditableRowButton>
          ) : (
            <p
              className={`t-mono ${theme.fontMetaClass} truncate`}
              style={{ color: t.muted }}
            >
              {data.meta_footer || "carden.id"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 4. Business Back (Left-Rail Split · 438x276px) — Scannable QR (#FFFFFF 10px quiet zone) + 3 Direct Channels.
 */
export function BusinessBackFace({
  slug,
  canonicalUrl,
  data,
  linkedCard,
  theme,
  callbacks,
  editor,
  disableExternalLinks = false,
}: {
  slug: string;
  canonicalUrl: string;
  data: BusinessCardData;
  linkedCard?: LinkedCardSummary | null;
  theme: ResolvedTheme;
  callbacks?: CardFaceCallbacks;
  editor?: CardEditorHooks;
  disableExternalLinks?: boolean;
}) {
  const t = theme.tokens;
  const channels = (data.direct_channels || []).slice(0, 3);
  const displaySlug = canonicalUrl.replace(/^https?:\/\//i, "");
  const slugActive = isSameTarget(editor?.activeTarget, { kind: "slug" });

  return (
    <div className={`w-full h-full flex flex-row ${theme.fontBodyClass}`}>
      {/* Left QR Rail */}
      <div
        className={`w-[33%] shrink-0 flex flex-col items-center justify-center gap-2.5 p-3 ${theme.motifClass}`}
        style={{
          backgroundColor: t.surface_bg,
          borderRight: `1px solid ${t.border}`,
        }}
      >
        <DynamicQrCode
          value={canonicalUrl}
          fillColor={t.qr_fill}
          borderRadiusPx={theme.innerRadiusPx}
          sizePx={96}
        />

        {editor ? (
          <button
            type="button"
            data-card-editable="true"
            aria-label="Ubah slug publik QR"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              editor.onEdit({ kind: "slug" });
            }}
            className={`t-mono ${theme.fontMetaClass} inline-flex items-center gap-1 max-w-full px-1.5 py-0.5 rounded transition cursor-pointer`}
            style={{
              color: slugActive ? t.accent : t.muted,
              border: slugActive
                ? `1px solid ${t.accent}`
                : `1px dashed ${t.border}`,
              backgroundColor: t.card_bg,
            }}
          >
            <span className="truncate">/{slug}</span>
            <EditPencilIcon className="w-2.5 h-2.5" />
          </button>
        ) : (
          <span
            className={`t-mono ${theme.fontMetaClass} text-center truncate max-w-full`}
            style={{ color: t.muted }}
          >
            {displaySlug || `carden.id/${slug}`}
          </span>
        )}
      </div>

      {/* Right Direct Channels (20px padding, >=44px rows) */}
      <div
        className={`flex-1 min-w-0 ${
          editor ? "p-3.5 sm:p-[20px] overflow-y-auto" : "p-[20px]"
        } flex flex-col justify-between`}
      >
        <div className="flex flex-col">
          {channels.map((ch, idx) => {
            const active = isSameTarget(editor?.activeTarget, {
              kind: "channel",
              index: idx,
            });

            if (editor) {
              return (
                <button
                  key={`${ch.kind}-${idx}`}
                  type="button"
                  data-card-editable="true"
                  aria-label={`Ubah kontak ${ch.label}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    editor.onEdit({ kind: "channel", index: idx });
                  }}
                  className={`min-h-[44px] w-full flex items-center justify-between gap-2 transition cursor-pointer text-left hover:opacity-85 ${
                    active ? "px-1.5 rounded-md" : ""
                  }`}
                  style={{
                    borderTop:
                      idx > 0 ? `1px solid ${t.border}` : undefined,
                    boxShadow: active
                      ? `inset 0 0 0 1px ${t.accent}66`
                      : undefined,
                    backgroundColor: active ? `${t.accent}12` : undefined,
                  }}
                >
                  <span className="min-w-0 flex items-center gap-2">
                    <span style={{ color: t.accent }}>
                      <ChannelKindIcon iconSet={theme.iconSet} kind={ch.kind} />
                    </span>
                    <span
                      className={`t-mono ${theme.fontMetaClass} uppercase w-[34px] shrink-0`}
                      style={{ color: t.muted }}
                    >
                      {ch.label}
                    </span>
                    <span className="t-body-sb truncate" style={{ color: t.ink }}>
                      {ch.value}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 transition ${
                      active ? "opacity-100" : "opacity-35"
                    }`}
                    style={{ color: active ? t.accent : t.muted }}
                  >
                    <EditPencilIcon className="w-3 h-3" />
                  </span>
                </button>
              );
            }

            if (disableExternalLinks) {
              return (
                <div
                  key={`${ch.kind}-${idx}`}
                  className="min-h-[44px] flex items-center justify-between gap-2.5"
                  style={
                    idx > 0 ? { borderTop: `1px solid ${t.border}` } : undefined
                  }
                >
                  <span className="min-w-0 flex items-center gap-2.5">
                    <span style={{ color: t.accent }}>
                      <ChannelKindIcon iconSet={theme.iconSet} kind={ch.kind} />
                    </span>
                    <span
                      className={`t-mono ${theme.fontMetaClass} uppercase w-[34px] shrink-0`}
                      style={{ color: t.muted }}
                    >
                      {ch.label}
                    </span>
                    <span className="t-body-sb truncate" style={{ color: t.ink }}>
                      {ch.value}
                    </span>
                  </span>
                  <span
                    className="t-body shrink-0"
                    style={{ color: t.muted }}
                    aria-hidden="true"
                  >
                    ↗
                  </span>
                </div>
              );
            }

            return (
              <a
                key={`${ch.kind}-${idx}`}
                href={ch.href}
                target={ch.href.startsWith("http") ? "_blank" : undefined}
                rel={
                  ch.href.startsWith("http") ? "noopener noreferrer" : undefined
                }
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="min-h-[44px] flex items-center justify-between gap-2.5 transition hover:opacity-75"
                style={
                  idx > 0 ? { borderTop: `1px solid ${t.border}` } : undefined
                }
              >
                <span className="min-w-0 flex items-center gap-2.5">
                  <span style={{ color: t.accent }}>
                    <ChannelKindIcon iconSet={theme.iconSet} kind={ch.kind} />
                  </span>
                  <span
                    className={`t-mono ${theme.fontMetaClass} uppercase w-[34px] shrink-0`}
                    style={{ color: t.muted }}
                  >
                    {ch.label}
                  </span>
                  <span className="t-body-sb truncate" style={{ color: t.ink }}>
                    {ch.value}
                  </span>
                </span>
                <span
                  className="t-body shrink-0"
                  style={{ color: t.muted }}
                  aria-hidden="true"
                >
                  ↗
                </span>
              </a>
            );
          })}

          {editor && channels.length < 3 && (
            <button
              type="button"
              data-card-editable="true"
              aria-label="Tambah kontak langsung"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                editor.onEdit({ kind: "add_channel" });
              }}
              className="mt-1.5 min-h-[38px] px-3 rounded-md flex items-center justify-center gap-1.5 t-cap-sb transition cursor-pointer hover:opacity-90"
              style={{
                color: t.muted,
                border: isSameTarget(editor.activeTarget, {
                  kind: "add_channel",
                })
                  ? `1.5px solid ${t.accent}`
                  : `1px dashed ${t.muted}`,
              }}
            >
              <PlusMiniIcon className="w-3 h-3" />
              <span>Tambah Kontak ({channels.length}/3)</span>
            </button>
          )}
        </div>

        <div
          className="pt-3 flex items-center justify-between gap-2"
          style={{ borderTop: `1px solid ${t.border}` }}
        >
          {linkedCard ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                callbacks?.onSwitchCard?.(linkedCard.slug);
              }}
              className="t-cap-sb hover:underline py-1 cursor-pointer"
              style={{ color: t.muted }}
            >
              ← Personal Card
            </button>
          ) : (
            <span className="t-caption" style={{ color: t.muted }}>
              Cardén · Business
            </span>
          )}

          {callbacks?.onSaveVCard && !editor && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                callbacks.onSaveVCard?.();
              }}
              className="t-cap-sb hover:underline py-1 cursor-pointer"
              style={{ color: t.accent }}
            >
              Save .vcf ↓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
