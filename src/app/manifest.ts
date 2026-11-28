import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "حارة 34 — من الحارة إلى كأس العالم",
    short_name: "حارة 34",
    description: "اكتشاف مواهب كرة القدم في فرق الحواري بإشراف مدربين سعوديين معتمدين.",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f4ec",
    theme_color: "#0e2a1f",
    categories: ["sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "مبارياتي", url: "/coach" },
      { name: "الترتيب", url: "/standings" },
      { name: "أبنائي", url: "/guardian" },
    ],
  };
}
