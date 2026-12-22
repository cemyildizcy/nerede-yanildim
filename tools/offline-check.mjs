// npm run offline : does the notebook work without a connection, and does a new release arrive?
// Needs `npm run build` and the site on port 3220. A small proxy stands between browser and site, so the "connection" can
// really be cut (the proxy is closed) and a new release can be played (other bytes in sw.js, another sentence in the pages).
import { chromium } from "@playwright/test";
import http from "node:http";

const PORT = 3229;
let release = 1;
const sockets = new Set();
const server = http.createServer((req, res) => {
  const up = http.request({ host: "localhost", port: 3220, path: req.url, method: req.method, headers: { ...req.headers, "accept-encoding": "identity", ...(release > 1 ? { "if-none-match": "" } : {}) } }, (r) => {
    const change = release > 1 && /sw\.js|text\/html/.test(req.url + (r.headers["content-type"] ?? ""));
    if (!change) { res.writeHead(r.statusCode, r.headers); r.pipe(res); return; }
    const parts = [];
    r.on("data", (c) => parts.push(c)).on("end", () => {
      const text = Buffer.concat(parts).toString("utf8").replace('const VERSION = "', `const VERSION = "r${release}-`).replaceAll("Yazdıkların bu cihazdan çıkmaz.", `Sürüm ${release}`);
      const { "content-length": _, "transfer-encoding": __, etag, ...headers } = r.headers; // new bytes, new ETag
      res.writeHead(r.statusCode, headers);
      res.end(text);
    });
  });
  up.on("error", () => res.destroy());
  req.pipe(up);
});
server.on("connection", (s) => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
const connect = () => new Promise((ok) => server.listen(PORT, ok));
const cut = () => new Promise((ok) => { server.close(ok); for (const s of sockets) s.destroy(); });

const site = `http://localhost:${PORT}`;
const results = [];
const say = (name, ok, more = "") => { results.push(ok); console.log(ok ? "ok  " : "FAIL", name, more); };
await connect();
const browser = await chromium.launch();
const context = await browser.newContext({ locale: "tr-TR", viewport: { width: 390, height: 844 }, hasTouch: true });
const page = await context.newPage();
const t0 = Date.now();
await page.goto(site + "/");
const worker = () => page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.state; });
say("service worker is ready after the first visit", (await worker()) !== undefined, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
const kept = await page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).length; return out; });
say("files are on the device", Object.values(kept).some((n) => n > 40), JSON.stringify(kept));
say("no film was fetched", !Object.keys(kept).includes("nerede-films"));

const paste = (t) => page.locator("math-field").evaluate((el, s) => { const d = new DataTransfer(); d.setData("text/plain", s); (el.shadowRoot.querySelector("[contenteditable], [part=keyboard-sink], textarea") ?? el).dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, composed: true, cancelable: true })); }, t);
async function solve(id, text) {
  await page.goto(`${site}/yaz?soru=${id}`);
  await page.locator("math-field").waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  await page.locator("math-field").click();
  await paste(text);
  await page.locator(".dock .main").click();
  await page.waitForFunction(() => { const s = document.querySelector(".status")?.textContent ?? ""; return s && !s.endsWith("…"); }, null, { timeout: 45000 });
  return page.locator(".status").innerText();
}
// one film while there is a connection
await page.goto(`${site}/yaz`);
await page.locator("math-field").waitFor();
await page.waitForTimeout(400);
await page.locator("math-field").click();
await paste("(x+3)^2\n= x^2 + 9");
await page.locator(".dock .main").click();
await page.getByRole("button", { name: "Nedenini izle" }).click({ timeout: 40000 });
await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.3, null, { timeout: 15000 });
await page.waitForTimeout(500);

await cut();
const s1 = await solve("cebir-devirli-1", "ord(5) = 12\nord(9) = 12/3 = 4");
say("cold start without a connection: a group question is checked", /Hepsi doğru/.test(s1), s1);
const s2 = await solve("analiz3-egri-1", "r'(t) = (-sin t, cos t, 1)\n|r'(t)| = 1");
say("without a connection: a mistake in Analysis III is found", /İlk hata 2/.test(s2), s2);
await page.goto(`${site}/ispat?i=lagrange`);
say("without a connection: proofs open", (await page.locator(".cards button").count()) === 7);
await page.goto(`${site}/sorular`);
await page.locator(".worded a").first().click();
await page.waitForURL(/soru=/, { timeout: 15000 }).catch(() => undefined);
say("without a connection: links inside the site work", /soru=/.test(page.url()));
say("the page says that there is no connection, or stays quiet, but never fails", !/ERR_|bağlantı kurulamadı/i.test(await page.locator("body").innerText()));
const film = await page.evaluate(async () => { const r = await fetch("/films/square-tr.mp4", { headers: { Range: "bytes=100-199" } }); return [r.status, (await r.arrayBuffer()).byteLength]; }).catch((e) => String(e));
say("the film that was opened once still plays", film[0] === 206 && film[1] === 100, JSON.stringify(film));

// a new release
release = 2;
await connect();
// React puts its own sentence back once it runs, so the delivered page is read, not the screen
const now = await (await page.goto(site + "/")).text();
await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; await r.update(); await new Promise((ok) => { const w = r.installing ?? r.waiting; if (!w || w.state === "installed") ok(); else w.addEventListener("statechange", () => w.state !== "installing" && ok()); }); });
say("with a connection the new page is shown at once", now.includes("Sürüm 2"));
await page.close();
await new Promise((r) => setTimeout(r, 700));
const later = await context.newPage();
await later.goto(site + "/sorular");
await later.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 800))));
const names = await later.evaluate(() => caches.keys());
say("the old release is cleared away", names.filter((n) => n !== "nerede-films").length === 1 && names.some((n) => n.startsWith("nerede-r2-")), JSON.stringify(names));
await cut();
const cold = await (await later.goto(site + "/hatalarim")).text();
say("without a connection the new release is there", cold.includes("Sürüm 2"));
await browser.close();
const good = results.filter(Boolean).length;
console.log(`${good} of ${results.length}`);
process.exit(good === results.length ? 0 : 1);
