# EcoTracker Data Sources — v1

What v1 actually does vs. what is planned. Nothing here is claimed as live
unless it is.

## Live in v1

### Open Food Facts / Open Products Facts (ODbL)

- **What:** 3M+ UPC/EAN barcodes with structured packaging tags and photos.
- **What v1 does:** live lookup at `https://world.openfoodfacts.org/api/v2/product/<gtin>.json`
  (CORS, no key) for any GTIN not in the seed catalogue. Packaging tags are mapped
  to polymers where possible (`rules-engine.js`, `mapOffPackagingTags`); weights are
  usually unknown, so the carbon pillar scores 0 (not assessed) and the audit is
  labelled **Crowdsourced Label**.
- **Limits:** crowdsourced data — coverage gaps and occasional errors are inherited.

## Seed cross-check fields in v1 (manual, NOT live APIs)

### BPI (Biodegradable Products Institute) certified-products registry

- **What:** public registry of certified compostable products, resins and packaging SKUs.
- **What v1 does:** the seed schema has a `bpi_listed` boolean per product, checked by
  hand when the seed was written. Rule R8 fires when a compost claim has neither a BPI
  nor a TÜV AUSTRIA listing.
- **Why not live:** no public API for the registry was found. Live lookup is planned
  if BPI publishes one, or via a periodic scraped snapshot with a clear date stamp.

### USDA BioPreferred Program catalog

- **What:** federal database of certified biobased products with verified biobased
  carbon percentages (ASTM D6866 testing).
- **What v1 does:** seed `biobased_content_pct` values are written as the verified
  figure would be; the rubric credits biobased content ≥ 20%. No live lookup in v1 —
  no public API was found.

### TÜV AUSTRIA OK compost registry

- **What:** certification registry for compostable products (OK compost HOME / INDUSTRIAL).
- **What v1 does:** the seed schema has a `tuv_listed` boolean, used by rule R8 alongside BPI.
  No live lookup in v1.

## Reference data baked into v1

### EPA SMM (Sustainable Materials Management) & APR Design® Guide

- **What:** municipal MRF acceptance rates by resin code (#1–#7), colourant penalties
  (e.g. carbon black), sleeve/adhesive contaminants.
- **What v1 does:** the indicative MRF access percentages in `data/lca-factors.json`
  and the rules R3, R4, R5, R7. Registry homepages are linked as evidence; no deep
  URLs are invented.

### NREL USLCI & Idemat / OpenLCA datasets

- **What:** cradle-to-gate embodied carbon (kg CO₂e/kg) per polymer type.
- **What v1 does:** indicative factors in `data/lca-factors.json` (PET 2.73, HDPE 1.92,
  LDPE 2.02, PP 1.95, PS 3.05, PVC 2.20, PLA 2.10, PBAT 3.40, PHA 2.00, Bio-PE 1.92,
  Bio-PET 2.73). These are published-range values for estimating a pack's footprint
  from weight and polymer type — **not product EPDs**. Water use and fossil-energy
  demand are not in v1; no numbers are invented for them.

### FTC Green Guides

- **What:** US guidance on environmental marketing claims.
- **What v1 does:** the basis for rules R1 (bioplastic ≠ biodegradable) and R6
  (oxo-degradable claims).

## Planned, not in v1

| Source | Planned use | Status in v1 |
|---|---|---|
| EPA ChemView / ECHA (REACH) | PFAS / VOC presence, material safety data | Not ingested. |
| Environmental Product Declarations (EPDs) | Verified EPD confidence tier | No EPD ingestion yet; the tier exists in the schema. |
| CDP disclosures, customs / bill-of-lading data | Manufacturing grid intensity, shipping distance | Not ingested. |
| iFixit repairability scores | Electronics end-of-life | Out of the v1 plastics wedge. |
| ASA / NAD ad rulings, class-action dockets | Claim-integrity evidence | Not ingested. |
| Supabase / Postgres + daily Git snapshot | Backend for fast product queries | Planned. **v1 is a static Git-backed JSON dataset** — the repository itself is the version-controlled database. |
| Tesseract.js OCR | Client-side label extraction for evidence submission | Planned, not wired. The submit form says so. |
