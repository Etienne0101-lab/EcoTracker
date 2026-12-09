# EcoTracker Scoring Rubric — v1

EcoTracker scores a product 0–100 from four weighted pillars. There is no opaque
algorithm: every point is traceable to a packaging component, a claim, or a
deterministic rule (R1–R8 in `data/rules.json`, implemented in `rules-engine.js`).

## Pillars and weights

| Pillar | Weight | What it measures |
|---|---|---|
| Material & Chemical Truth | 30% | Virgin vs. post-consumer recycled (PCR) content, verified biobased content, resin type, contaminants (PVC, carbon black, multi-layer film, oxo additives, PS). |
| Embodied Carbon & Energy | 25% | Cradle-to-gate CO₂e of the pack: component weight × indicative LCA factor from `data/lca-factors.json`. |
| End-of-Life Reality | 25% | Actual municipal recycling and composting reality — MRF access and composting route, not the resin code on the label. |
| Claim Integrity | 20% | Each marketing claim vs. its substantiation, with the Missing Evidence penalty. |

## How each pillar is computed (v1)

**Material & Chemical Truth — starts at 65.**

- +10 if the weight-averaged PCR content is ≥ 25%.
- +5 if any component has verified biobased content ≥ 20%.
- +15 if every component is MRF-recyclable (mono-material recyclable pack).
- −25 if any component is PVC.
- −10 for carbon-black pigment; −15 for metallized / multi-layer film; −10 for PS; −15 for oxo-degradable additives.
- Clamped to 0–100.

**Embodied Carbon & Energy — absolute pack footprint.**

- Total CO₂e = Σ (component weight in kg × factor for its polymer).
- Score = 100 − (total CO₂e in kg × 1200), clamped to 0–100.
- The factor 1200 means a 30 g pack at typical polymer intensity scores in the
  middle of the range; a 3 g PHA straw scores near the top and a heavy jug near
  the bottom. Absolute weight matters on purpose: a light unrecyclable pouch can
  outscore a heavy recyclable jug on carbon while losing on end-of-life.
- **No weight data at all** (e.g. an Open Food Facts lookup with tags but no
  weights) means the pillar cannot be assessed: it scores **0**, never a
  default perfect 100.

**End-of-Life Reality — starts at 100.**

- −25 per component that is not MRF-recyclable.
- −15 for a recyclable component whose indicative MRF access is under 50%
  (e.g. PP tubs at ~30%).
- −10 for each of rules R2, R3, R4, R5, R6, R7 that fires.
- Clamped to 0–100.

**Claim Integrity — starts at 100.**

- −35 per claim with status MISLEADING; −20 per claim with status UNVERIFIED.
- **Missing Evidence penalty: −10 per claim with no evidence URL**, whatever
  its status. Unsubstantiated claims automatically cost points, which
  incentivises brands to submit verified documentation.
- Clamped to 0–100.

**Total score** = round(0.30 × Material + 0.25 × Carbon + 0.25 × End-of-Life + 0.20 × Claims).

## Score bands (EcoTracker v1 labels)

| Score | Band | Meaning |
|---|---|---|
| 80+ | Verified Leader | Claims match the evidence across the board. |
| 60–79 | Mixed Evidence | Some claims hold; some need work or better evidence. |
| 40–59 | Weak Substantiation | Claims outrun the evidence. |
| Under 40 | Greenwash Risk | Marketing and reality are in different places. |

These bands are EcoTracker v1 labels, not regulatory grades.

## Confidence tiers

Every audit carries a confidence badge:

- **Verified EPD** — backed by a published Environmental Product Declaration.
- **Regulatory Filing** — backed by a regulatory filing or official registry.
- **Crowdsourced Label** — from a label photo or a crowdsourced database entry. All v1 seed audits sit here.
- **Unverified Brand Claim** — the brand says so; nobody has checked.

## The rules engine (R1–R8)

| Rule | Trigger | Outcome |
|---|---|---|
| R1 Bioplastic ≠ Biodegradable | Bio-PE / Bio-PET + eco end-of-life claim | MISLEADING — drop-in bio-polymers do not biodegrade. |
| R2 Industrial vs. home composting | PLA / PBAT + compost claim, industrial route | Landfill-bound in practice (ASTM D6400). |
| R3 PVC sleeve on PET/HDPE | PVC sleeve/label on a PET or HDPE base | Recyclable claim downgraded. |
| R4 Carbon-black pigment | Any carbon-black component | Not sortable — invisible to NIR sorters. |
| R5 Metallized / multi-layer film | Any metallized or multi-layer component | Not MRF-recyclable. |
| R6 Oxo-degradable claim | Any claim mentioning oxo-degradable | Flagged — FTC Green Guides. |
| R7 Resin #6 PS / #7 PLA | Resin 6 PS or resin 7 PLA | MRF access under 5%. |
| R8 Compostable claim, no registry listing | Compost claim, not in BPI or TÜV AUSTRIA registries | UNVERIFIED red flag. |

## Worked example — Sunvale Cold-Pressed Juice 16oz (illustrative)

GTIN 8500012345608. PET bottle, 24.5 g, 30% bio-PET; full-wrap PVC sleeve, 2.1 g.
Claim: “PlantBottle — 100% Recyclable” (MISLEADING, with evidence URLs).

- **Embodied CO₂e:** bottle 24.5 g × 2.73 = 0.067 kg; sleeve 2.1 g × 2.20 = 0.005 kg; total 0.072 kg.
- **Material (45):** base 65 + 5 (biobased ≥ 20%) − 25 (PVC) = 45.
- **Carbon (14):** 100 − (0.072 × 1200) = 100 − 86.4 ≈ 14.
- **End-of-Life (65):** 100 − 25 (sleeve not MRF-recyclable) − 10 (R3) = 65.
- **Claim Integrity (65):** 100 − 35 (MISLEADING) = 65. Evidence URLs are present, so no Missing Evidence penalty.
- **Total:** 0.30 × 45 + 0.25 × 14 + 0.25 × 65 + 0.20 × 65 = 13.5 + 3.5 + 16.25 + 13 = **46.25 → 46, Weak Substantiation.**

The flag that matters most is R3: the PVC sleeve contaminates the PET stream, so
the “100% Recyclable” claim fails even though the bottle resin itself is recyclable.
