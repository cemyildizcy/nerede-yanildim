import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site.ts";
import type { Where } from "../lib/site.ts";
import { PATHS } from "../lib/words.ts";

export default function sitemap(): MetadataRoute.Sitemap {
  return (Object.keys(PATHS.tr) as Where[]).filter((k) => k !== "mistakes").flatMap((k) => {
    const languages = { tr: SITE_URL + PATHS.tr[k], en: SITE_URL + PATHS.en[k] };
    return [{ url: languages.tr, alternates: { languages } }, { url: languages.en, alternates: { languages } }];
  });
}
