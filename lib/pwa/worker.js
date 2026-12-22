// Keeps the whole notebook on the device: pages, scripts, fonts, questions and the maths engine.
// Films are kept only after they have been opened once. VERSION and PAGES are put in front by app/sw.js/route.ts.
const CACHE = "nerede-" + VERSION;
const FILMS = "nerede-films";
const ENGINE = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json", "lib.zip"];

/** From an older release when the file is the same there (its name has a hash in it), otherwise from the network. */
async function take(cache, url, fixed) {
  for (let n = 1; ; n++) {
    try { return await once(cache, url, fixed); } catch (e) {
      if (n === 3 || !(e instanceof TypeError)) throw e; // only a broken connection is worth another try
      await new Promise((done) => setTimeout(done, 1000 * n));
    }
  }
}

async function once(cache, url, fixed) {
  const old = fixed && (await caches.match(url));
  const r = old || (await fetch(url, { cache: fixed ? "default" : "no-cache" }));
  if (!r.ok || r.redirected) throw new Error(url + " " + r.status);
  const copy = r.clone();
  await cache.put(url, r);
  return copy;
}

async function fill() {
  const cache = await caches.open(CACHE);
  const seen = new Set();
  // scripts name the scripts they load later (the editor is one of them), so they are followed too
  const follow = async (text) => {
    const found = [...text.matchAll(/(?:\/_next\/)?static\/[\w\-./~]+?\.(?:js|css|woff2)/g)].map((m) => (m[0].startsWith("/") ? m[0] : "/_next/" + m[0]));
    await Promise.all([...new Set(found)].filter((u) => !seen.has(u)).map(async (u) => {
      seen.add(u);
      try {
        const r = await take(cache, u, true);
        if (/\.js$/.test(u)) await follow(await r.text());
        if (/\.css$/.test(u)) await follow((await r.text()).replace(/url\(["']?(?:\.\.\/)+/g, "url(static/").replaceAll("url(static/static/", "url(static/"));
      } catch { /* a name in a comment, or a file only another browser needs */ }
    }));
  };
  for (const p of PAGES) await follow(await (await take(cache, p, false)).text());
  await Promise.all(["/check-worker.js", "/manifest.webmanifest", "/icon.svg", "/icons/192.png", "/desk/pen-red.webp", "/desk/pen-red-hold.webp", "/desk/eraser.webp", "/desk/sharpener.webp"].map((u) => take(cache, u, false).catch(() => undefined)));
  if (!(self.navigator.connection && self.navigator.connection.saveData)) {
    const { stamp } = await (await take(cache, "/engine/manifest.json", false)).json();
    await Promise.all(ENGINE.map((f) => take(cache, `/engine/${stamp}/${f}`, true).catch(() => undefined)));
  }
}

self.addEventListener("install", (e) => e.waitUntil(fill()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("nerede-") && k !== CACHE && k !== FILMS) await caches.delete(k);
  await self.clients.claim();
})()));

/** Fresh when there is a connection, from the device when there is none or it is slow. */
async function fresh(req, key) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(key, { ignoreSearch: true });
  const net = fetch(req).then((r) => { if (r.ok && !r.redirected) void cache.put(key, r.clone()); return r; });
  if (!kept) return net;
  net.catch(() => undefined);
  return Promise.race([net.catch(() => kept), new Promise((done) => setTimeout(() => done(kept), 2500))]);
}

async function kept(req) {
  const hit = await caches.match(req.url);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) (await caches.open(CACHE)).put(req.url, r.clone()).catch(() => undefined); // broken in the middle: not kept
  return r;
}

/** Videos are asked for in pieces. The first time the whole film is kept, afterwards the pieces are cut from it. */
async function film(req) {
  const cache = await caches.open(FILMS);
  let r = await cache.match(req.url);
  if (!r) {
    r = await fetch(req.url);
    if (!r.ok) return r;
    await cache.put(req.url, r.clone());
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (!range) return r;
  const all = await r.blob();
  const from = range[1] ? Number(range[1]) : all.size - Number(range[2]);
  const to = range[1] && range[2] ? Math.min(Number(range[2]), all.size - 1) : all.size - 1;
  return new Response(all.slice(from, to + 1), { status: 206, headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(to - from + 1), "Content-Range": `bytes ${from}-${to}/${all.size}` } });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/films/") && url.pathname.endsWith(".mp4")) e.respondWith(film(e.request));
  else if (e.request.mode === "navigate") e.respondWith(fresh(e.request, url.pathname));
  else if (e.request.headers.get("rsc") || url.searchParams.has("_rsc")) e.respondWith(fetch(e.request).catch(() => Response.error())); // Next falls back to a full page load
  else if (url.pathname === "/engine/manifest.json" || url.pathname === "/check-worker.js" || url.pathname.endsWith(".webmanifest")) e.respondWith(fresh(e.request, url.pathname));
  else if (/^\/(?:_next\/static|engine|films|desk|icons)\//.test(url.pathname) || url.pathname === "/icon.svg") e.respondWith(kept(e.request));
});
