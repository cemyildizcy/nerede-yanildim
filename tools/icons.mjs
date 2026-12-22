// Draws the icons for the home screen from app/icon.svg.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const svg = readFileSync("app/icon.svg", "utf8");
const b = await chromium.launch();
for (const [name, size, room] of [["192", 192, 0], ["512", 512, 0], ["maskable", 512, 0.12], ["apple", 180, 0.06]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0;background:${room ? "#f6b92b" : "transparent"};display:grid;place-items:center;height:100vh"><div style="width:${size * (1 - 2 * room)}px;height:${size * (1 - 2 * room)}px">${svg.replace("<svg", '<svg width="100%" height="100%"')}</div>`);
  await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: !room });
}
await b.close();
