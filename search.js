/*! india-stock-search v0.1.0 | MIT | https://github.com/tietiy/india-stock-search
 * <tietiy-search> — an embeddable Indian (NSE) stock search box.
 * No cookies or trackers. Links carry ?ref=widget so we can count visits from the widget.
 * The only network call is the stock
 * list (search.json from tietiy.in, plus fallback.json if that fails).
 */
(function () {
  "use strict";

  var DATA_URL = "https://tietiy.in/data/nse/search.json";
  var SITE = "https://tietiy.in";
  var CACHE_KEY = "tietiy-search:v1";
  var TTL = 864e5; // 24 hours
  var MAX = 8;

  // Well-known nicknames that are not in the list's own aliases.
  var NICK = { ril: "RELIANCE", sbi: "SBIN", hul: "HINDUNILVR", lnt: "LT", "l&t": "LT",
    airtel: "BHARTIARTL", ongc: "ONGC", "bajaj auto": "BAJAJ-AUTO" };

  // ---------- ranking (pure, also used by the Node tests) ----------

  function norm(s) {
    return String(s).toLowerCase()
      .replace(/[^a-z0-9&]+/g, " ")
      .replace(/\b(ltd|limited)\b/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function compact(s) { return s.replace(/[^a-z0-9]/g, ""); }

  // Build a search index from rows: [[SYMBOL, "Name", ["alias", ...]], ...]
  function buildIndex(rows) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || !r[0]) continue;
      var sym = String(r[0]), name = String(r[1] || sym);
      var texts = [norm(name)];
      var al = r[2] || [];
      for (var j = 0; j < al.length; j++) { var a = norm(al[j]); if (a && texts.indexOf(a) < 0) texts.push(a); }
      var words = [];
      texts.forEach(function (t) { t.split(" ").forEach(function (w) { if (w && words.indexOf(w) < 0) words.push(w); }); });
      out.push({ s: sym, n: name, i: i, sl: sym.toLowerCase(), sc: compact(sym.toLowerCase()),
        t: texts, w: words, nc: compact(texts[0]) });
    }
    return out;
  }

  // Bounded Damerau-Levenshtein (optimal string alignment); returns max+1 if over.
  function dist(a, b, max) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var p2 = [], p = [], c, i, j;
    for (j = 0; j <= lb; j++) p[j] = j;
    for (i = 1; i <= la; i++) {
      c = [i]; var lo = i;
      for (j = 1; j <= lb; j++) {
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c[j] = v; if (v < lo) lo = v;
      }
      if (lo > max) return max + 1;
      p2 = p; p = c;
    }
    return p[lb];
  }

  function scoreOne(e, q, qc, qw, nick) {
    if (nick === e.s) return 1000;
    if (e.sl === q || e.sc === qc) return 950;
    if (e.t.indexOf(q) >= 0) return 900;
    if (qc && e.sc.indexOf(qc) === 0) return 800;
    var k;
    for (k = 0; k < e.t.length; k++) if (e.t[k].indexOf(q) === 0) return 700;
    // every query word is the prefix of some word in name/aliases
    var all = true;
    for (k = 0; k < qw.length && all; k++) {
      var hit = false;
      for (var m = 0; m < e.w.length; m++) if (e.w[m].indexOf(qw[k]) === 0) { hit = true; break; }
      all = hit;
    }
    if (all) return 600;
    if (qc.length > 2 && e.nc.indexOf(qc) === 0) return 550;
    if (qc.length > 2 && e.sc.indexOf(qc) >= 0) return 400;
    if (q.length > 2) for (k = 0; k < e.t.length; k++) if (e.t[k].indexOf(q) >= 0) return 350;
    // typo tolerance
    if (qc.length >= 3) {
      var max = qc.length >= 6 ? 2 : 1, best = max + 1;
      best = Math.min(best, dist(qc, e.sc, max));
      if (qw.length === 1) for (k = 0; k < e.w.length && best; k++) best = Math.min(best, dist(qc, e.w[k], max));
      else best = Math.min(best, dist(q, e.t[0].slice(0, q.length), max));
      if (best <= max) return 200 - 50 * best;
    }
    return 0;
  }

  // Returns up to `limit` index entries, best first (ties: list order = popularity).
  function rank(index, query, limit) {
    var q = norm(query || "");
    if (!q) return [];
    var qc = compact(q), qw = q.split(" "), nick = NICK[q] || NICK[qc] || null, hits = [];
    for (var i = 0; i < index.length; i++) {
      var sc = scoreOne(index[i], q, qc, qw, nick);
      if (sc) hits.push([sc, index[i]]);
    }
    hits.sort(function (a, b) { return b[0] - a[0] || a[1].i - b[1].i; });
    return hits.slice(0, limit || MAX).map(function (h) { return h[1]; });
  }

  function stockUrl(sym, host) {
    return SITE + "/s/" + encodeURIComponent(sym) + "/?ref=widget" + (host ? "&site=" + encodeURIComponent(host) : "");
  }
  function searchUrl(q) { return SITE + "/search/?q=" + encodeURIComponent(q) + "&ref=widget"; }

  var api = { norm: norm, buildIndex: buildIndex, rank: rank, dist: dist, stockUrl: stockUrl, searchUrl: searchUrl };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof window === "undefined" || typeof customElements === "undefined") return;
  window.TietiySearch = api;

  // ---------- data loading (shared by all boxes on a page) ----------

  var cur = document.currentScript;
  var BASE = cur && cur.src ? cur.src.replace(/[^\/]*([?#].*)?$/, "") : "";
  var loads = {};

  function getJSON(url) {
    return fetch(url, { credentials: "omit" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function load(url) {
    if (loads[url]) return loads[url];
    var key = CACHE_KEY + ":" + url;
    try {
      var c = JSON.parse(localStorage.getItem(key) || "null");
      if (c && Date.now() - c.t < TTL && c.d && c.d.length) return (loads[url] = Promise.resolve(buildIndex(c.d)));
    } catch (e) { /* storage blocked: fine */ }
    return (loads[url] = getJSON(url).then(function (d) {
      if (!Array.isArray(d) || !d.length) throw new Error("bad data");
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { /* full/blocked */ }
      return buildIndex(d);
    }).catch(function () {
      return getJSON(BASE + "fallback.json").then(buildIndex).catch(function () { return []; });
    }));
  }

  // ---------- the element ----------

  var CSS =
    ":host{all:initial;display:block;max-width:100%;--acc:#1d4ed8;--bg:#fff;--fg:#111827;--mut:#4b5563;--bd:#9ca3af;--hi:#eef2ff}" +
    // reset everything a host page could make us inherit (font, spacing, case...)
    ".r{font:16px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;letter-spacing:normal;word-spacing:normal;" +
    "text-transform:none;text-align:left;text-indent:0;text-shadow:none;font-style:normal;color:var(--fg)}" +
    ":host([theme=dark]){--acc:#93c5fd;--bg:#111827;--fg:#f9fafb;--mut:#d1d5db;--bd:#6b7280;--hi:#1f2a44}" +
    "@media (prefers-color-scheme:dark){:host([theme=auto]){--acc:#93c5fd;--bg:#111827;--fg:#f9fafb;--mut:#d1d5db;--bd:#6b7280;--hi:#1f2a44}}" +
    "*{box-sizing:border-box}.w{position:relative}" +
    ".sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
    "input{width:100%;font:inherit;font-size:16px;color:var(--fg);background:var(--bg);border:2px solid var(--bd);" +
    "border-radius:24px;padding:10px 16px 10px 40px;outline:none;-webkit-appearance:none;appearance:none}" +
    "input:focus-visible,input:focus{border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 35%,transparent)}" +
    "input::placeholder{color:var(--mut);opacity:1}" +
    "svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:18px;height:18px;fill:none;stroke:var(--mut);stroke-width:2.2;pointer-events:none}" +
    "ul{position:absolute;z-index:2147483000;left:0;right:0;top:calc(100% + 4px);margin:0;padding:4px 0;list-style:none;" +
    "background:var(--bg);border:1px solid var(--bd);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);max-height:70vh;overflow:auto}" +
    "ul[hidden]{display:none}" +
    "li{display:flex;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;border-left:4px solid transparent}" +
    "li[aria-selected=true]{background:var(--hi);border-left-color:var(--acc)}" +
    "li[aria-selected=true] .n{text-decoration:underline}" +
    ".n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".s{font:600 13px/1.2 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--mut);border:1px solid var(--bd);border-radius:6px;padding:2px 6px}" +
    "li.m{cursor:default;color:var(--mut);font-size:14px}" +
    ".c{display:block;margin:6px 4px 0;font-size:12px;color:var(--mut)}.c a{color:inherit;text-decoration:underline}";

  var uid = 0;

  class El extends HTMLElement {
    static get observedAttributes() { return ["placeholder", "accent", "width", "credit"]; }
  }

  El.prototype.connectedCallback = function () {
    if (this._r) return this._sync();
    var self = this, id = "tsw" + ++uid;
    var root = this._r = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>" + CSS + "</style><div class=\"r\">" +
      '<form class="w" role="search" action="javascript:void 0">' +
      '<label class="sr" for="' + id + 'i">Search Indian stocks by name or NSE symbol</label>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input id="' + id + 'i" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + 'l"' +
      ' autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="search" enterkeyhint="search">' +
      '<ul id="' + id + 'l" role="listbox" aria-label="Stock suggestions" hidden></ul>' +
      '<span class="sr" aria-live="polite"></span></form>' +
      '<span class="c">Search by <a href="https://tietiy.in/?ref=widget" target="_blank" rel="nofollow noopener">tietiy.in</a></span></div>';
    this._in = root.querySelector("input");
    this._ul = root.querySelector("ul");
    this._live = root.querySelector("[aria-live]");
    this._credit = root.querySelector(".c");
    this._id = id; this._items = []; this._act = -1; this._idx = null;

    var inp = this._in;
    inp.addEventListener("focus", function () { self._load(); });
    inp.addEventListener("input", function () { self._load(); self._update(); });
    inp.addEventListener("keydown", function (e) { self._key(e); });
    inp.addEventListener("blur", function () { setTimeout(function () { self._close(); }, 150); });
    this._ul.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep focus
    this._ul.addEventListener("click", function (e) {
      var li = e.target.closest && e.target.closest("li[data-i]");
      if (li) self._go(+li.getAttribute("data-i"));
    });
    root.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); });
    this._sync();
  };

  El.prototype.attributeChangedCallback = function () { if (this._r) this._sync(); };

  El.prototype._sync = function () {
    this._in.placeholder = this.getAttribute("placeholder") || "Stock name or NSE symbol";
    var a = this.getAttribute("accent");
    if (a && /^[#\w(),.%\s-]+$/.test(a)) this.style.setProperty("--acc", a); else this.style.removeProperty("--acc");
    var w = this.getAttribute("width");
    this.style.width = w ? (/^\d+$/.test(w) ? w + "px" : w) : "";
    this._credit.style.display = (this.getAttribute("credit") || "").toLowerCase() === "off" ? "none" : "";
  };

  El.prototype._load = function () {
    var self = this;
    if (this._p) return;
    this._p = load(this.getAttribute("src") || DATA_URL).then(function (ix) { self._idx = ix; self._update(); });
  };

  El.prototype._update = function () {
    var q = this._in.value.trim();
    this._act = -1;
    this._in.removeAttribute("aria-activedescendant");
    if (!q) return this._close();
    if (!this._idx) { this._show('<li class="m" role="option" aria-disabled="true">Loading stock list…</li>'); return; }
    var items = this._items = rank(this._idx, q, MAX), html = "", id = this._id;
    for (var i = 0; i < items.length; i++) {
      html += '<li role="option" id="' + id + "o" + i + '" data-i="' + i + '" aria-selected="false"><span class="n">' +
        esc(items[i].n) + '</span><span class="s" aria-label="NSE symbol ' + esc(items[i].s) + '">' + esc(items[i].s) + "</span></li>";
    }
    if (!items.length) html = '<li class="m" role="option" aria-disabled="true">No matching stock. Press Enter to search tietiy.in</li>';
    this._show(html);
    this._live.textContent = items.length ? items.length + " suggestions. Use up and down arrows to choose." : "No matching stock.";
  };

  El.prototype._show = function (html) {
    this._ul.innerHTML = html; this._ul.hidden = false;
    this._in.setAttribute("aria-expanded", "true");
  };
  El.prototype._close = function () {
    this._ul.hidden = true; this._act = -1;
    this._in.setAttribute("aria-expanded", "false");
    this._in.removeAttribute("aria-activedescendant");
  };
  El.prototype._move = function (d) {
    var n = this._items.length;
    if (this._ul.hidden) { this._update(); }
    if (!n) return;
    this._act = this._act < 0 ? (d > 0 ? 0 : n - 1) : (this._act + d + n) % n;
    var lis = this._ul.querySelectorAll("li[data-i]");
    for (var i = 0; i < lis.length; i++) lis[i].setAttribute("aria-selected", i === this._act ? "true" : "false");
    var li = lis[this._act];
    this._in.setAttribute("aria-activedescendant", li.id);
    if (li.scrollIntoView) li.scrollIntoView({ block: "nearest" });
  };
  El.prototype._key = function (e) {
    if (e.isComposing) return;
    var k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); this._move(k === "ArrowDown" ? 1 : -1); }
    else if (k === "Enter") {
      e.preventDefault();
      var q = this._in.value.trim();
      if (!q) return;
      if (this._idx && !this._items.length) this._items = rank(this._idx, q, MAX);
      if (this._act >= 0) this._go(this._act);
      else if (this._items.length && !this._ul.hidden) this._go(0);
      else this._open(searchUrl(q));
    } else if (k === "Escape") {
      if (!this._ul.hidden) this._close(); else this._in.value = "";
    }
  };
  El.prototype._go = function (i) {
    var it = this._items[i];
    if (it) { this._open(stockUrl(it.s, location.hostname)); this._close(); }
  };
  El.prototype._open = function (url) {
    var ev = new CustomEvent("tietiy-navigate", { detail: { url: url }, cancelable: true, bubbles: true, composed: true });
    if (this.dispatchEvent(ev)) window.open(url, "_blank", "noopener");
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }

  if (!customElements.get("tietiy-search")) customElements.define("tietiy-search", El);
})();
