import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nerede yanıldım?", short_name: "Yanıldım?", description: "Matematik çözümünü satır satır yaz, ilk hatanı gör.", lang: "tr",
    id: "/", start_url: "/sorular", scope: "/", display: "standalone", background_color: "#f6b92b", theme_color: "#f6b92b", categories: ["education"],
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
