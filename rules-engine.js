// EcoTracker v1 — rules-engine.js
// Pure functions shared by app.js (browser) and tests/test-rules.mjs (Node).
// No DOM, no fetch, no side effects. All scoring is deterministic and
// documented in docs/scoring-rubric.md.

// ---------------------------------------------------------------------------
// GTIN / EAN-13 check-digit validation
// ---------------------------------------------------------------------------
export function gtinCheckDigit(d12) {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(d12[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidGtin(gtin) {
  if (typeof gtin !== "string" || !/^\d{13}$/.test(gtin)) return false;
  return gtinCheckDigit(gtin.slice(0, 12)) === Number(gtin[12]);
}

// ---------------------------------------------------------------------------
// Embodied carbon
// ---------------------------------------------------------------------------
// factors: the object from data/lca-factors.json (keyed by polymer name).
export function componentCo2eKg(component, factors) {
  const f = factors && factors.factors ? factors.factors[component.polymer] : null;
  if (!f || typeof f.kg_co2e_per_kg !== "number") return null;
  return (component.weight_grams / 1000) * f.kg_co2e_per_kg;
}

export function totalCo2eKg(product, factors) {
  let total = 0;
  for (const c of product.packaging_components || []) {
    const v = componentCo2eKg(c, factors);
    if (v !== null) total += v;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Greenwash rules R1–R8 (see data/rules.json for the human-readable versions)
// ---------------------------------------------------------------------------
export function evaluateRules(product) {
  const flags = [];
  const components = product.packaging_components || [];
  const claims = product.claims_audit || [];
  const claimText = claims.map((c) => c.claim_text || "").join(" ");
  const polymers = components.map((c) => c.polymer);

  const has = (re) => re.test(claimText);

  // R1 — Bioplastic ≠ Biodegradable
  if (
    polymers.some((p) => p === "Bio-PE" || p === "Bio-PET") &&
    has(/biodegrad|compost|breaks?\s+down|eco[-\s]?friendly/i)
  ) {
    flags.push({
      id: "R1",
      severity: "red",
      message:
        "Bio-PE / Bio-PET are drop-in bio-polymers, chemically identical to fossil PE/PET. They do not biodegrade, so an eco end-of-life claim is misleading.",
    });
  }

  // R2 — Industrial vs. home composting mismatch
  if (
    polymers.some((p) => p === "PLA" || p === "PBAT") &&
    has(/compost/i) &&
    product.composting === "industrial"
  ) {
    flags.push({
      id: "R2",
      severity: "amber",
      message:
        "Requires industrial high-heat composting (ASTM D6400). Without clear labelling and local facility access, this is landfill-bound in practice.",
    });
  }

  // R3 — PVC sleeve on a PET/HDPE base
  const hasPvcSleeve = components.some(
    (c) => c.polymer === "PVC" && /sleeve|label|wrap/i.test(c.component || "")
  );
  const hasPetHdpeBase = polymers.some((p) => p === "PET" || p === "HDPE");
  if (hasPvcSleeve && hasPetHdpeBase) {
    flags.push({
      id: "R3",
      severity: "red",
      message:
        "A non-separable PVC sleeve contaminates the PET/HDPE recycling stream. A recyclable claim on the bottle is downgraded.",
    });
  }

  // R4 — Carbon-black pigment (invisible to NIR sorters)
  if (components.some((c) => c.carbon_black === true)) {
    flags.push({
      id: "R4",
      severity: "red",
      message:
        "Carbon-black pigment is invisible to the optical (NIR) sorters used by most MRFs, so this item is not sortable even though the resin is recyclable.",
    });
  }

  // R5 — Metallized / multi-layer film
  if (components.some((c) => c.metallized === true || c.multi_layer === true)) {
    flags.push({
      id: "R5",
      severity: "red",
      message:
        "Metallized or multi-layer film is not accepted by municipal MRFs. The item is not recyclable in practice.",
    });
  }

  // R6 — Oxo-degradable claim
  if (has(/oxo[-\s]?degradab/i)) {
    flags.push({
      id: "R6",
      severity: "red",
      message:
        "Oxo-degradable additives fragment plastic into microplastics without true mineralisation. The FTC Green Guides cite such claims as deceptive.",
    });
  }

  // R7 — Resin #6 PS / #7 PLA: MRF access <5%
  if (
    components.some(
      (c) => (c.resin_code === "6" && c.polymer === "PS") || (c.resin_code === "7" && c.polymer === "PLA")
    )
  ) {
    flags.push({
      id: "R7",
      severity: "amber",
      message:
        "Resin #6 polystyrene / #7 PLA has under 5% MRF access in the US. A recyclable claim does not reflect municipal reality.",
    });
  }

  // R8 — Compostable claim with no BPI / TÜV AUSTRIA listing
  if (has(/compost/i) && product.bpi_listed !== true && product.tuv_listed !== true) {
    flags.push({
      id: "R8",
      severity: "red",
      message:
        "Compostable claim with no listing in the BPI or TÜV AUSTRIA certified-product registries. Unverified — treat as a red flag, not a finding.",
    });
  }

  return flags;
}

// ---------------------------------------------------------------------------
// Weighted scoring — pillars: Material 30, Carbon 25, End-of-Life 25, Claims 20
// ---------------------------------------------------------------------------
export function scoreProduct(product, factors) {
  const components = product.packaging_components || [];
  const claims = product.claims_audit || [];
  const flags = evaluateRules(product);
  const flagIds = new Set(flags.map((f) => f.id));

  // Material & Chemical Truth (30)
  let material = 65;
  const totalWeight = components.reduce((s, c) => s + (c.weight_grams || 0), 0);
  const weightedPcr =
    totalWeight > 0
      ? components.reduce((s, c) => s + (c.weight_grams || 0) * (c.recycled_content_pct || 0), 0) / totalWeight
      : 0;
  if (weightedPcr >= 25) material += 10;
  if (components.some((c) => (c.biobased_content_pct || 0) >= 20)) material += 5;
  if (components.length > 0 && components.every((c) => c.mrf_recyclable === true)) material += 15;
  if (components.some((c) => c.polymer === "PVC")) material -= 25;
  if (components.some((c) => c.carbon_black === true)) material -= 10;
  if (components.some((c) => c.metallized === true || c.multi_layer === true)) material -= 15;
  if (components.some((c) => c.polymer === "PS")) material -= 10;
  if (components.some((c) => c.oxo_degradable === true)) material -= 15;
  material = clamp(material);

  // Embodied Carbon & Energy (25) — absolute cradle-to-gate CO2e of the pack.
  // No weight data at all (e.g. an Open Food Facts lookup) means the pillar
  // cannot be assessed: it scores 0 rather than defaulting to a perfect 100.
  const totalCo2 = totalCo2eKg(product, factors);
  const carbonAssessed = totalWeight > 0;
  const carbon = carbonAssessed ? clamp(Math.round(100 - totalCo2 * 1200)) : 0;

  // End-of-Life Reality (25)
  let eol = 100;
  for (const c of components) {
    if (c.mrf_recyclable === false) eol -= 25;
    else if (typeof c.mrf_access_pct === "number" && c.mrf_access_pct < 50) eol -= 15;
  }
  for (const id of ["R2", "R3", "R4", "R5", "R6", "R7"]) if (flagIds.has(id)) eol -= 10;
  eol = clamp(eol);

  // Claim Integrity (20)
  let claimScore = 100;
  for (const c of claims) {
    if (c.status === "MISLEADING") claimScore -= 35;
    else if (c.status === "UNVERIFIED") claimScore -= 20;
    // Missing Evidence penalty: a claim with no evidence URL costs 10.
    if (!c.evidence_urls || c.evidence_urls.length === 0) claimScore -= 10;
  }
  claimScore = clamp(claimScore);

  const pillars = { material, carbon, eol, claims: claimScore };
  const score = Math.round(
    pillars.material * 0.3 + pillars.carbon * 0.25 + pillars.eol * 0.25 + pillars.claims * 0.2
  );
  return { score, pillars, flags, totalCo2eKg: totalCo2, band: scoreBand(score), carbonAssessed };
}

export function scoreBand(score) {
  if (score >= 80) return "Verified Leader";
  if (score >= 60) return "Mixed Evidence";
  if (score >= 40) return "Weak Substantiation";
  return "Greenwash Risk";
}

function clamp(n) {
  return Math.max(0, Math.min(100, n));
}

// ---------------------------------------------------------------------------
// Open Food Facts packaging_tags -> polymer mapping (best effort, crowdsourced)
// ---------------------------------------------------------------------------
const OFF_TAG_MAP = [
  [/pet-?1|en:pet/i, "PET"],
  [/hdpe-?2|en:hdpe/i, "HDPE"],
  [/ldpe-?4|en:ldpe/i, "LDPE"],
  [/pp-?5|en:pp/i, "PP"],
  [/ps-?6|en:ps/i, "PS"],
  [/pla/i, "PLA"],
  [/pbat/i, "PBAT"],
  [/pha/i, "PHA"],
  [/pvc-?3|en:pvc/i, "PVC"],
  [/bioplastic/i, "Bioplastic (unspecified)"],
  [/compostable/i, "Compostable (unspecified)"],
];

export function mapOffPackagingTags(tags) {
  const found = [];
  for (const tag of tags || []) {
    for (const [re, polymer] of OFF_TAG_MAP) {
      if (re.test(tag) && !found.includes(polymer)) found.push(polymer);
    }
  }
  return found;
}
