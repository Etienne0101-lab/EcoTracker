# EcoTracker browser extension — prototype (v1)

A Manifest V3 prototype that injects a small EcoTracker badge onto Amazon,
Target and Walmart product pages. **Prototype means prototype:** the lookup is
against a bundled mini table of the 12 seed audits only, and no data is sent
anywhere.

## What it does

- `content.js` scans the page text for a UPC/EAN, looks it up in the bundled
  `MINI_TABLE` (the 12 seed GTINs and their v1 scores), and injects a badge
  under the product title: the score and band if audited, “not in the seed
  catalogue yet” if a GTIN was found but is unknown, or “no GTIN found” if the
  page exposes none.
- `popup.html` / `popup.js` let you paste a URL or GTIN and open the live site.
- **No data exfiltration:** the extension makes no network requests of its own
  and collects no page content. The lookup is local.

## Honest limits

- Seed GTINs are fictional, so a real retailer page will almost never match
  the mini table. The badge is a placement demo, not a working overlay.
- ASINs are not GTINs. Most retailer pages do not expose a UPC in the DOM,
  so the badge often reports “no GTIN found”.
- The popup’s `#gtin=` fragment is not read by the site in v1 — paste the
  GTIN into the site’s lookup box.
- The badge is injected under the first `h1` / `#productTitle`; retailer
  layouts change, so placement may vary.

## Load unpacked (Chrome / Edge / Firefox)

1. Open `chrome://extensions` (or `edge://extensions`), enable Developer mode.
2. “Load unpacked” → select the `extension/` folder.
3. Visit an Amazon, Target or Walmart product page and look for the badge.
4. Firefox: `about:debugging` → “This Firefox” → “Load Temporary Add-on” →
   select `extension/manifest.json`.

## Roadmap

Live lookup via the site’s Open Food Facts path, a real GTIN resolver for
retailer pages, and a settings toggle for which retailers show the badge.
