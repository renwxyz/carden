"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CardEventType, PublicCardView } from "@/types/api";
import { apiRequest, getPublicVCardURL } from "@/lib/api-client";
import { resolveTheme, SolidCard3D } from "@/components/card-3d";

interface PublicCardStageProps {
  card: PublicCardView;
  appBaseUrl: string;
}

export function PublicCardStage({ card, appBaseUrl }: PublicCardStageProps) {
  const router = useRouter();
  const viewTrackedRef = useRef(false);

  const theme = useMemo(
    () => resolveTheme(card.theme_preset, card.theme_overrides),
    [card.theme_preset, card.theme_overrides]
  );

  const canonicalUrl = `${appBaseUrl.replace(/\/+$/, "")}/${card.slug}`;

  const trackEvent = useCallback(
    (eventType: CardEventType, targetId?: string) => {
      const referrer =
        typeof document !== "undefined" ? document.referrer : "";
      void apiRequest(
        `/api/v1/public/cards/${encodeURIComponent(card.slug)}/events`,
        {
          method: "POST",
          body: {
            event_type: eventType,
            ...(targetId ? { target_id: targetId } : {}),
            ...(referrer ? { referrer_host: referrer } : {}),
          },
        }
      ).catch(() => {
        // Non-blocking analytics
      });
    },
    [card.slug]
  );

  useEffect(() => {
    if (viewTrackedRef.current) return;
    viewTrackedRef.current = true;
    trackEvent("view");
  }, [trackEvent]);

  const handleSaveContact = useCallback(() => {
    trackEvent("vcf_download");
    const vcfUrl = getPublicVCardURL(card.slug);
    const a = document.createElement("a");
    a.href = vcfUrl;
    a.download = `${card.slug}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [card.slug, trackEvent]);

  const t = theme.tokens;

  return (
    <div
      className="min-h-[100dvh] flex flex-col justify-between transition-colors duration-300"
      style={{
        backgroundColor: t.stage_bg,
        color: t.page_ink,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${
          theme.isDarkStage
            ? "rgba(255,255,255,0.04)"
            : "rgba(255,255,255,0.72)"
        } 0%, transparent 65%), radial-gradient(${t.canvas_dot} 1px, transparent 1px)`,
        backgroundSize: "100% 100%, 22px 22px",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Pure, distraction-free 3D Card Hero */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <SolidCard3D
          cardType={card.card_type}
          slug={card.slug}
          canonicalUrl={canonicalUrl}
          cardData={card.card_data}
          themePreset={card.theme_preset}
          themeOverrides={card.theme_overrides}
          links={card.links}
          socials={card.socials}
          linkedCard={card.linked_card}
          onFlipAction={() => trackEvent("flip")}
          callbacks={{
            onLinkClick: (link) => trackEvent("link_click", link.id),
            onSocialClick: (soc) => trackEvent("social_click", soc.id),
            onSwitchCard: (linkedSlug) => {
              trackEvent("switch_card");
              router.push(`/${encodeURIComponent(linkedSlug)}`);
            },
            onSaveVCard: handleSaveContact,
          }}
        />
      </main>

      {/* Quiet Cardén Branding Only */}
      <footer className="w-full pb-6 pt-2 px-4 text-center">
        <Link
          href="/"
          aria-label="Cardén"
          className="t-body-md font-semibold tracking-tight opacity-45 hover:opacity-85 transition"
        >
          Cardén
        </Link>
      </footer>
    </div>
  );
}
