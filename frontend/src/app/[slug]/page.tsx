import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ApiEnvelope, PublicCardView } from "@/types/api";
import { PublicCardStage } from "@/components/public-card-stage";

const API_BASE_URL = (
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/+$/, "");

async function fetchPublicCard(slug: string): Promise<PublicCardView | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/public/cards/${encodeURIComponent(slug)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    const env = (await res.json()) as ApiEnvelope<PublicCardView>;
    if (!env.success || !env.data) return null;
    return env.data;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const card = await fetchPublicCard(slug);
  if (!card) {
    return { title: "Kartu Tidak Ditemukan" };
  }

  const name = card.card_data.display_name || card.slug;
  const headline = card.card_data.headline || "Kartu Identitas Digital 3D";
  const url = `${APP_BASE_URL}/${card.slug}`;

  return {
    title: name,
    description: `${name} — ${headline}`,
    openGraph: {
      title: `${name} · Cardén`,
      description: headline,
      url,
      type: "profile",
    },
  };
}

export default async function PublicCardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const card = await fetchPublicCard(slug);
  if (!card) {
    notFound();
  }

  return <PublicCardStage card={card} appBaseUrl={APP_BASE_URL} />;
}
