// EcoTracker v1 — app.js
// Browser engine. Imports the pure rules/scoring logic from rules-engine.js.
// Local-first: no account, no tracking, no uploads in v1. Evidence drafts are
// stored in localStorage on the user's own device only.
import { isValidGtin, scoreProduct, mapOffPackagingTags } from "./rules-engine.js";

const LIVE_SITE = "https://etienne0101-lab.github.io/EcoTracker/";
const OFF_API = "https://world.openfoodfacts.org/api/v2/product/";

let SEEDS = [];
let FACTORS = null;
let RULES = null;

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

async function loadData() {
  try {
    const [seedRes, factorRes, ruleRes] = await Promise.all([
      fetch("data/seed-products.json?v=1"),
      fetch("data/lca-factors.json?v=1"),
      fetch("data/rules.json?v=1"),
    ]);
    const seedData = await seedRes.json();
    SEEDS = Array.isArray(seedData) ? seedData : seedData.products || [];
    FACTORS = await factorRes.json();
    RULES = await ruleRes.json();
  } catch (err) {
    showStatus("Seed data could not be loaded. Check your connection and reload.", true);
  }
  renderCatalogue();
  renderDemoBarcodes();
}

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------
function findSeed(gtin) {
  return SEEDS.find((p) => p.gtin === gtin) || null;
}

async function lookupGtin(raw) {
  const gtin = String(raw || "").replace(/\D/g, "");
  const resultEl = $("audit-result");
  if (!/^\d{13}$/.test(gtin)) {
    resultEl.innerHTML = auditMessage(
      "That does not look like a 13-digit GTIN.",
      "Enter the 13 digits under the barcode (or scan one). If the product uses a 12-digit UPC, add a leading 0."
    );
    return;
  }
  if (!isValidGtin(gtin)) {
    resultEl.innerHTML = auditMessage(
      "Check digit failed.",
      "The GTIN " + esc(gtin) + " fails its check-digit test — it may be mistyped. Double-check the digits and try again."
    );
    return;
  }
  const seed = findSeed(gtin);
  if (seed) {
    renderAudit(seed, "seed");
    return;
  }
  resultEl.innerHTML =
    '<p class="muted">Not in the seed catalogue. Looking it up on Open Food Facts…</p>';
  try {
    const res = await fetch(OFF_API + gtin + ".json");
    if (!res.ok) throw new Error("Open Food Facts returned HTTP " + res.status);
    const data = await res.json();
    if (!data || data.status !== 1 || !data.product) {
      resultEl.innerHTML = auditMessage(
        "Product not found.",
        "No seed audit and no Open Food Facts entry for " +
          esc(gtin) +
          ". Use Submit Evidence below to add it — your draft becomes a pull request for community verification."
      );
      return;
    }
    renderAudit(buildOffProduct(data.product, gtin), "off");
  } catch (err) {
    resultEl.innerHTML = auditMessage(
      "Open Food Facts lookup failed.",
      "The live lookup could not complete (" + esc(err.message) + "). The seed catalogue still works offline; try the demo barcodes or check your connection and retry."
    );
  }
}

// Map an Open Food Facts product onto the EcoTracker schema (best effort).
function buildOffProduct(off, gtin) {
  const tags = off.packaging_tags || off.packaging || [];
  const polymers = mapOffPackagingTags(Array.isArray(tags) ? tags : [tags]);
  const components = polymers.length
    ? polymers.map((polymer) => ({
        component: "packaging (from Open Food Facts tags)",
        resin_code: "",
        polymer: polymer.startsWith("Bioplastic") || polymer.startsWith("Compostable")
          ? "Multi-layer film"
          : polymer,
        weight_grams: 0,
        embodied_co2e_kg: 0,
        mrf_recyclable: false,
        contamination_flag: "Weight unknown — CO2e cannot be estimated from this record.",
      }))
    : [
        {
          component: "packaging (unknown)",
          resin_code: "",
          polymer: "Multi-layer film",
          weight_grams: 0,
          embodied_co2e_kg: 0,
          mrf_recyclable: false,
          contamination_flag: "No packaging tags in the Open Food Facts record.",
        },
      ];
  const claims = [];
  const labels = (off.labels_tags || []).join(" ");
  if (/compostable/i.test(labels)) {
    claims.push({
      claim_text: "Compostable (from product labels)",
      status: "UNVERIFIED",
      evidence_urls: [],
      audit_note:
        "Labelled compostable in Open Food Facts, but no BPI / TÜV AUSTRIA registry listing was checked in v1. Treat as unverified.",
    });
  }
  if (!claims.length) {
    claims.push({
      claim_text: "No sustainability claim recorded for this product",
      status: "UNVERIFIED",
      evidence_urls: [],
      audit_note:
        "Open Food Facts lists the product but records no sustainability claim. Nothing to audit yet — submit evidence below.",
    });
  }
  return {
    gtin,
    product_name: off.product_name || off.product_name_en || "Unnamed product (Open Food Facts)",
    brand: (off.brands || "Unknown brand").split(",")[0].trim(),
    category: (off.categories_tags || [])[0] || "",
    packaging_components: components,
    claims_audit: claims,
    confidence: "Crowdsourced Label",
    sources: ["Open Food Facts (ODbL)"],
    composting: null,
    bpi_listed: false,
    tuv_listed: false,
    _offUrl: "https://world.openfoodfacts.org/product/" + gtin,
    _offNote:
      "Live lookup from Open Food Facts. Packaging tags were mapped to polymers where possible; weights are unknown, so the embodied-carbon pillar is scored at 0 in this view and the audit is marked Crowdsourced Label.",
  };
}

// ---------------------------------------------------------------------------
// Rendering — Claim vs. Reality card
// ---------------------------------------------------------------------------
function statusClass(status) {
  return status === "VERIFIED" ? "ok" : status === "MISLEADING" ? "bad" : "warn";
}

function renderAudit(product, origin) {
  const result = scoreProduct(product, FACTORS);
  const totalWeight = product.packaging_components.reduce((s, c) => s + (c.weight_grams || 0), 0);
  const flagHtml = result.flags.length
    ? result.flags
        .map(
          (f) =>
            '<li class="flag flag-' + f.severity + '"><strong>' + f.id + ".</strong> " + esc(f.message) + "</li>"
        )
        .join("")
    : '<li class="flag flag-ok"><strong>No rule flags.</strong> Nothing in the deterministic rules engine fired on this pack.</li>';

  const claimsHtml = product.claims_audit
    .map((c) => {
      const missing = !c.evidence_urls || c.evidence_urls.length === 0;
      const links = (c.evidence_urls || [])
        .map((u) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(hostOf(u)) + "</a>")
        .join(" · ");
      return (
        '<div class="claim-row"><div class="claim-claim"><span class="claim-label">Brand claims</span><p>“' +
        esc(c.claim_text) +
        '”</p></div><div class="claim-verdict"><span class="claim-label">EcoTracker audit</span>' +
        '<p><span class="badge badge-' + statusClass(c.status) + '">' + c.status + "</span></p>" +
        "<p>" + esc(c.audit_note) + "</p>" +
        (links ? '<p class="evidence">Evidence: ' + links + "</p>" : "") +
        (missing ? '<p class="evidence missing-evidence">Missing evidence — no evidence URL supplied (−10 Claim Integrity).</p>' : "") +
        "</div></div>"
      );
    })
    .join("");

  const componentsHtml = product.packaging_components
    .map((c) => {
      const co2 = c.embodied_co2e_kg;
      return (
        "<tr><td>" + esc(c.component) + "</td><td>" + esc(c.polymer) + "</td><td>" +
        (c.resin_code ? "#" + esc(c.resin_code) : "—") + "</td><td>" +
        (c.weight_grams ? c.weight_grams + " g" : "unknown") + "</td><td>" +
        (co2 ? co2.toFixed(3) + " kg" : "—") + "</td><td>" +
        (c.mrf_recyclable ? "Yes" : "No") + "</td></tr>"
      );
    })
    .join("");

  const pillarsHtml = [
    ["Material & Chemical Truth", result.pillars.material, 30],
    ["Embodied Carbon & Energy", result.pillars.carbon, 25],
    ["End-of-Life Reality", result.pillars.eol, 25],
    ["Claim Integrity", result.pillars.claims, 20],
  ]
    .map(
      ([name, value, weight]) =>
        '<div class="pillar-row"><span>' + name + ' <span class="muted">(' + weight + '%)</span></span>' +
        '<span class="pillar-bar"><span style="width:' + value + '%"></span></span>' +
        "<strong>" + value + "</strong></div>"
    )
    .join("");

  $("audit-result").innerHTML =
    '<article class="audit-card" aria-label="Audit card for ' + esc(product.product_name) + '">' +
    '<header class="audit-head"><div><h3>' + esc(product.product_name) + "</h3>" +
    '<p class="muted">' + esc(product.brand) + " · GTIN " + esc(product.gtin) +
    (product.category ? " · " + esc(product.category) : "") + "</p></div>" +
    '<div class="score-wrap"><div class="score-ring" style="--score:' + result.score + '">' +
    "<strong>" + result.score + "</strong><span>/ 100</span></div>" +
    '<p class="band band-' + bandClass(result.score) + '">' + result.band + "</p>" +
    '<p class="confidence">Confidence: <span class="badge">' + esc(product.confidence) + "</span></p>" +
    '<p class="muted small">Embodied CO₂e (pack): ' + result.totalCo2eKg.toFixed(3) + " kg · " +
    totalWeight + " g total</p></div></header>" +
    '<section class="claims"><h4>Claim vs. Reality</h4>' + claimsHtml + "</section>" +
    '<section><h4>Rule flags</h4><ul class="flags">' + flagHtml + "</ul></section>" +
    '<section><h4>Packaging breakdown</h4><div class="table-wrap"><table><thead><tr>' +
    "<th>Component</th><th>Polymer</th><th>Resin</th><th>Weight</th><th>CO₂e</th><th>MRF</th>" +
    "</tr></thead><tbody>" + componentsHtml + "</tbody></table></div>" +
    '<p class="muted small">CO₂e is indicative (weight × factor from data/lca-factors.json), not a product EPD.</p></section>' +
    '<section><h4>Score breakdown</h4>' + pillarsHtml + "</section>" +
    (product._offNote ? '<p class="notice">' + esc(product._offNote) + "</p>" : "") +
    (product._offUrl
      ? '<p><a href="' + esc(product._offUrl) + '" target="_blank" rel="noopener">View on Open Food Facts</a></p>'
      : "") +
    '<p class="muted small">Seed audits are illustrative worked examples, not legal findings about real brands. ' +
    'Sources: ' + esc((product.sources || []).join(", ")) + ".</p>" +
    '<div class="card-actions"><button type="button" class="btn btn-secondary" id="copy-summary">Copy summary</button></div>' +
    "</article>";

  $("copy-summary").addEventListener("click", () => copySummary(product, result));
  $("audit-result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function bandClass(score) {
  return score >= 80 ? "leader" : score >= 60 ? "mixed" : score >= 40 ? "weak" : "risk";
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function auditMessage(title, body) {
  return '<div class="audit-message"><h3>' + esc(title) + "</h3><p>" + body + "</p></div>";
}

function copySummary(product, result) {
  const flags = result.flags.length ? result.flags.map((f) => f.id).join(", ") : "no rule flags";
  const text =
    "EcoTracker v1 — " + product.product_name + " (" + product.brand + ", GTIN " + product.gtin + ")\n" +
    "Score: " + result.score + "/100 — " + result.band + " (confidence: " + product.confidence + ")\n" +
    "Embodied CO2e (pack): " + result.totalCo2eKg.toFixed(3) + " kg (indicative, not an EPD)\n" +
    "Rule flags: " + flags + "\n" +
    "Claims: " +
    product.claims_audit.map((c) => '"' + c.claim_text + '" → ' + c.status).join("; ") +
    "\n" +
    LIVE_SITE;
  navigator.clipboard
    .writeText(text)
    .then(() => showStatus("Summary copied to clipboard."))
    .catch(() => showStatus("Copy failed — select the text manually.", true));
}

// ---------------------------------------------------------------------------
// Catalogue + demo barcodes
// ---------------------------------------------------------------------------
function renderCatalogue() {
  const list = $("catalogue");
  if (!list) return;
  const q = ($("catalogue-search").value || "").toLowerCase();
  const items = SEEDS.filter(
    (p) =>
      !q ||
      p.product_name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.packaging_components.some((c) => c.polymer.toLowerCase().includes(q))
  );
  list.innerHTML = items.length
    ? items
        .map((p) => {
          const r = scoreProduct(p, FACTORS);
          return (
            '<li><button type="button" class="catalogue-item" data-gtin="' + p.gtin + '">' +
            '<span class="cat-name">' + esc(p.product_name) + '</span>' +
            '<span class="cat-meta">' + esc(p.packaging_components.map((c) => c.polymer).join(" + ")) +
            ' · <strong>' + r.score + "/100</strong> " + r.band + "</span></button></li>"
          );
        })
        .join("")
    : '<li class="muted">No seed products match that search.</li>';
  list.querySelectorAll("[data-gtin]").forEach((btn) =>
    btn.addEventListener("click", () => lookupGtin(btn.dataset.gtin))
  );
}

function renderDemoBarcodes() {
  const wrap = $("demo-barcodes");
  if (!wrap) return;
  wrap.innerHTML = SEEDS.map(
    (p) =>
      '<button type="button" class="chip" data-gtin="' + p.gtin + '">' +
      esc(p.product_name) + " — " + p.gtin + "</button>"
  ).join("");
  wrap.querySelectorAll("[data-gtin]").forEach((btn) =>
    btn.addEventListener("click", () => lookupGtin(btn.dataset.gtin))
  );
}

// ---------------------------------------------------------------------------
// Scanner (progressive enhancement — manual entry always works)
// ---------------------------------------------------------------------------
let scannerRunning = false;
let html5Qr = null;

async function startScanner() {
  const statusEl = $("scanner-status");
  if (typeof Html5Qrcode === "undefined") {
    statusEl.textContent =
      "Camera scanning needs the html5-qrcode library (CDN), which did not load. Manual GTIN entry and the demo barcodes work without it.";
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    statusEl.textContent =
      "This browser or connection does not expose a camera (camera access needs HTTPS or localhost). Use manual GTIN entry below.";
    return;
  }
  try {
    html5Qr = new Html5Qrcode("reader");
    await html5Qr.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 120 } },
      (decoded) => {
        stopScanner();
        lookupGtin(decoded);
      },
      () => {}
    );
    scannerRunning = true;
    statusEl.textContent = "Camera running — point it at a barcode.";
    $("stop-scan").hidden = false;
    $("start-scan").hidden = true;
  } catch (err) {
    statusEl.textContent =
      "Camera could not start (" + err.message + "). You can still enter a GTIN manually.";
  }
}

async function stopScanner() {
  if (html5Qr && scannerRunning) {
    try {
      await html5Qr.stop();
    } catch {}
    try {
      await html5Qr.clear();
    } catch {}
  }
  scannerRunning = false;
  $("scanner-status").textContent = "Camera stopped.";
  $("stop-scan").hidden = true;
  $("start-scan").hidden = false;
}

// ---------------------------------------------------------------------------
// Submit Evidence — draft pull-request JSON (local only, no upload in v1)
// ---------------------------------------------------------------------------
function readDrafts() {
  try {
    return JSON.parse(localStorage.getItem("ecotracker-drafts-v1") || "[]");
  } catch {
    return [];
  }
}

function saveDrafts(drafts) {
  localStorage.setItem("ecotracker-drafts-v1", JSON.stringify(drafts));
}

function renderDrafts() {
  const list = $("draft-list");
  const drafts = readDrafts();
  list.innerHTML = drafts.length
    ? drafts
        .map(
          (d, i) =>
            '<li><strong>' + esc(d.product_name || "(unnamed)") + "</strong> · GTIN " + esc(d.gtin || "—") +
            ' · <span class="muted">' + esc(d.created_at) + "</span> " +
            '<button type="button" class="btn btn-small" data-download="' + i + '">Download JSON</button></li>'
        )
        .join("")
    : '<li class="muted">No drafts yet — they are stored only in this browser.</li>';
  list.querySelectorAll("[data-download]").forEach((btn) =>
    btn.addEventListener("click", () => downloadDraft(Number(btn.dataset.download)))
  );
}

function downloadDraft(i) {
  const d = readDrafts()[i];
  if (!d) return;
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ecotracker-evidence-" + (d.gtin || "draft") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function handleEvidenceSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const gtin = form.gtin.value.replace(/\D/g, "");
  if (!/^\d{13}$/.test(gtin) || !isValidGtin(gtin)) {
    showStatus("Please enter a valid 13-digit GTIN (check digit must pass).", true);
    return;
  }
  const photoInput = form.photos;
  const photoNames = photoInput.files ? Array.from(photoInput.files).map((f) => f.name) : [];
  const draft = {
    schema: "https://etienne0101-lab.github.io/EcoTracker/data/product.schema.json",
    schema_version: 1,
    created_at: new Date().toISOString(),
    gtin,
    product_name: form.product_name.value.trim(),
    brand: form.brand.value.trim(),
    claims_audit: [
      {
        claim_text: form.claim_text.value.trim(),
        status: "UNVERIFIED",
        evidence_urls: form.evidence_url.value.trim() ? [form.evidence_url.value.trim()] : [],
        audit_note: "Community submission — awaiting verification. No evidence URL supplied means the Missing Evidence penalty applies until one is added.",
      },
    ],
    packaging_components: [
      {
        component: form.component.value.trim() || "packaging",
        resin_code: form.resin_code.value.trim(),
        polymer: form.polymer.value.trim(),
        weight_grams: Number(form.weight_grams.value) || 0,
        embodied_co2e_kg: 0,
        mrf_recyclable: false,
        contamination_flag: "Submitted by a community member — not yet verified.",
      },
    ],
    photos_noted: photoNames,
    confidence: "Crowdsourced Label",
    sources: ["Community submission"],
    _note:
      "Draft pull request for EcoTracker. Photos are NOT uploaded in v1 — only filenames are recorded here. Attach the photos when you open the PR on GitHub.",
  };
  const drafts = readDrafts();
  drafts.unshift(draft);
  saveDrafts(drafts);
  renderDrafts();
  const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ecotracker-evidence-" + gtin + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $("draft-json").value = JSON.stringify(draft, null, 2);
  showStatus("Draft saved in this browser and downloaded as JSON. Open a pull request against data/seed-products.json on GitHub to submit it.");
  form.reset();
}

function copyDraftJson() {
  const text = $("draft-json").value;
  if (!text) {
    showStatus("No draft yet — submit the form first.", true);
    return;
  }
  navigator.clipboard
    .writeText(text)
    .then(() => showStatus("Draft JSON copied."))
    .catch(() => showStatus("Copy failed — select the text manually.", true));
}

// ---------------------------------------------------------------------------
// Status + wiring
// ---------------------------------------------------------------------------
function showStatus(msg, isError) {
  const el = $("status");
  el.textContent = msg;
  el.className = isError ? "status status-error" : "status";
  el.hidden = false;
}

document.addEventListener("DOMContentLoaded", () => {
  loadData();
  renderDrafts();

  $("lookup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    lookupGtin($("gtin-input").value);
  });
  $("catalogue-search").addEventListener("input", renderCatalogue);
  $("start-scan").addEventListener("click", startScanner);
  $("stop-scan").addEventListener("click", stopScanner);
  $("evidence-form").addEventListener("submit", handleEvidenceSubmit);
  $("copy-draft").addEventListener("click", copyDraftJson);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js?v=1").catch(() => {});
  }
});
