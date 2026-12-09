# EcoTracker

**Open Food Facts meets GitHub — for consumer goods.** EcoTracker is a crowdsourced,
evidence-backed ledger that cross-references corporate sustainability claims against
lifecycle data, supply-chain records and regulatory filings.

**Live:** <https://etienne0101-lab.github.io/EcoTracker/>

Scan a barcode (or paste a GTIN) and get an **Accountability Audit**: what the brand
claims, side-by-side with verified lifecycle data, and the greenwashing flags when the
two don’t match. Every score is auditable down to the raw source document, and every
edit to the dataset is a version-controlled pull request.

Designed and built by Stephen Craun in Brooklyn, New York.

## What v1 is

- **Mobile-first PWA**, plain HTML/CSS/JS, no build step — GitHub Pages serves `main` / root.
- **Wedge vertical: plastics & bioplastics packaging**, where resin codes and
  “biodegradable / compostable / recyclable” claims are easiest to audit from labels.
- **Scanner:** camera barcode scanning via html5-qrcode (progressive enhancement —
  manual GTIN entry and demo barcodes always work), plus live lookup on
  **Open Food Facts** for products outside the seed catalogue.
- **Deterministic rules engine R1–R8** (`rules-engine.js`, shared with the Node
  tests): Bioplastic ≠ Biodegradable, industrial-vs-home composting, PVC sleeves,
  carbon-black pigment, multi-layer film, oxo-degradable claims, resin #6/#7 MRF
  access, and compostable claims with no registry listing.
- **Weighted score 0–100:** Material & Chemical Truth 30, Embodied Carbon &
  Energy 25, End-of-Life Reality 25, Claim Integrity 20 — with a **Missing Evidence
  penalty (−10)** for any claim with no evidence URL. Full rubric:
  `docs/scoring-rubric.md`.
- **Submit Evidence:** a form that generates a draft pull-request JSON (Download +
  Copy, stored in localStorage only). No uploads in v1; OCR is planned, not wired.
- **Browser-extension prototype** (`extension/`, Manifest V3) that injects a small
  EcoTracker badge onto Amazon, Target and Walmart product pages.
- **ETL** (`etl/off_to_polymer.py`) that filters an Open Food Facts Parquet dump to
  plastics/bioplastics SKUs and maps them to the polymer schema.
- **Local-first:** no account, no tracking, no uploads in v1.

## Quick start

```bash
# Serve locally (any static server works)
python3 -m http.server 8000
# open http://localhost:8000

# Run the tests (Node, no dependencies)
node tests/test-rules.mjs
node --check app.js rules-engine.js

# ETL dry run (no dependencies)
python3 etl/off_to_polymer.py --dry-run
```

## Data schema

One product per `data/seed-products.json` entry, validated against
`data/product.schema.json` (JSON Schema draft 2020-12): `gtin`, `product_name`,
`brand`, `packaging_components[]` (component, resin_code, polymer,
recycled_content_pct, biobased_content_pct, weight_grams, embodied_co2e_kg,
mrf_recyclable, contamination_flag), `claims_audit[]` (claim_text, status
VERIFIED / MISLEADING / UNVERIFIED, evidence_urls[], audit_note), `confidence`,
`sources[]`.

**Seed audits are illustrative worked examples** — all 12 use fictional brands.
They demonstrate the audit; they are not legal findings about real brands.

## Scoring summary

| Band | Score | Meaning |
|---|---|---|
| Verified Leader | 80+ | Claims match the evidence across the board. |
| Mixed Evidence | 60–79 | Some claims hold; some need work or better evidence. |
| Weak Substantiation | 40–59 | Claims outrun the evidence. |
| Greenwash Risk | <40 | Marketing and reality are in different places. |

Confidence tiers: Verified EPD · Regulatory Filing · Crowdsourced Label ·
Unverified Brand Claim. All v1 seed audits are Crowdsourced Label. LCA numbers
are indicative factors (weight × published-range factor), not product EPDs.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The short version: add or correct products
by pull request against `data/` — one product per entry, evidence URLs required,
and run `node tests/test-rules.mjs` before you push.

## Roadmap

- Tesseract.js client-side OCR for label extraction in the Submit Evidence flow.
- Live BPI / USDA BioPreferred registry cross-checks (no public API found yet).
- Supabase / Postgres backend with a daily Git snapshot of the dataset.
- EPD ingestion for the Verified EPD confidence tier.
- Extension live lookup beyond the bundled seed table.

## Honest limits

No Supabase, no live BPI/USDA lookups, no OCR, and no backend exist in v1 —
each is labelled Planned in `docs/data-sources.md`. Open Food Facts lookups are
crowdsourced and labelled as such. MRF access figures are US indicative averages.

## Licences

- Platform code: **AGPL-3.0** — see [LICENSE](LICENSE).
- Sustainability dataset (`data/`): **ODbL** — see [DATA-LICENSE.md](DATA-LICENSE.md).
