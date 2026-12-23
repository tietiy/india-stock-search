# India Stock Search

**A free, embeddable search box for Indian (NSE) stocks — one script tag, zero dependencies, no tracking.**

![India Stock Search: typing “relia” shows Reliance Industries and other matches](screenshots/desktop-light.png)

Type a company name, NSE symbol or short name (`relia`, `RIL`, `hdfc bank`, `infy`). Up to 8 suggestions appear; pick one with the mouse, or with ↑ ↓ and Enter, and that stock's page on [tietiy.in](https://tietiy.in/?ref=widget-readme) opens in a new tab.

[Live demo](https://tietiy.github.io/india-stock-search/demo/)

## 30-second setup

Paste this where you want the box:

```html
<script src="https://cdn.jsdelivr.net/gh/tietiy/india-stock-search@0.1/search.js" defer></script>
<tietiy-search theme="auto"></tietiy-search>
```

- **WordPress:** add a *Custom HTML* block and paste the two lines.
- **Blogger:** Layout → Add a Gadget → *HTML/JavaScript* → paste.
- **Anything else:** it is a standard web component; it works in plain HTML, React, Vue, Svelte, etc.

## Attributes

| Attribute | Values | Default |
|---|---|---|
| `placeholder` | Any text | `Stock name or NSE symbol` |
| `theme` | `light`, `dark`, `auto` (follows the visitor's system setting) | `light` |
| `accent` | Any CSS colour, e.g. `#0f766e` | blue |
| `width` | A number (px) such as `420`, or any CSS width such as `100%` | fills its container |
| `credit` | `off` hides the small “Search by tietiy.in” line | shown |

Example: `<tietiy-search theme="dark" accent="#0f766e" width="420" credit="off"></tietiy-search>`

The box lives in a Shadow DOM, so your site's CSS cannot break it and its CSS cannot leak into your site.

## How it behaves

- **Search:** exact symbol first, then symbol prefix, then name / alias word prefix, then substring, then small typos (`relaince` → Reliance). Case and “Ltd / Limited” are ignored. Ties keep the list's own order (most searched first).
- **Enter with no match** opens `https://tietiy.in/search/?q=<your text>`.
- **Accessible:** ARIA combobox pattern, full keyboard use (↑ ↓ Enter Esc), visible focus ring, screen-reader label and result count. The highlighted row is marked by a side bar, underline and background — not by colour alone.
- **Mobile:** works down to 320 px wide; the input uses a 16 px font so iOS does not zoom.
- **Size:** about 4.5 KB gzipped (`search.min.js`), 5.6 KB for the readable `search.js`.
- Want to handle navigation yourself? Listen for the cancelable `tietiy-navigate` event (`event.detail.url`) and call `preventDefault()`.

## Privacy

- **No cookies or trackers. Links carry `?ref=widget` so we can count visits from the widget.** No third-party scripts.
- The only network request the widget makes is the stock list, `https://tietiy.in/data/nse/search.json` — fetched once, the first time the box gets focus, then kept in memory and in the browser's `localStorage` for 24 hours. If it cannot be loaded, a small built-in list (`fallback.json`, top 200 stocks) is fetched from the same place as the script.
- The only other traffic is the visitor's own click: the opened link carries `?ref=widget&site=<your domain>` so tietiy.in can see which sites send visitors. Nothing else is sent.

## What it is not

A search tool only. It shows company names and NSE symbols — no prices, tips, targets, ratings or advice.

## Data source

NSE data via [tietiy.in](https://tietiy.in/?ref=widget-readme). The stock list (`search.json`, ~2,650 NSE stocks with aliases) belongs to tietiy.in and is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Development

```bash
npm ci
npm test                # ranking unit tests (node --test)
npm run build           # search.min.js (terser)
npm run size            # gzipped sizes
npm run test:browser    # headless Chrome tests + screenshots/ (CHROME_PATH to override)
npm run fallback        # rebuild fallback.json from the live list
node scripts/check-urls.mjs 10   # HEAD-check 10 random target pages
```

## Licence

Code: [MIT](LICENSE) © 2026 Abhishek Lalwani / tietiy.in. Stock list: CC BY 4.0, tietiy.in.
