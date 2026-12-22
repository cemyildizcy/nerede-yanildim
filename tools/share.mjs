// node tools/share.mjs : share images and the pictures in docs/, taken from the running site on port 3220
import { chromium } from "@playwright/test";
const site = "http://localhost:3220";
const b = await chromium.launch();
async function shot(path, file, width, height, before) {
  const page = await b.newPage({ viewport: { width, height }, locale: "tr-TR" });
  await page.goto(site + path);
  await before(page);
  await page.screenshot({ path: file });
  await page.close();
}
const corrected = async (page) => { await page.locator(".teacher.shown").waitFor({ timeout: 15000 }); await page.waitForTimeout(1600); };
const share = async (page) => {
  // room for a preview: no navigation, no footer
  await page.addStyleTag({ content: ".top nav, .foot, .demo figcaption, .own, .eraser, .sharpener { display: none !important } .hero { min-height: 630px; padding-top: 0; padding-bottom: 0; } .top { display: none }" });
  await corrected(page);
};
await Promise.all([
  shot("/", "public/share-tr.png", 1200, 630, share), shot("/en", "public/share-en.png", 1200, 630, share),
  shot("/", "docs/screenshot.png", 1920, 1080, corrected),
  shot("/yaz?soru=analiz3-soz-1", "docs/correction.png", 1920, 1080, async (page) => {
    await page.locator("math-field").waitFor();
    await page.waitForTimeout(400);
    await page.locator("math-field").click();
    await page.keyboard.type("V(x,y,z)=xyz", { delay: 15 });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    await page.keyboard.type("xy+yz+xz=24", { delay: 15 });
    await page.locator(".dock .main").click();
    await page.locator(".answer.shown").waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
  }),
]);
await b.close();
