# Contributing to EcoTracker

EcoTracker is a crowdsourced, evidence-backed ledger. Contributions arrive as
pull requests against the Git repository — the repo itself is the
version-controlled database.

## Adding or correcting a product

1. Add or edit one product in `data/seed-products.json`, following
   `data/product.schema.json`. One product per entry; keep the fields in the
   same order as the existing seeds.
2. **GTIN must be a valid 13-digit EAN** — the check digit is verified by
   `tests/test-rules.mjs`. Compute it; do not guess it.
3. **Evidence URLs are required for every claim.** Link to a registry homepage,
   an EPD, or a public filing. Never invent a deep URL for a registry — link to
   the registry homepage. A claim with no evidence URL takes the Missing
   Evidence penalty (−10), so an empty `evidence_urls` is a real signal, not a
   placeholder.
4. **Embodied CO₂e must equal weight × factor** from `data/lca-factors.json`,
   within rounding (0.001 kg). The test checks this.
5. **Seed audits are illustrative worked examples.** Do not present an audit of
   a real brand as a finding — write the audit note as an evidence-backed
   assessment, use the correct confidence tier, and remember that a seed audit
   is not a legal finding.
6. If you add a new polymer, add its factor to `data/lca-factors.json` first,
   with a source note. Factors are indicative published-range values, not EPDs.

## Rules and scoring

- Rules R1–R8 live in `data/rules.json` and are implemented in
  `rules-engine.js`. If a rule changes, change both, and update
  `docs/scoring-rubric.md`.
- Scoring is deterministic. If your product scores in a way that surprises you,
  that is usually the rubric working — check the pillar breakdown before
  proposing a scoring change.

## Before you push

```bash
node tests/test-rules.mjs
node --check app.js rules-engine.js
python3 etl/off_to_polymer.py --dry-run
```

All three must pass. The test suite asserts the seed catalogue shape, GTIN
check digits, CO₂e consistency, and the key scoring invariants (juice bottle
< 60 with R3; clear PET no-sleeve highest).

## Code style

- Plain HTML/CSS/JS, no build step, no framework. The site must work from
  GitHub Pages on `main` / root.
- Keep user-facing copy free of placeholder TODOs. If something is not built
  yet, say “Planned” or “Not in v1” honestly — never imply it exists.
- Internal links are relative; asset references carry `?v=1` (bump per release,
  along with the service-worker cache name in `sw.js`).

## Reporting a greenwash flag

If a product in the catalogue is wrongly flagged (or wrongly not flagged),
open an issue with the GTIN, the rule id, and a link to the evidence. The
rules engine is deterministic, so a wrong flag is a fixable bug.
