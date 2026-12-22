"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BusinessCardData,
  CardLink,
  CardSocial,
  CardType,
  LinkedCardSummary,
  PersonalCardData,
  ThemeOverrides,
  ThemePreset,
} from "@/types/api";
import { resolveTheme } from "./theme-presets";
import {
  BusinessBackFace,
  BusinessFrontFace,
  PersonalBackFace,
  PersonalFrontFace,
  type CardEditorHooks,
  type CardFaceCallbacks,
} from "./card-faces";

export interface SolidCard3DHandle {
  flip: () => void;
  flipTo: (side: "front" | "back") => void;
  resetToFront: () => void;
}

export interface SolidCard3DProps {
  cardType: CardType;
  slug: string;
  canonicalUrl: string;
  cardData: PersonalCardData | BusinessCardData;
  themePreset?: ThemePreset | null;
  themeOverrides?: ThemeOverrides | null;
  links?: CardLink[];
  socials?: CardSocial[];
  linkedCard?: LinkedCardSummary | null;
  thicknessPx?: number;
  callbacks?: CardFaceCallbacks;
  editor?: CardEditorHooks;
  disableTapToFlip?: boolean;
  onFaceChange?: (side: "front" | "back") => void;
  onFlipAction?: (nextSide: "front" | "back") => void;
}

interface EdgeSegment {
  key: string;
  x: number;
  y: number;
  width: number;
  rotZ: number;
  color: string;
}

function buildPerimeterSegments(
  w: number,
  h: number,
  radius: number,
  edge: { top: string; side: string; bottom: string }
): EdgeSegment[] {
  if (w <= 0 || h <= 0) return [];
  const halfW = w / 2;
  const halfH = h / 2;
  const r = Math.min(radius, halfW, halfH);
  const straightW = Math.max(0, w - r * 2);
  const straightH = Math.max(0, h - r * 2);

  const segments: EdgeSegment[] = [
    { key: "top", x: 0, y: -halfH, width: straightW, rotZ: 0, color: edge.top },
    { key: "bottom", x: 0, y: halfH, width: straightW, rotZ: 0, color: edge.bottom },
    { key: "left", x: -halfW, y: 0, width: straightH, rotZ: 90, color: edge.side },
    { key: "right", x: halfW, y: 0, width: straightH, rotZ: -90, color: edge.side },
  ];

  const cornerSteps = 10;
  const dTheta = Math.PI / 2 / cornerSteps;
  const segLen = 2 * r * Math.sin(dTheta / 2) + 0.7;

  const corners = [
    { id: "tr", cx: halfW - r, cy: -halfH + r, startAngle: -Math.PI / 2, shade: edge.top },
    { id: "br", cx: halfW - r, cy: halfH - r, startAngle: 0, shade: edge.bottom },
    { id: "bl", cx: -halfW + r, cy: halfH - r, startAngle: Math.PI / 2, shade: edge.bottom },
    { id: "tl", cx: -halfW + r, cy: -halfH + r, startAngle: Math.PI, shade: edge.top },
  ];

  for (const corner of corners) {
    for (let i = 0; i < cornerSteps; i++) {
      const theta = corner.startAngle + (i + 0.5) * dTheta;
      const x = corner.cx + r * Math.cos(theta);
      const y = corner.cy + r * Math.sin(theta);
      const tangentDeg = (theta + Math.PI / 2) * (180 / Math.PI);
      segments.push({
        key: `${corner.id}-${i}`,
        x,
        y,
        width: segLen,
        rotZ: tangentDeg,
        color: corner.shade,
      });
    }
  }

  return segments;
}

export const SolidCard3D = forwardRef<SolidCard3DHandle, SolidCard3DProps>(
  function SolidCard3D(
    {
      cardType,
      slug,
      canonicalUrl,
      cardData,
      themePreset,
      themeOverrides,
      links = [],
      socials = [],
      linkedCard = null,
      thicknessPx = 7,
      callbacks,
      editor,
      disableTapToFlip = false,
      onFaceChange,
      onFlipAction,
    },
    ref
  ) {
    const theme = useMemo(
      () => resolveTheme(themePreset, themeOverrides),
      [themePreset, themeOverrides]
    );

    const cardRef = useRef<HTMLDivElement>(null);
    const [dimensions, setDimensions] = useState<{ w: number; h: number }>({
      w: cardType === "personal" ? 276 : 438,
      h: cardType === "personal" ? 438 : 276,
    });

    const [rot, setRot] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);

    const dragRef = useRef({
      active: false,
      moved: false,
      axis: "undecided" as "undecided" | "horizontal" | "vertical",
      startX: 0,
      startY: 0,
      startTime: 0,
      startRotX: 0,
      startRotY: 0,
      rotX: 0,
      rotY: 0,
    });

    const lastSideRef = useRef<"front" | "back">("front");

    const computeSide = (yDeg: number): "front" | "back" => {
      const normY = ((yDeg % 360) + 360) % 360;
      return normY > 90 && normY < 270 ? "back" : "front";
    };

    const commitRotation = useCallback(
      (nextX: number, nextY: number) => {
        dragRef.current.rotX = nextX;
        dragRef.current.rotY = nextY;
        setRot({ x: nextX, y: nextY });

        const nextSide = computeSide(nextY);
        if (nextSide !== lastSideRef.current) {
          lastSideRef.current = nextSide;
          onFaceChange?.(nextSide);
        }
      },
      [onFaceChange]
    );

    const toggleFlip = useCallback(
      (direction: 1 | -1 = 1) => {
        const curY = dragRef.current.rotY;
        const snappedBase = Math.round(curY / 180) * 180;
        const nextY = snappedBase + direction * 180;
        const nextSide = computeSide(nextY);
        setIsDragging(false);
        commitRotation(0, nextY);
        onFlipAction?.(nextSide);
      },
      [commitRotation, onFlipAction]
    );

    const flipTo = useCallback(
      (side: "front" | "back") => {
        const curY = dragRef.current.rotY;
        const currentSide = computeSide(curY);
        if (currentSide === side) {
          commitRotation(0, Math.round(curY / 180) * 180);
          return;
        }
        const baseTurn = Math.round(curY / 360) * 360;
        const nextY = side === "front" ? baseTurn : baseTurn + 180;
        setIsDragging(false);
        commitRotation(0, nextY);
        onFlipAction?.(side);
      },
      [commitRotation, onFlipAction]
    );

    const resetToFront = useCallback(() => {
      setIsDragging(false);
      commitRotation(0, 0);
    }, [commitRotation]);

    useImperativeHandle(
      ref,
      () => ({
        flip: toggleFlip,
        flipTo,
        resetToFront,
      }),
      [toggleFlip, flipTo, resetToFront]
    );

    // Track real rendered width/height (including responsive landscape width on <470px screens)
    useEffect(() => {
      const el = cardRef.current;
      if (!el) return;

      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setDimensions((prev) =>
            Math.abs(prev.w - rect.width) < 0.5 &&
            Math.abs(prev.h - rect.height) < 0.5
              ? prev
              : { w: rect.width, h: rect.height }
          );
        }
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, [cardType]);

    const halfThickness = thicknessPx / 2;
    const edgeSegments = useMemo(
      () =>
        buildPerimeterSegments(
          dimensions.w,
          dimensions.h,
          theme.cardRadiusPx,
          theme.tokens.edge_3d
        ),
      [dimensions.w, dimensions.h, theme.cardRadiusPx, theme.tokens.edge_3d]
    );

    const zSlices = useMemo(() => {
      const count = Math.ceil(thicknessPx / 1.25);
      const out: number[] = [];
      for (let i = 1; i < count; i++) {
        out.push(-halfThickness + (i * thicknessPx) / count);
      }
      return out;
    }, [thicknessPx, halfThickness]);

    const isEditMode = Boolean(editor);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (isEditMode) return;
      if ((e.target as HTMLElement).closest("a, button, [data-card-editable]"))
        return;
      dragRef.current.active = true;
      dragRef.current.moved = false;
      dragRef.current.axis = "undecided";
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.startTime = performance.now();
      dragRef.current.startRotX = dragRef.current.rotX;
      dragRef.current.startRotY = dragRef.current.rotY;
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;

      if (dragRef.current.axis === "undecided") {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          // Vertical intent: release to native page scroll (touch-action: pan-y)
          dragRef.current.axis = "vertical";
          dragRef.current.active = false;
          setIsDragging(false);
          return;
        }
        dragRef.current.axis = "horizontal";
        dragRef.current.moved = true;
        setIsDragging(true);
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }

      const nextY = dragRef.current.startRotY + dx * 0.72;
      // Subtle ±6deg vertical micro-tilt for tactile feel; snaps back to 0deg on release
      const nextX = Math.max(-6, Math.min(6, -dy * 0.08));
      commitRotation(nextX, nextY);
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      if (!dragRef.current.moved) {
        if (!disableTapToFlip) {
          const rect = e.currentTarget.getBoundingClientRect();
          const direction: 1 | -1 =
            e.clientX >= rect.left + rect.width / 2 ? 1 : -1;
          toggleFlip(direction);
        }
      } else {
        const dx = e.clientX - dragRef.current.startX;
        const dt = Math.max(1, performance.now() - dragRef.current.startTime);
        const vx = dx / dt; // px/ms
        const baseY = Math.round(dragRef.current.startRotY / 180) * 180;

        let snappedY: number;
        if (Math.abs(vx) > 0.35 && Math.abs(dx) > 24) {
          snappedY = baseY + (dx > 0 ? 180 : -180);
        } else {
          snappedY = Math.round(dragRef.current.rotY / 180) * 180;
        }

        const prevSide = computeSide(dragRef.current.startRotY);
        const snappedSide = computeSide(snappedY);
        commitRotation(0, snappedY);
        if (snappedSide !== prevSide) {
          onFlipAction?.(snappedSide);
        }
      }
    };

    const isBack = computeSide(rot.y) === "back";
    const t = theme.tokens;

    const faceStyle: React.CSSProperties = {
      borderRadius: `${theme.cardRadiusPx}px`,
      backgroundColor: t.card_bg,
      border: `1px solid ${t.border}`,
      color: t.ink,
      boxShadow:
        "0 24px 48px -18px rgba(15, 23, 42, 0.22), 0 6px 16px -4px rgba(15, 23, 42, 0.10)",
    };

    const sizeClass =
      cardType === "personal"
        ? "w-[276px] h-[438px]"
        : isEditMode
        ? "w-[438px] max-w-[calc(100vw-24px)] min-h-[268px] aspect-[1.586/1]"
        : "w-[438px] max-w-[calc(100vw-32px)] aspect-[1.586/1]";

    return (
      <div
        className="carden-scene w-full flex items-center justify-center py-2"
        aria-label="Interactive 3D Card"
      >
        <div
          ref={cardRef}
          role={isEditMode ? undefined : "button"}
          tabIndex={isEditMode ? undefined : 0}
          aria-pressed={isEditMode ? undefined : isBack}
          title={
            isEditMode
              ? undefined
              : "Drag untuk memutar 3D · Ketuk untuk flip"
          }
          onPointerDown={isEditMode ? undefined : handlePointerDown}
          onPointerMove={isEditMode ? undefined : handlePointerMove}
          onPointerUp={isEditMode ? undefined : finishDrag}
          onPointerCancel={isEditMode ? undefined : finishDrag}
          onKeyDown={
            isEditMode
              ? undefined
              : (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleFlip();
                  }
                }
          }
          className={`carden-card-3d ${sizeClass} ${isDragging ? "is-dragging" : ""}`}
          style={{
            transform: `rotateX(${rot.x.toFixed(1)}deg) rotateY(${rot.y.toFixed(1)}deg)`,
            cursor: isEditMode ? "default" : undefined,
            touchAction: isEditMode ? "manipulation" : "pan-y",
          }}
        >
          {/* Front Face */}
          <section
            aria-label="Front Face"
            aria-hidden={isBack}
            className="carden-card-face"
            style={{
              ...faceStyle,
              transform: `translateZ(${halfThickness}px)`,
              pointerEvents: isBack ? "none" : "auto",
              zIndex: isBack ? 1 : 3,
            }}
          >
            {cardType === "personal" ? (
              <PersonalFrontFace
                data={cardData as PersonalCardData}
                theme={theme}
                editor={editor}
              />
            ) : (
              <BusinessFrontFace
                data={cardData as BusinessCardData}
                theme={theme}
                editor={editor}
              />
            )}
          </section>

          {/* Solid Internal Z-Slices */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ transformStyle: "preserve-3d" }}
          >
            {zSlices.map((z, idx) => (
              <div
                key={idx}
                className="absolute inset-0 pointer-events-none"
                style={{
                  borderRadius: `${theme.cardRadiusPx}px`,
                  backgroundColor: t.edge_3d.side,
                  transform: `translateZ(${z.toFixed(2)}px)`,
                }}
              />
            ))}
          </div>

          {/* Solid 3D Perimeter Walls (Straight Sides + Rounded Corner Arcs) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ transformStyle: "preserve-3d" }}
          >
            {edgeSegments.map((seg) => (
              <div
                key={seg.key}
                className="absolute left-1/2 top-1/2 pointer-events-none"
                style={{
                  width: `${seg.width.toFixed(2)}px`,
                  height: `${thicknessPx}px`,
                  backgroundColor: seg.color,
                  backfaceVisibility: "visible",
                  transform: `translate(-50%, -50%) translate3d(${seg.x.toFixed(
                    2
                  )}px, ${seg.y.toFixed(2)}px, 0) rotateZ(${seg.rotZ.toFixed(
                    2
                  )}deg) rotateX(90deg)`,
                }}
              />
            ))}
          </div>

          {/* Back Face */}
          <section
            aria-label="Back Face"
            aria-hidden={!isBack}
            className="carden-card-face"
            style={{
              ...faceStyle,
              transform: `rotateY(180deg) translateZ(${halfThickness}px)`,
              pointerEvents: isBack ? "auto" : "none",
              zIndex: isBack ? 3 : 1,
            }}
          >
            {cardType === "personal" ? (
              <PersonalBackFace
                data={cardData as PersonalCardData}
                links={links}
                socials={socials}
                linkedCard={linkedCard}
                theme={theme}
                callbacks={callbacks}
                editor={editor}
              />
            ) : (
              <BusinessBackFace
                slug={slug}
                canonicalUrl={canonicalUrl}
                data={cardData as BusinessCardData}
                linkedCard={linkedCard}
                theme={theme}
                callbacks={callbacks}
                editor={editor}
              />
            )}
          </section>
        </div>
      </div>
    );
  }
);
