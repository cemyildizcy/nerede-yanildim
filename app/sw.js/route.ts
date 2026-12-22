// The service worker. It is written out once per build, so that every release has its own bytes and the browser notices it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PATHS } from "../../lib/words.ts";

export const dynamic = "force-static";

export function GET(): Response {
  const code = readFileSync(join(process.cwd(), "lib/pwa/worker.js"), "utf8");
  const { stamp } = JSON.parse(readFileSync(join(process.cwd(), "public/engine/manifest.json"), "utf8")) as { stamp: string };
  const pages = [...Object.values(PATHS.tr), ...Object.values(PATHS.en)];
  const head = `const VERSION = ${JSON.stringify(`${stamp.slice(0, 8)}-${Date.now().toString(36)}`)};\nconst PAGES = ${JSON.stringify(pages)};\n`;
  return new Response(head + code, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
}
