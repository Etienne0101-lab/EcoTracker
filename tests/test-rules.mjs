// EcoTracker v1 — tests/test-rules.mjs
// Node test, no dependencies. Run: node tests/test-rules.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  isValidGtin,
  scoreProduct,
  evaluateRules,
  componentCo2eKg,
} from "../rules-engine.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

const factors = readJson("data/lca-factors.json");
const seedData = readJson("data/seed-products.json");
const seeds = Array.isArray(seedData) ? seedData : seedData.products;
const schema = readJson("data/product.schema.json");

let failures = 0;
function check(name, ok, detail = "") {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : ""));
  if (!ok) failures++;
}

// --- Seed catalogue shape -------------------------------------------------
check("seed catalogue has 12 products", seeds.length === 12, `got ${seeds.length}`);

const requiredTop = schema.required;
const requiredComponent = schema.properties.packaging_components.items.required;
const requiredClaim = schema.properties.claims_audit.items.required;

for (const p of seeds) {
  for (const key of requiredTop) {
    check(`seed ${p.gtin} has required field ${key}`, key in p && p[key] !== undefined && p[key] !== null);
  }
  for (const c of p.packaging_components) {
    for (const key of requiredComponent) {
      check(`seed ${p.gtin} component ${c.component} has ${key}`, key in c);
    }
  }
  for (const c of p.claims_audit) {
    for (const key of requiredClaim) {
      check(`seed ${p.gtin} claim has ${key}`, key in c);
    }
    check(
      `seed ${p.gtin} claim status is a schema enum value`,
      ["VERIFIED", "MISLEADING", "UNVERIFIED"].includes(c.status)
    );
  }
  check(
    `seed ${p.gtin} confidence is a schema enum value`,
    schema.properties.confidence.enum.includes(p.confidence)
  );
}

// --- GTIN check digits ------------------------------------------------------
for (const p of seeds) {
  check(`seed ${p.gtin} passes check-digit validation`, isValidGtin(p.gtin));
}
check("bad check digit is rejected", !isValidGtin("8500012345609"));
check("short GTIN is rejected", !isValidGtin("123456789"));

// --- LCA factors ------------------------------------------------------------
for (const [polymer, f] of Object.entries(factors.factors)) {
  check(`LCA factor ${polymer} > 0`, typeof f.kg_co2e_per_kg === "number" && f.kg_co2e_per_kg > 0);
}

// --- Embodied CO2e consistency (weight x factor, within rounding) ----------
for (const p of seeds) {
  for (const c of p.packaging_components) {
    const expected = componentCo2eKg(c, factors);
    const diff = Math.abs(c.embodied_co2e_kg - expected);
    check(
      `seed ${p.gtin} ${c.component} CO2e matches weight x factor`,
      diff <= 0.001,
      `seed ${c.embodied_co2e_kg} vs computed ${expected.toFixed(4)}`
    );
  }
}

// --- Scoring ----------------------------------------------------------------
const scored = seeds.map((p) => ({ product: p, result: scoreProduct(p, factors) }));

const juice = scored.find((s) => s.product.gtin === "8500012345608");
check("juice bottle scores under 60", juice.result.score < 60, `score ${juice.result.score}`);
check(
  "juice bottle carries the R3 flag",
  evaluateRules(juice.product).some((f) => f.id === "R3"),
  evaluateRules(juice.product).map((f) => f.id).join(",")
);
check("juice bottle band is Weak Substantiation", juice.result.band === "Weak Substantiation");

const best = scored.reduce((a, b) => (b.result.score > a.result.score ? b : a));
check(
  "clear PET no-sleeve bottle scores highest of the seeds",
  best.product.gtin === "8500012345707",
  `${best.product.product_name} scored ${best.result.score}`
);
check("clear PET bottle scores 80+", best.result.score >= 80, `score ${best.result.score}`);

for (const { product, result } of scored) {
  check(`seed ${product.gtin} score is within 0-100`, result.score >= 0 && result.score <= 100);
  for (const [pillar, v] of Object.entries(result.pillars)) {
    check(`seed ${product.gtin} pillar ${pillar} is within 0-100`, v >= 0 && v <= 100);
  }
}

// Missing Evidence penalty: the PS cup claim has no evidence URL.
const ps = scored.find((s) => s.product.gtin === "8500012345691");
check(
  "PS cup claim pillar reflects MISLEADING + missing evidence (55)",
  ps.result.pillars.claims === 55,
  `claims pillar ${ps.result.pillars.claims}`
);

// Carbon pillar is 0 (not assessed) when no weight data exists.
const weightless = {
  gtin: "0000000000000",
  product_name: "Weightless test",
  packaging_components: [{ component: "pack", resin_code: "", polymer: "PET", weight_grams: 0, embodied_co2e_kg: 0, mrf_recyclable: false }],
  claims_audit: [],
};
check(
  "carbon pillar is 0 when no weight data exists",
  scoreProduct(weightless, factors).pillars.carbon === 0
);

console.log(failures === 0 ? "\nAll tests passed." : `\n${failures} test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
