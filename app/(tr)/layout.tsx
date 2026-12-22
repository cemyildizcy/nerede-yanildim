import type { Metadata, Viewport } from "next";
import "../globals.css";
import { base } from "../../lib/site.ts";

export const metadata: Metadata = base("tr");
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6b92b", viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="tr"><body>{children}</body></html>;
}
