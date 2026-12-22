import { redirect } from "next/navigation";

/**
 * Statistik kartu kini tampil langsung secara inline di Dashboard (/dashboard)
 * berdampingan dengan tumpukan kartu (Stacked Card Deck).
 */
export default function CardAnalyticsRedirectPage() {
  redirect("/dashboard");
}
