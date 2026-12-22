import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
for (const f of ["search.js", "search.min.js", "fallback.json"]) {
  const b = readFileSync(new URL("../" + f, import.meta.url));
  console.log(f.padEnd(15), String(b.length).padStart(7), "B raw", String(gzipSync(b, { level: 9 }).length).padStart(6), "B gzip");
}
