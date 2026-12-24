"use client";

import { useEffect, useRef, useState } from "react";
import type {
  BusinessCardData,
  Card,
  CardType,
  PersonalCardData,
} from "@/types/api";
import {
  BusinessFrontFace,
  PersonalFrontFace,
  resolveTheme,
} from "@/components/card-3d";

interface StackedCardDeckProps {
  cardType: CardType;
  cards: Card[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  onEditCard: (card: Card) => void;
  onAddCard: () => void;
  canAddMore: boolean;
  usedCount: number;
  maxCount: number;
}

export function StackedCardDeck({
  cardType,
  cards,
  activeIndex,
  onIndexChange,
  onEditCard,
  onAddCard,
  canAddMore,
  usedCount,
  maxCount,
}: StackedCardDeckProps) {
  const totalItems = cards.length + 1; // real cards + final translucent "+" ghost card
  const safeIndex =
    ((activeIndex % totalItems) + totalItems) % totalItems;
  const canLoop = totalItems > 1;

  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exitingIdx, setExitingIdx] = useState<number | null>(null);
  const [armedCardId, setArmedCardId] = useState<string | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const armTimerRef = useRef<number | null>(null);

  const clearArmedEdit = () => {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    setArmedCardId(null);
  };

  const armEditCard = (cardId: string) => {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
    }
    setArmedCardId(cardId);
    armTimerRef.current = window.setTimeout(() => {
      setArmedCardId(null);
      armTimerRef.current = null;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      if (armTimerRef.current !== null) {
        window.clearTimeout(armTimerRef.current);
      }
    };
  }, []);

  const dragRef = useRef({
    active: false,
    moved: false,
    axis: "undecided" as "undecided" | "horizontal" | "vertical",
    startX: 0,
    startY: 0,
    startTime: 0,
  });

  const goNext = () => {
    if (!canLoop) return;
    clearArmedEdit();
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    setExitingIdx(safeIndex);
    onIndexChange((safeIndex + 1) % totalItems);
    exitTimerRef.current = window.setTimeout(() => {
      setExitingIdx(null);
    }, 260);
  };

  const goPrev = () => {
    if (!canLoop) return;
    clearArmedEdit();
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      setExitingIdx(null);
    }
    onIndexChange((safeIndex - 1 + totalItems) % totalItems);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-deck-nav]")) return;
    dragRef.current = {
      active: true,
      moved: false,
      axis: "undecided",
      startX: e.clientX,
      startY: e.clientY,
      startTime: e.timeStamp,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    if (dragRef.current.axis === "undecided") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      // Ignore vertical scroll intent only; allow fluid bidirectional horizontal swipe
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current.axis = "vertical";
        dragRef.current.active = false;
        setDragging(false);
        setDragX(0);
        return;
      }
      dragRef.current.axis = "horizontal";
      dragRef.current.moved = true;
      clearArmedEdit();
      setDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }

    const clamped = Math.max(-240, Math.min(240, dx));
    setDragX(canLoop ? clamped : clamped * 0.22);
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    const dx = e.clientX - dragRef.current.startX;
    const dt = Math.max(1, e.timeStamp - dragRef.current.startTime);
    const vx = dx / dt;

    dragRef.current.active = false;
    setDragging(false);
    setDragX(0);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!wasMoved) {
      if (safeIndex < cards.length) {
        const frontCard = cards[safeIndex];
        if (armedCardId === frontCard.id) {
          clearArmedEdit();
          onEditCard(frontCard);
        } else {
          armEditCard(frontCard.id);
        }
      } else {
        clearArmedEdit();
        onAddCard();
      }
      return;
    }

    if (!canLoop) return;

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
    ? "w-[264px] h-[419px]"
    : "w-[336px] sm:w-[396px] max-w-[calc(100vw-56px)] aspect-[1.586/1]";

  const stageHeightClass = isPersonal
    ? "h-[448px]"
    : "h-[246px] sm:h-[278px]";

  // Compute circular stack depth & bidirectional swipe transform
  const getDeckSlotTransform = (idx: number) => {
    // depth: 0 = front, 1 = 1st behind, 2 = 2nd behind, ..., totalItems-1 = last card (pull-back target)
    const depth = (idx - safeIndex + totalItems) % totalItems;
    const isFront = depth === 0;
    const isPeeking = depth === 1 || depth === 2;
    const isVisible = depth <= 2;
    const isIncomingPrev = canLoop && depth === totalItems - 1;
    const isExiting = exitingIdx === idx && !isFront;

    const p = Math.max(0, Math.min(1, Math.abs(dragX) / 180));
    const pullingLeft = dragX < 0;
    const pullingRight = dragX > 0;

    let tx = 0;
    let ty = 0;
    let scale = 1;
    let rotateDeg = 0;
    let opacity = 1;
    let zIndex = 30;

    if (isExiting) {
      // Throw the released front card cleanly off to the left before tucking behind
      tx = -240;
      ty = 10;
      scale = 0.96;
      rotateDeg = -8;
      opacity = 0;
      zIndex = 40;
    } else if (pullingRight && isIncomingPrev) {
      // Pull the last discarded card back in from the left on top of the stack
      tx = -200 * (1 - p);
      ty = 8 * (1 - p);
      scale = 0.96 + 0.04 * p;
      rotateDeg = -6 * (1 - p);
      opacity = Math.min(1, 0.25 + p * 0.95);
      zIndex = 40;
    } else if (pullingRight) {
      // Shift visible stack backwards to the right and fade out the back card
      if (isFront) {
        tx = 24 * p;
        ty = 8 * p;
        scale = 1 - 0.06 * p;
        rotateDeg = 1.6 * p;
        opacity = 1 - 0.06 * p;
        zIndex = 30;
      } else if (depth === 1) {
        tx = 24 + 20 * p;
        ty = 8 + 8 * p;
        scale = 0.94 - 0.06 * p;
        rotateDeg = 1.6 + 1.5 * p;
        opacity = 0.94 - 0.16 * p;
        zIndex = 20;
      } else if (depth === 2) {
        tx = 44 + 14 * p;
        ty = 16 + 6 * p;
        scale = 0.88 - 0.05 * p;
        rotateDeg = 3.1 + 0.8 * p;
        opacity = 0.78 * (1 - p);
        zIndex = 10;
      } else {
        tx = 52;
        ty = 20;
        scale = 0.84;
        rotateDeg = 3.5;
        opacity = 0;
        zIndex = 1;
      }
    } else if (isFront) {
      tx = dragX;
      ty = Math.abs(dragX) * 0.03;
      scale = 1 - p * 0.02;
      rotateDeg = dragX * 0.035;
      opacity = pullingLeft ? 1 - p * 0.22 : 1;
      zIndex = 35;
    } else if (depth === 1) {
      tx = 24 * (1 - p);
      ty = 8 * (1 - p);
      scale = 0.94 + 0.06 * p;
      rotateDeg = 1.6 * (1 - p);
      opacity = 0.94 + 0.06 * p;
      zIndex = 20;
    } else if (depth === 2) {
      tx = 44 - 20 * p;
      ty = 16 - 8 * p;
      scale = 0.88 + 0.06 * p;
      rotateDeg = 3.1 - 1.5 * p;
      opacity = 0.78 + 0.16 * p;
      zIndex = 10;
    } else if (depth === 3 && pullingLeft) {
      // Softly materialize the next card behind slot 2 as the deck advances
      tx = 52 - 8 * p;
      ty = 20 - 4 * p;
      scale = 0.84 + 0.04 * p;
      rotateDeg = 3.5 - 0.4 * p;
      opacity = 0.78 * p;
      zIndex = 5;
    } else {
      tx = 52;
      ty = 20;
      scale = 0.84;
      rotateDeg = 3.5;
      opacity = 0;
      zIndex = 1;
    }

    return {
      depth,
      isFront,
      isPeeking,
      isVisible,
      tx,
      ty,
      scale,
      rotateDeg,
      opacity,
      zIndex,
    };
  };

  return (
    <div className="flex flex-col items-center w-full select-none">
      {/* Looped Stacked Deck Stage */}
      <div
        className={`relative w-full ${stageHeightClass} flex items-center justify-center overflow-visible`}
        style={{ touchAction: "pan-y" }}
      >
        <div
          className={`relative ${cardSizeClass} transition-transform duration-300`}
          style={{
            transform: canLoop ? "translateX(-12px)" : "translateX(0px)",
          }}
        >
          {/* Real Cards */}
          {cards.map((card, idx) => {
            const slot = getDeckSlotTransform(idx);
            const theme = resolveTheme(card.theme_preset, card.theme_overrides);
            const t = theme.tokens;
            const isSuspended = card.moderation_status === "suspended";

            return (
              <div
                key={card.id}
                role="button"
                tabIndex={slot.isFront || slot.isPeeking ? 0 : -1}
                aria-label={
                  slot.isFront
                    ? `Edit kartu ${card.card_data.display_name || card.slug}`
                    : `Bawa kartu ${card.card_data.display_name || card.slug} ke depan`
                }
                onPointerDown={slot.isFront ? handlePointerDown : undefined}
                onPointerMove={slot.isFront ? handlePointerMove : undefined}
                onPointerUp={slot.isFront ? finishSwipe : undefined}
                onPointerCancel={slot.isFront ? finishSwipe : undefined}
                onClick={
                  slot.isPeeking
                    ? () => {
                        clearArmedEdit();
                        onIndexChange(idx);
                      }
                    : undefined
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (slot.isFront) {
                      if (armedCardId === card.id) {
                        clearArmedEdit();
                        onEditCard(card);
                      } else {
                        armEditCard(card.id);
                      }
                    } else if (slot.isPeeking) {
                      clearArmedEdit();
                      onIndexChange(idx);
                    }
                  }
                }}
                className={`group absolute inset-0 overflow-hidden ${
                  slot.isFront || slot.isPeeking
                    ? "cursor-pointer"
                    : "pointer-events-none"
                }`}
                style={{
                  borderRadius: `${theme.cardRadiusPx}px`,
                  backgroundColor: t.card_bg,
                  border: `1px solid ${t.border}`,
                  color: t.ink,
                  zIndex: slot.zIndex,
                  opacity: slot.opacity,
                  transform: `translate3d(${slot.tx}px, ${slot.ty}px, 0) scale(${slot.scale}) rotate(${slot.rotateDeg}deg)`,
                  transition: dragging
                    ? "opacity 0.2s ease"
                    : "transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease, box-shadow 0.32s ease",
                  boxShadow: slot.isFront
                    ? "0 22px 44px -16px rgba(15, 23, 42, 0.22), 0 6px 14px -4px rgba(15, 23, 42, 0.10)"
                    : "0 12px 24px -12px rgba(15, 23, 42, 0.16)",
                }}
              >
                <div className="w-full h-full pointer-events-none">
                  {isPersonal ? (
                    <PersonalFrontFace
                      data={card.card_data as PersonalCardData}
                      theme={theme}
                    />
                  ) : (
                    <BusinessFrontFace
                      data={card.card_data as BusinessCardData}
                      theme={theme}
                    />
                  )}
                </div>

                {/* Status Badge (top-left of active front card) */}
                {slot.isFront && (
                  <div className="absolute top-3 left-3 z-10 pointer-events-none">
                    <span
                      className={`t-mono font-mono-jb uppercase px-2 py-0.5 rounded-full border backdrop-blur-xs shadow-xs ${
                        isSuspended
                          ? "bg-red-50/95 text-red-700 border-red-200"
                          : card.is_published
                          ? "bg-emerald-50/95 text-emerald-700 border-emerald-200"
                          : "bg-white/90 text-zinc-700 border-zinc-200"
                      }`}
                    >
                      {isSuspended
                        ? "Suspended"
                        : card.is_published
                        ? "Live"
                        : "Draft"}
                    </span>
                  </div>
                )}

                {/* Two-tap Edit Reveal Overlay — matches translucent "+" ghost card styling */}
                {slot.isFront && (
                  <div
                    aria-hidden={armedCardId !== card.id}
                    className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 p-6 text-center bg-white/55 backdrop-blur-xs transition-opacity duration-200 pointer-events-none ${
                      armedCardId === card.id ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    <span className="w-14 h-14 rounded-2xl border border-zinc-300 bg-white/85 text-zinc-900 shadow-xs flex items-center justify-center">
                      <svg
                        className="w-6 h-6"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                      </svg>
                    </span>

                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-zinc-900">
                        Edit Kartu
                      </p>
                      <p className="text-xs text-zinc-500">
                        Ketuk lagi untuk membuka Studio
                      </p>
                    </div>
                  </div>
                )}

                {/* Subtle desktop hover cue (hidden while two-tap overlay is active) */}
                {slot.isFront && armedCardId !== card.id && (
                  <div className="hidden sm:flex absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity items-end justify-center pb-2.5 pointer-events-none">
                    <span className="px-2.5 py-1 rounded-full bg-zinc-950/85 text-white text-[11px] font-medium backdrop-blur-xs">
                      Ketuk 2× untuk Edit Studio
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Translucent Ghost "+" Card — Equal Circular Member of the Looped Deck */}
          {(() => {
            const idx = cards.length;
            const slot = getDeckSlotTransform(idx);

            return (
              <div
                key="__add_card_slot__"
                role="button"
                tabIndex={slot.isFront || slot.isPeeking ? 0 : -1}
                aria-label={
                  canAddMore
                    ? `Tambah kartu ${cardType} baru`
                    : "Kuota penuh, upgrade paket"
                }
                onPointerDown={slot.isFront ? handlePointerDown : undefined}
                onPointerMove={slot.isFront ? handlePointerMove : undefined}
                onPointerUp={slot.isFront ? finishSwipe : undefined}
                onPointerCancel={slot.isFront ? finishSwipe : undefined}
                onClick={slot.isPeeking ? () => onIndexChange(idx) : undefined}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (slot.isFront) onAddCard();
                    else if (slot.isPeeking) onIndexChange(idx);
                  }
                }}
                className={`group absolute inset-0 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-3 p-6 text-center backdrop-blur-xs ${
                  slot.isFront || slot.isPeeking
                    ? "cursor-pointer"
                    : "pointer-events-none"
                } ${
                  canAddMore
                    ? "border-zinc-400/80 bg-white/45 hover:bg-white/65 hover:border-zinc-700"
                    : "border-zinc-300/80 bg-white/35 hover:bg-white/55"
                }`}
                style={{
                  zIndex: slot.zIndex,
                  opacity: slot.opacity,
                  transform: `translate3d(${slot.tx}px, ${slot.ty}px, 0) scale(${slot.scale}) rotate(${slot.rotateDeg}deg)`,
                  transition: dragging
                    ? "opacity 0.2s ease"
                    : "transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease, background-color 0.2s ease, border-color 0.2s ease",
                }}
              >
                <span
                  className={`w-14 h-14 rounded-2xl border flex items-center justify-center transition ${
                    canAddMore
                      ? "border-zinc-300 bg-white/85 text-zinc-900 group-hover:scale-105 group-hover:bg-zinc-950 group-hover:text-white group-hover:border-zinc-950 shadow-xs"
                      : "border-zinc-300 bg-white/75 text-zinc-500"
                  }`}
                >
                  <svg
                    className="w-6 h-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>

                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900">
                    {canAddMore
                      ? `Tambah ${isPersonal ? "Personal" : "Business"} Card`
                      : `Kuota ${isPersonal ? "Personal" : "Business"} Penuh`}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {canAddMore
                      ? `Terpakai ${usedCount} dari ${maxCount} slot`
                      : `${usedCount}/${maxCount} slot terpakai · Upgrade Premium`}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Minimal Circular Deck Dots (no left/right arrows) */}
      <div className="mt-3 flex items-center justify-center gap-1.5">
        {cards.map((c, idx) => {
          const active = idx === safeIndex;
          return (
            <button
              key={c.id}
              type="button"
              data-deck-nav="true"
              onClick={() => {
                clearArmedEdit();
                onIndexChange(idx);
              }}
              aria-label={`Pilih kartu ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                active
                  ? "w-6 bg-zinc-950"
                  : "w-2 bg-zinc-300 hover:bg-zinc-400"
              }`}
            />
          );
        })}
        <button
          type="button"
          data-deck-nav="true"
          onClick={() => {
            clearArmedEdit();
            onIndexChange(cards.length);
          }}
          aria-label="Ke kartu tambah baru"
          className={`h-4 px-1.5 rounded-full text-[10px] font-bold leading-none flex items-center justify-center transition cursor-pointer ${
            safeIndex === cards.length
              ? "bg-zinc-950 text-white"
              : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300"
          }`}
        >
          +
        </button>
      </div>
    </div>
  );
}
