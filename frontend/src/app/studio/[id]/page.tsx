"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { Card, ThemePack } from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { StudioEditor } from "@/components/studio/studio-editor";

export default function StudioPage() {
  const params = useParams<{ id: string }>();
  const cardId = params.id;
  const router = useRouter();
  const { me, loading: authLoading } = useAuth();

  const [card, setCard] = useState<Card | null>(null);
  const [themePacks, setThemePacks] = useState<ThemePack[]>([]);
  const [businessCards, setBusinessCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!me) {
      router.replace("/login");
    } else if (me.user.role === "admin") {
      router.replace("/admin");
    }
  }, [authLoading, me, router]);

  useEffect(() => {
    if (!me || !cardId) return;
    let cancelled = false;

    (async () => {
      try {
        const [cardRes, themesRes, bizRes] = await Promise.all([
          apiRequest<Card>(`/api/v1/cards/${cardId}`, { auth: true }),
          apiRequest<ThemePack[]>("/api/v1/themes"),
          apiRequest<Card[]>("/api/v1/cards?card_type=business", {
            auth: true,
          }),
        ]);
        if (cancelled) return;
        setCard(cardRes.data);
        setThemePacks(themesRes.data || []);
        setBusinessCards(bizRes.data || []);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Kartu tidak ditemukan atau gagal dimuat."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [me, cardId]);

  if (authLoading || loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F5F7] text-xs text-zinc-500">
        Memuat Live 3D Studio...
      </div>
    );
  }

  if (!me || me.user.role === "admin") return null;

  if (error || !card) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[#F4F5F7] px-4 text-center gap-4">
        <p className="text-sm font-medium text-red-700">
          {error || "Kartu tidak ditemukan."}
        </p>
        <Link
          href="/dashboard"
          className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-medium"
        >
          ← Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  return (
    <StudioEditor
      key={`${card.id}-${card.updated_at}`}
      initialCard={card}
      themePacks={themePacks}
      businessCards={businessCards}
      entitlement={me.entitlement}
      onCardSynced={setCard}
    />
  );
}
