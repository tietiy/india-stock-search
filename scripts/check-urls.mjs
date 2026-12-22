// Checks that N random symbols' widget target URLs return HTTP 200 on tietiy.in.
// Usage: node scripts/check-urls.mjs [n=10]
const S = (await import("../search.js")).default;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const rows = await (await fetch("https://tietiy.in/data/nse/search.json", { headers: { "User-Agent": UA } })).json();
const n = Number(process.argv[2] || 10);
const pick = Array.from({ length: n }, () => rows[Math.floor(Math.random() * rows.length)][0]);
let bad = 0;
for (const sym of pick) {
  const url = S.stockUrl(sym, "example.com");
  const r = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA }, redirect: "manual" });
  if (r.status !== 200) bad++;
  console.log(r.status, url);
}
const q = S.searchUrl("zzzz");
const r = await fetch(q, { method: "HEAD", headers: { "User-Agent": UA } });
console.log(r.status, q);
process.exit(bad || r.status !== 200 ? 1 : 0);
