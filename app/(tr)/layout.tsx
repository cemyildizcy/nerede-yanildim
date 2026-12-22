import type { Metadata, Viewport } from "next";
import "../globals.css";
import { TEXT } from "../../lib/site.ts";

export const metadata: Metadata = { title: TEXT.tr.title, description: TEXT.tr.description, alternates: { languages: { tr: "/", en: "/en" } } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="tr"><body>{children}</body></html>;
}
