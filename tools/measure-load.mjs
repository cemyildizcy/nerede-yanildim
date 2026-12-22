// How long a first and a second visit wait for the first answer. Needs the site on port 3220.
// Browser throttling doesn't reach the worker that downloads the engine, so a small proxy limits the speed.
import http from "node:http";
import { chromium } from "@playwright/test";

function proxy(port, mbit) {
  const perTick = (mbit * 1e6) / 8 / 50;
  let budget = perTick, sent = 0;
  const waiting = [];
  setInterval(() => { budget = perTick; while (budget > 0 && waiting.length) waiting.shift()(); }, 20).unref();
  const send = async (res, chunk) => {
    for (let i = 0; i < chunk.length;) {
      if (budget <= 0) await new Promise((r) => waiting.push(r));
      const n = Math.min(chunk.length - i, Math.max(1, Math.floor(budget)), 16384);
      budget -= n; sent += n;
      res.write(chunk.subarray(i, i + n));
      i += n;
    }
  };
  const s = http.createServer((q, res) => {
    http.get({ port: 3220, path: q.url, headers: { ...q.headers, host: "localhost:3220" } }, async (up) => {
      res.writeHead(up.statusCode, up.headers);
      for await (const c of up) await send(res, c);
      res.end();
    }).on("error", () => res.destroy());
  });
  return new Promise((r) => s.listen(port, () => r({ sent: () => sent, close: () => s.close() })));
}

async function run(port, mbit) {
  const via = await proxy(port, mbit);
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  const row = { "Mbit/s": mbit };
  for (const visit of ["first visit", "second visit"]) {
    const p = await c.newPage();
    await p.goto(`http://localhost:${port}/`);
    const t = Date.now(), before = via.sent();
    await p.getByRole("button", { name: "Kaybolan kök" }).click();
    await p.getByRole("button", { name: "Kontrol et" }).click();
    await p.getByRole("heading", { name: /İlk hata/ }).waitFor({ timeout: 70000 });
    row[visit] = ((Date.now() - t) / 1000).toFixed(1) + " s";
    row[`${visit} MB`] = ((via.sent() - before) / 1e6).toFixed(1);
    await p.close();
  }
  await b.close();
  via.close();
  return row;
}
console.table(await Promise.all([run(3231, 200), run(3232, 25), run(3233, 8)]));
process.exit(0);
