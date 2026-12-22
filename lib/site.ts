// Address, titles and share image of every page. SITE_URL is set where the site is published.
import type { Metadata } from "next";
import type { Lang } from "./kinds.ts";
import { PATHS, T } from "./words.ts";

/** without a slash at the end */
export const SITE_URL = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3220")).replace(/\/+$/, "");

const ABOUT: Record<Lang, string> = {
  tr: "Matematik çözümünü satır satır yaz; kırmızı kalem ilk hatanı bulsun ve nedenini göstersin. Analiz III ve Modern Cebir soruları, adım adım ispatlar, kısa filmler.",
  en: "Write your maths solution line by line; the red pen finds your first mistake and shows you why. Questions from Analysis III and Modern Algebra, guided proofs, short films.",
};
export type Where = keyof (typeof PATHS)["tr"];

/** What a layout sets for all of its pages. */
export const base = (lang: Lang): Metadata => ({
  metadataBase: new URL(SITE_URL), applicationName: T.tr.name,
  icons: { icon: "/icon.svg", apple: "/icons/apple.png" }, appleWebApp: { capable: true, title: "Yanıldım?", statusBarStyle: "default" },
  ...page(lang, "home"),
});

export function page(lang: Lang, where: Where, name?: string): Metadata {
  const title = name ? `${name} · ${T[lang].name}` : T[lang].name;
  return {
    title, description: ABOUT[lang],
    alternates: { canonical: PATHS[lang][where], languages: { tr: PATHS.tr[where], en: PATHS.en[where], "x-default": PATHS.tr[where] } },
    openGraph: { type: "website", siteName: T.tr.name, title, description: ABOUT[lang], url: PATHS[lang][where], locale: lang === "tr" ? "tr_TR" : "en_GB", images: [{ url: `/share-${lang}.png`, width: 1200, height: 630, alt: T[lang].demo }] },
    twitter: { card: "summary_large_image", title, description: ABOUT[lang], images: [`/share-${lang}.png`] },
  };
}
