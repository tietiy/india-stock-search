// Ranking unit tests. Run: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../search.js");

const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "fallback.json"), "utf8"));
// a few extra rows so substring / ordering edge cases are covered offline
rows.push(["RELIABLE", "Reliable Data Services Ltd", []], ["MHRIL", "Mahindra Holidays & Resorts India Ltd", ["mhr"]],
  ["HDFCAMC", "HDFC Asset Management Company Ltd", ["hdfc amc"]], ["ZZTEST", "Zebra Zone Ltd", []]);
const ix = S.buildIndex(rows);
const top = (q, n = 8) => S.rank(ix, q, n).map((e) => e.s);

test("exact symbol wins", () => {
  assert.equal(top("infy")[0], "INFY");
  assert.equal(top("TCS")[0], "TCS");
  assert.equal(top("m&m")[0], "M&M");
});
test("symbol prefix: relia -> RELIANCE first (popularity tie-break)", () => {
  assert.equal(top("relia")[0], "RELIANCE");
  assert.ok(top("relia").includes("RELIABLE"));
});
test("alias / name: hdfc bank -> HDFCBANK", () => assert.equal(top("hdfc bank")[0], "HDFCBANK"));
test("nickname: RIL -> RELIANCE, sbi -> SBIN", () => {
  assert.equal(top("RIL")[0], "RELIANCE");
  assert.equal(top("sbi")[0], "SBIN");
});
test("word prefixes in any order", () => assert.equal(top("state bank")[0], "SBIN"));
test("tolerates Ltd / punctuation / case", () => {
  assert.equal(top("Infosys Ltd")[0], "INFY");
  assert.equal(top("  HDFC-Bank  ")[0], "HDFCBANK");
  assert.equal(top("reliance industries limited")[0], "RELIANCE");
});
test("compact name: hdfcbank, bhartiairtel", () => {
  assert.equal(top("hdfcbank")[0], "HDFCBANK");
  assert.equal(top("bhartiairtel")[0], "BHARTIARTL");
});
test("typos: relaince, infosis, tata consultency", () => {
  assert.equal(top("relaince")[0], "RELIANCE");
  assert.equal(top("infosis")[0], "INFY");
  assert.equal(top("tata consultency")[0], "TCS");
});
test("no match", () => {
  assert.deepEqual(top("qqqqxx"), []);
  assert.deepEqual(top(""), []);
  assert.deepEqual(top("   "), []);
});
test("at most 8 results by default", () => assert.ok(S.rank(ix, "a").length <= 8));
test("urls", () => {
  assert.equal(S.stockUrl("M&M", "example.com"), "https://tietiy.in/s/M%26M/?ref=widget&site=example.com");
  assert.equal(S.stockUrl("INFY", ""), "https://tietiy.in/s/INFY/?ref=widget");
  assert.equal(S.searchUrl("zz zz"), "https://tietiy.in/search/?q=zz%20zz&ref=widget");
});
test("dist", () => {
  assert.equal(S.dist("relaince", "reliance", 2), 1);
  assert.equal(S.dist("abc", "xyz", 1), 2);
});
test("bad rows are skipped", () => assert.equal(S.buildIndex([null, [], ["X", "X Ltd"]]).length, 1));
test("speed: full-size list ranks in < 15 ms per query", () => {
  const big = S.buildIndex(Array.from({ length: 14 }, () => rows).flat());
  const t = process.hrtime.bigint();
  for (const q of ["relia", "hdfc bank", "infosis", "zzzz", "tata"]) S.rank(big, q);
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 / 5 < 15);
});
