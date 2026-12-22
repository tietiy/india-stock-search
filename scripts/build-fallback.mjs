// Builds fallback.json: the first N rows of tietiy.in's search.json (the list is
// popularity-ordered). Used by the widget only if search.json cannot be fetched.
// Usage: node scripts/build-fallback.mjs [count=200] [source-url-or-file]
import { readFile, writeFile } from "node:fs/promises";

const n = Number(process.argv[2] || 200);
const src = process.argv[3] || "https://tietiy.in/data/nse/search.json";
const UA = "Mozilla/5.0 (india-stock-search build script; +https://github.com/tietiy/india-stock-search)";
const rows = src.startsWith("http")
  ? await (await fetch(src, { headers: { "User-Agent": UA } })).json()
  : JSON.parse(await readFile(src, "utf8"));
if (!Array.isArray(rows) || rows.length < n) throw new Error("unexpected data shape");
const out = rows.slice(0, n).map(([s, name, al]) => [s, name, al || []]);
await writeFile(new URL("../fallback.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`fallback.json: ${out.length} rows from ${src}`);
