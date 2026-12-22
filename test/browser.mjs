// Headless browser test + screenshots. Uses the system Google Chrome via playwright-core.
// Run: node test/browser.mjs   (CHROME_PATH=... to override)
import http from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHOTS = join(ROOT, "screenshots");
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };

const server = http.createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(ROOT, p.endsWith("/") ? p + "index.html" : p));
    res.writeHead(200, { "content-type": TYPES[extname(p) || ".html"] || "text/plain" }).end(body);
  } catch { res.writeHead(404).end("nf"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let pass = 0, fail = 0;
async function check(name, fn) {
  try { await fn(); pass++; console.log("ok  -", name); }
  catch (e) { fail++; console.log("FAIL-", name, "\n     ", e.message.split("\n")[0]); }
}

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  const requests = [];
  ctx.on("request", (r) => requests.push(r.url()));
  // never load real tietiy.in pages in popups; the stock list itself is fetched live
  await ctx.route(/https:\/\/tietiy\.in\/(s|search)\//, (route) => route.fulfill({ status: 200, body: "stub", contentType: "text/html" }));
  const page = await ctx.newPage();
  return { ctx, page, requests };
}
const input = (page) => page.locator("tietiy-search >> nth=0").locator("input");
const options = (page) => page.locator("tietiy-search >> nth=0").locator('li[role=option][data-i]');
async function popupUrl(ctx, action) {
  const [p] = await Promise.all([ctx.waitForEvent("page"), action()]);
  const u = p.url(); await p.close(); return u;
}

// 1. desktop light on a hostile host page
await check("relia -> RELIANCE first, ARIA wiring, click opens new tab", async () => {
  const { ctx, page, requests } = await newPage();
  await page.goto(`${BASE}/test/host.html`);
  assert.equal(requests.filter((u) => u.includes("search.json")).length, 0, "fetched before focus (should be lazy)");
  await input(page).click();
  await input(page).pressSequentially("relia", { delay: 30 });
  await options(page).first().waitFor();
  assert.match(await options(page).first().innerText(), /Reliance Industries[\s\S]*RELIANCE/);
  assert.ok((await options(page).count()) <= 8);
  assert.equal(await input(page).getAttribute("aria-expanded"), "true");
  assert.equal(await input(page).getAttribute("role"), "combobox");
  // host CSS did not leak in
  const bg = await input(page).evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(bg, "rgb(255, 255, 255)");
  assert.equal(await input(page).evaluate((el) => getComputedStyle(el).fontSize), "16px");
  const ff = await options(page).first().locator(".n").evaluate((el) => getComputedStyle(el).fontFamily + "|" + getComputedStyle(el).letterSpacing);
  assert.ok(!/comic/i.test(ff) && ff.endsWith("|normal"), "host font leaked: " + ff);
  await page.screenshot({ path: join(SHOTS, "desktop-light.png") });
  const u = await popupUrl(ctx, () => options(page).first().click());
  assert.equal(u, "https://tietiy.in/s/RELIANCE/?ref=widget&site=127.0.0.1");
  // privacy: only search.json went off-host (+ the user's own navigation)
  const off = requests.filter((x) => !x.startsWith(BASE));
  assert.deepEqual([...new Set(off.map((x) => x.replace(/\/s\/.*$/, "/s/…")))].sort(),
    ["https://tietiy.in/data/nse/search.json", "https://tietiy.in/s/…"].sort());
  assert.equal((await ctx.cookies()).length, 0, "cookies set");
  await ctx.close();
});

await check("keyboard: hdfc bank -> HDFCBANK via Enter; ArrowDown x2 + ArrowUp + Enter", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/test/host.html`);
  await input(page).focus();
  await input(page).pressSequentially("hdfc bank", { delay: 20 });
  await options(page).first().waitFor();
  assert.match(await options(page).first().innerText(), /HDFCBANK/);
  let u = await popupUrl(ctx, () => input(page).press("Enter"));
  assert.match(u, /\/s\/HDFCBANK\/\?ref=widget/);
  await input(page).fill(""); await input(page).pressSequentially("hdfc", { delay: 20 });
  await options(page).nth(1).waitFor();
  const second = (await options(page).nth(1).locator(".s").innerText()).trim();
  await input(page).press("ArrowDown"); await input(page).press("ArrowDown");
  await input(page).press("ArrowDown"); await input(page).press("ArrowUp");
  assert.equal(await options(page).nth(1).getAttribute("aria-selected"), "true");
  assert.equal(await input(page).getAttribute("aria-activedescendant"), await options(page).nth(1).getAttribute("id"));
  u = await popupUrl(ctx, () => input(page).press("Enter"));
  assert.equal(u, `https://tietiy.in/s/${encodeURIComponent(second)}/?ref=widget&site=127.0.0.1`);
  await input(page).press("Escape");
  assert.equal(await input(page).getAttribute("aria-expanded"), "false");
  await ctx.close();
});

await check("infy -> INFY first", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/test/host.html`);
  await input(page).click(); await input(page).pressSequentially("infy");
  await options(page).first().waitFor();
  assert.equal((await options(page).first().locator(".s").innerText()).trim(), "INFY");
  await ctx.close();
});

await check("zzzz -> no results, Enter opens /search/?q=", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/test/host.html`);
  await input(page).click(); await input(page).pressSequentially("zzzz");
  const w = page.locator("tietiy-search").locator("li.m");
  await page.waitForFunction(() => document.querySelector("tietiy-search").shadowRoot.querySelector("li.m")?.textContent.includes("No matching"));
  assert.equal(await options(page).count(), 0);
  assert.match(await w.innerText(), /No matching stock/);
  const u = await popupUrl(ctx, () => input(page).press("Enter"));
  assert.equal(u, "https://tietiy.in/search/?q=zzzz&ref=widget");
  await ctx.close();
});

await check("dark theme readable (contrast >= 7) + screenshot", async () => {
  const { ctx, page } = await newPage({ colorScheme: "dark" });
  await page.goto(`${BASE}/test/host.html?theme=dark`);
  await input(page).click(); await input(page).pressSequentially("tata");
  await options(page).first().waitFor();
  await input(page).press("ArrowDown");
  const [fg, bg] = await input(page).evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  const lum = (c) => { const v = c.match(/\d+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  const ratio = (a + 0.05) / (b + 0.05);
  assert.ok(ratio >= 7, "contrast " + ratio.toFixed(1));
  await page.screenshot({ path: join(SHOTS, "desktop-dark.png") });
  await ctx.close();
});

await check("mobile 375px: no horizontal scroll, 16px input + screenshot; 320px fits", async () => {
  const { ctx, page } = await newPage({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(`${BASE}/demo/`);
  await input(page).tap(); await input(page).pressSequentially("infy");
  await options(page).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  assert.equal(await input(page).evaluate((el) => getComputedStyle(el).fontSize), "16px");
  await page.screenshot({ path: join(SHOTS, "mobile-375.png") });
  await page.setViewportSize({ width: 320, height: 640 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  const box = await input(page).boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 320);
  await ctx.close();
});

await check("fallback.json used when search.json fails; credit=off hides credit", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/test/host.html?src=${encodeURIComponent(BASE + "/nope.json")}&credit=off`);
  await input(page).click(); await input(page).pressSequentially("reliance");
  await options(page).first().waitFor();
  assert.match(await options(page).first().innerText(), /RELIANCE/);
  assert.equal(await page.locator("tietiy-search").locator(".c").isVisible(), false);
  await ctx.close();
});

await check("credit link attributes", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/test/host.html`);
  const a = page.locator("tietiy-search").locator(".c a");
  assert.equal(await a.getAttribute("href"), "https://tietiy.in/?ref=widget");
  assert.equal(await a.getAttribute("rel"), "nofollow noopener");
  assert.equal(await a.getAttribute("target"), "_blank");
  await ctx.close();
});

await check("demo page screenshot (light)", async () => {
  const { ctx, page } = await newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
  await page.goto(`${BASE}/demo/`);
  await page.locator("tietiy-search").nth(2).locator("input").click();
  await page.locator("tietiy-search").nth(2).locator("input").pressSequentially("adani");
  await page.locator("tietiy-search").nth(2).locator("li[data-i]").first().waitFor();
  await page.screenshot({ path: join(SHOTS, "demo-page.png"), fullPage: true });
  await ctx.close();
});

await browser.close(); server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
