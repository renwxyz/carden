"use client";

import { useRef, useState } from "react";
import type {
  BusinessCardData,
  CardLink,
  CardSocial,
  CardType,
  LinkedCardSummary,
  PersonalCardData,
} from "@/types/api";
import {
  BusinessBackFace,
  BusinessFrontFace,
  FALLBACK_THEME_PRESETS,
  PersonalBackFace,
  PersonalFrontFace,
  resolveTheme,
} from "@/components/card-3d";

export interface HeroThemeItem {
  slug: string;
  tier: "free" | "premium";
  packLabel: string;
}

export const HERO_THEME_DECK: HeroThemeItem[] = [
  { slug: "paper-light", tier: "free", packLabel: "Default Pack" },
  { slug: "strawberry-milk", tier: "premium", packLabel: "Pastel Pack" },
  { slug: "obsidian-dark", tier: "free", packLabel: "Default Pack" },
  { slug: "matcha-butter", tier: "premium", packLabel: "Pastel Pack" },
  { slug: "warm-stone", tier: "free", packLabel: "Default Pack" },
  { slug: "lavender-cloud", tier: "premium", packLabel: "Pastel Pack" },
];

interface HeroStackedDeckProps {
  cardType: CardType;
  activeIndex: number;
  onIndexChange: (nextIndex: number) => void;
  appBaseUrl: string;
  personalData: PersonalCardData;
  businessData: BusinessCardData;
  links: CardLink[];
  socials: CardSocial[];
  onSwitchCardType: () => void;
}

export function HeroStackedDeck({
  cardType,
  activeIndex,
  onIndexChange,
  appBaseUrl,
  personalData,
  businessData,
  links,
  socials,
  onSwitchCardType,
}: HeroStackedDeckProps) {
  const totalItems = HERO_THEME_DECK.length;
  const safeIndex = ((activeIndex % totalItems) + totalItems) % totalItems;

  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Keyed flip angle per cardType+index so switching card/type naturally resets to Front (0deg)
  const [flipState, setFlipState] = useState<{ key: string; deg: number }>({
    key: `${cardType}:${safeIndex}`,
    deg: 0,
  });

  const currentFlipKey = `${cardType}:${safeIndex}`;
  const activeFlipDeg = flipState.key === currentFlipKey ? flipState.deg : 0;
  const normY = ((activeFlipDeg % 360) + 360) % 360;
  const isActiveBack = normY > 90 && normY < 270;

  const dragRef = useRef({
    active: false,
    moved: false,
    axis: "undecided" as "undecided" | "horizontal" | "vertical",
    startX: 0,
    startY: 0,
    startTime: 0,
  });

  const goNext = () => onIndexChange((safeIndex + 1) % totalItems);
  const goPrev = () => onIndexChange((safeIndex - 1 + totalItems) % totalItems);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a, button[data-inner-action], [data-deck-nav]")) {
      return;
    }
    dragRef.current = {
      active: true,
      moved: false,
      axis: "undecided",
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    if (dragRef.current.axis === "undecided") {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current.axis = "vertical";
        dragRef.current.active = false;
        setDragging(false);
        setDragX(0);
        return;
      }
      dragRef.current.axis = "horizontal";
      dragRef.current.moved = true;
      setDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }

    setDragX(dx);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    const dx = e.clientX - dragRef.current.startX;
    const dt = Math.max(1, performance.now() - dragRef.current.startTime);
    const vx = dx / dt;

    dragRef.current.active = false;
    setDragging(false);
    setDragX(0);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!wasMoved) {
      // Directional Tap-to-Flip: tap right -> +180deg, tap left -> -180deg
      const rect = e.currentTarget.getBoundingClientRect();
      const dir = e.clientX >= rect.left + rect.width / 2 ? 1 : -1;
      setFlipState({
        key: currentFlipKey,
        deg: activeFlipDeg + dir * 180,
      });
      return;
    }

    const isSwipeLeft = dx < -48 || (vx < -0.35 && dx < -20);
    const isSwipeRight = dx > 48 || (vx > 0.35 && dx > 20);

    if (isSwipeLeft) {
      goNext();
    } else if (isSwipeRight) {
      goPrev();
    }
  };

  const isPersonal = cardType === "personal";
  const cardSizeClass = isPersonal
    ? "w-[268px] h-[425px]"
    : "w-[336px] sm:w-[412px] max-w-[calc(100vw-56px)] aspect-[1.586/1]";
  const stageHeightClass = isPersonal
    ? "h-[452px]"
    : "h-[248px] sm:h-[286px]";

  const activeItem = HERO_THEME_DECK[safeIndex];
  const activePreset =
    FALLBACK_THEME_PRESETS[activeItem.slug] ??
    FALLBACK_THEME_PRESETS["paper-light"];
  const activeTheme = resolveTheme(activePreset);
  const isDarkStage = activeTheme.isDarkStage;

  const linkedSummary: LinkedCardSummary = {
    slug: isPersonal ? "nadia-biz" : "nadiakusuma",
    card_type: isPersonal ? "business" : "personal",
    display_name: "Nadia Kusuma",
    company: "Studio Karsa",
  };

  const canonicalUrl = `${appBaseUrl}/${
    isPersonal ? "nadiakusuma" : "nadia-biz"
  }`;

  return (
    <div className="flex flex-col items-center w-full select-none gap-3.5">
      {/* Dynamic Free / Premium Tier & Active Theme Pill */}
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-md transition-colors ${
          isDarkStage
            ? "bg-white/10 border-white/15 text-white"
            : "bg-white/85 border-black/10 text-zinc-900 shadow-xs"
        }`}
      >
        <span
          className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
          style={{ backgroundColor: activeTheme.tokens.swatch }}
        />
        <span className="text-xs font-semibold">{activeTheme.name}</span>
        <span className="opacity-35">·</span>
        {activeItem.tier === "premium" ? (
          <a
            href="#pricing"
            className={`t-mono font-mono-jb uppercase px-2 py-0.5 rounded-full font-semibold transition ${
              isDarkStage
                ? "bg-pink-500/25 text-pink-200 border border-pink-400/35"
                : "bg-pink-50 text-pink-700 border border-pink-200 hover:bg-pink-100"
            }`}
          >
            Premium
          </a>
        ) : (
          <span
            className={`t-mono font-mono-jb uppercase px-2 py-0.5 rounded-full font-semibold ${
              isDarkStage
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
            }`}
          >
            Free
          </span>
        )}
      </div>

      {/* Looped Stacked 3D Card Stage */}
      <div
        className={`relative w-full ${stageHeightClass} flex items-center justify-center overflow-visible`}
        style={{ touchAction: "pan-y" }}
      >
        <div
          className={`relative ${cardSizeClass}`}
          style={{ transform: "translateX(-12px)" }}
        >
          {HERO_THEME_DECK.map((item, idx) => {
            const depth = (idx - safeIndex + totalItems) % totalItems;
            const isFront = depth === 0;
            const isPeeking = depth === 1 || depth === 2;

            const preset =
              FALLBACK_THEME_PRESETS[item.slug] ??
              FALLBACK_THEME_PRESETS["paper-light"];
            const theme = resolveTheme(preset);
            const t = theme.tokens;

            const dragProgress = Math.max(0, Math.min(1, Math.abs(dragX) / 180));
            let tx = 0;
            let ty = 0;
            let scale = 1;
            let rotateDeg = 0;
            let opacity = 1;
            let zIndex = 30;

            if (isFront) {
              tx = dragX;
              ty = Math.abs(dragX) * 0.03;
              scale = 1;
              rotateDeg = dragX * 0.03;
              opacity = 1;
              zIndex = 30;
            } else if (depth === 1) {
              tx = 24 - dragProgress * 18;
              ty = 8 - dragProgress * 6;
              scale = 0.94 + dragProgress * 0.04;
              rotateDeg = 1.6 - dragProgress * 1.2;
              opacity = 0.94;
              zIndex = 20;
            } else if (depth === 2) {
              tx = 44 - dragProgress * 16;
              ty = 16 - dragProgress * 6;
              scale = 0.88 + dragProgress * 0.04;
              rotateDeg = 3.1 - dragProgress * 1.1;
              opacity = 0.78;
              zIndex = 10;
            } else {
              tx = 52;
              ty = 20;
              scale = 0.84;
              rotateDeg = 3.5;
              opacity = 0;
              zIndex = 1;
            }

            const cardFlipY = isFront ? activeFlipDeg : 0;
            const cardIsBack = isFront ? isActiveBack : false;

            const faceStyle: React.CSSProperties = {
              borderRadius: `${theme.cardRadiusPx}px`,
              backgroundColor: t.card_bg,
              border: `1px solid ${t.border}`,
              color: t.ink,
              boxShadow: isFront
                ? "0 24px 48px -18px rgba(15, 23, 42, 0.24), 0 6px 16px -4px rgba(15, 23, 42, 0.10)"
                : "0 12px 24px -12px rgba(15, 23, 42, 0.16)",
            };

            return (
              <div
                key={item.slug}
                role="button"
                tabIndex={isFront || isPeeking ? 0 : -1}
                aria-label={
                  isFront
                    ? `${theme.name} (${item.tier}) — ketuk untuk flip atau swipe untuk ganti tema`
                    : `Pilih tema ${theme.name}`
                }
                onPointerDown={isFront ? handlePointerDown : undefined}
                onPointerMove={isFront ? handlePointerMove : undefined}
                onPointerUp={isFront ? finishGesture : undefined}
                onPointerCancel={isFront ? finishGesture : undefined}
                onClick={isPeeking ? () => onIndexChange(idx) : undefined}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (isFront) {
                      setFlipState({
                        key: currentFlipKey,
                        deg: activeFlipDeg + 180,
                      });
                    } else if (isPeeking) {
                      onIndexChange(idx);
                    }
                  }
                }}
                className={`absolute inset-0 ${
                  isFront
                    ? "cursor-grab active:cursor-grabbing"
                    : isPeeking
                    ? "cursor-pointer"
                    : "pointer-events-none"
                }`}
                style={{
                  perspective: "1400px",
                  zIndex,
                  opacity,
                  transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale}) rotate(${rotateDeg}deg)`,
                  transition: dragging
                    ? "opacity 0.2s ease"
                    : "transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease",
                }}
              >
                {/* Inner 3D Flippable Card Body */}
                <div
                  className="relative w-full h-full"
                  style={{
                    transformStyle: "preserve-3d",
                    transform: `rotateY(${cardFlipY}deg)`,
                    transition: "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                >
                  {/* Front Face */}
                  <section
                    aria-hidden={cardIsBack}
                    className="carden-card-face"
                    style={{
                      ...faceStyle,
                      transform: "translateZ(2px)",
                      pointerEvents: isFront && !cardIsBack ? "auto" : "none",
                      zIndex: cardIsBack ? 1 : 3,
                    }}
                  >
                    <div className="w-full h-full pointer-events-none">
                      {isPersonal ? (
                        <PersonalFrontFace data={personalData} theme={theme} />
                      ) : (
                        <BusinessFrontFace data={businessData} theme={theme} />
                      )}
                    </div>
                  </section>

                  {/* Back Face (rendered for front card so tap-to-flip reveals full Link Hub / QR) */}
                  {isFront && (
                    <section
                      aria-hidden={!cardIsBack}
                      className="carden-card-face"
                      style={{
                        ...faceStyle,
                        transform: "rotateY(180deg) translateZ(2px)",
                        pointerEvents: cardIsBack ? "auto" : "none",
                        zIndex: cardIsBack ? 3 : 1,
                      }}
                    >
                      {isPersonal ? (
                        <PersonalBackFace
                          data={personalData}
                          links={links}
                          socials={socials}
                          linkedCard={linkedSummary}
                          theme={theme}
                          callbacks={{
                            onSwitchCard: onSwitchCardType,
                          }}
                        />
                      ) : (
                        <BusinessBackFace
                          slug="nadia-biz"
                          canonicalUrl={canonicalUrl}
                          data={businessData}
                          linkedCard={linkedSummary}
                          theme={theme}
                          callbacks={{
                            onSwitchCard: onSwitchCardType,
                          }}
                        />
                      )}
                    </section>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Swatch Dot Controls & Arrows */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            data-deck-nav="true"
            onClick={goPrev}
            aria-label="Tema sebelumnya"
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs transition cursor-pointer ${
              isDarkStage
                ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                : "border-black/15 bg-white/85 text-zinc-800 hover:bg-white"
            }`}
          >
            ←
          </button>

          <div className="flex items-center gap-1.5">
            {HERO_THEME_DECK.map((item, idx) => {
              const p = FALLBACK_THEME_PRESETS[item.slug];
              const active = idx === safeIndex;
              return (
                <button
                  key={item.slug}
                  type="button"
                  data-deck-nav="true"
                  onClick={() => onIndexChange(idx)}
                  aria-label={`Pilih tema ${p.name} (${item.tier})`}
                  title={`${p.name} · ${item.tier === "premium" ? "Premium" : "Free"}`}
                  className={`rounded-full transition-all cursor-pointer border ${
                    active
                      ? "w-6 h-3 border-black/30 shadow-xs"
                      : "w-3 h-3 border-black/20 opacity-75 hover:opacity-100"
                  }`}
                  style={{
                    backgroundColor: p.tokens.swatch,
                    boxShadow: active
                      ? isDarkStage
                        ? "0 0 0 2px rgba(255,255,255,0.65)"
                        : "0 0 0 2px rgba(17,24,39,0.55)"
                      : undefined,
                  }}
                />
              );
            })}
          </div>

          <button
            type="button"
            data-deck-nav="true"
            onClick={goNext}
            aria-label="Tema berikutnya"
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs transition cursor-pointer ${
              isDarkStage
                ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                : "border-black/15 bg-white/85 text-zinc-800 hover:bg-white"
            }`}
          >
            →
          </button>
        </div>

        <p className="t-caption opacity-65 text-center">
          Swipe kartu untuk lihat tema · Ketuk untuk flip{" "}
          {isActiveBack ? "(Belakang)" : "(Depan)"} ↻
        </p>
      </div>
    </div>
  );
}
