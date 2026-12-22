import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Cardén — Kartu Identitas Digital",
    short_name: "Cardén",
    description:
      "Satukan profil personal, tautan penting, dan kartu nama profesional Anda dalam satu tautan.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#F4F5F7",
    theme_color: "#111827",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
