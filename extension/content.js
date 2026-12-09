// EcoTracker v1 — extension/content.js (PROTOTYPE)
// Reads the product title / ASIN / UPC where present on the page, looks the
// GTIN up in the bundled mini table, and injects a small EcoTracker badge.
// No data is sent anywhere: the lookup is local, against a bundled table of
// the 12 seed audits. No page content is collected or exfiltrated.
(function () {
  "use strict";

  var LIVE_SITE = "https://etienne0101-lab.github.io/EcoTracker/";

  // Bundled mini table: GTIN -> { name, score, band }. Generated from
  // data/seed-products.json (v1 scores). Real UPCs on retailer pages rarely
  // match the fictional seed GTINs, so the badge usually says "not audited".
  var MINI_TABLE = {
    "8500012345608": { name: "Sunvale Cold-Pressed Juice 16oz", score: 46, band: "Weak Substantiation" },
    "8500012345615": { name: "GreenCup PLA Cold Cup 12oz", score: 67, band: "Mixed Evidence" },
    "8500012345622": { name: "FreshKeep PP Deli Tub 500g", score: 80, band: "Verified Leader" },
    "8500012345639": { name: "Botanica Bio-PE Shampoo 400ml", score: 70, band: "Mixed Evidence" },
    "8500012345646": { name: "ReadyMeal Carbon-Black PET Tray", score: 53, band: "Weak Substantiation" },
    "8500012345653": { name: "CrunchCo Multi-Layer Snack Pouch", score: 65, band: "Mixed Evidence" },
    "8500012345660": { name: "DairyFresh HDPE Jug 1L", score: 77, band: "Mixed Evidence" },
    "8500012345677": { name: "BioBag PBAT Produce Bag", score: 68, band: "Mixed Evidence" },
    "8500012345684": { name: "PHA Home-Compostable Straw", score: 82, band: "Verified Leader" },
    "8500012345691": { name: "FoamCup PS Hot Cup", score: 65, band: "Mixed Evidence" },
    "8500012345707": { name: "ClearSpring PET Water Bottle 500ml", score: 83, band: "Verified Leader" },
    "8500012345714": { name: "OxoBag Degradable Carrier Bag", score: 63, band: "Mixed Evidence" }
  };

  function findGtin() {
    // Amazon: ASIN is not a GTIN; look for a UPC in the detail table.
    var text = document.body ? document.body.innerText : "";
    var m = text.match(/UPC[:\s]*([0-9][0-9\s-]{11,16})/i);
    if (m) return m[1].replace(/\D/g, "");
    m = text.match(/\b(8[0-9]{12})\b/);
    return m ? m[1] : null;
  }

  function injectBadge(gtin, entry) {
    if (document.getElementById("ecotracker-badge")) return;
    var badge = document.createElement("div");
    badge.id = "ecotracker-badge";
    badge.style.cssText =
      "border:2px solid #14532d;border-radius:10px;padding:10px 12px;margin:12px 0;" +
      "background:#f0fdf4;font-family:system-ui,sans-serif;font-size:14px;color:#1a2e1a;";
    var link = document.createElement("a");
    link.href = LIVE_SITE;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "EcoTracker (prototype)";
    link.style.cssText = "color:#15803d;font-weight:700;";
    badge.appendChild(link);
    var p = document.createElement("p");
    p.style.margin = "6px 0 0";
    if (entry) {
      p.textContent =
        entry.name + " — " + entry.score + "/100, " + entry.band +
        ". Seed audit (illustrative). Click through for the full Claim vs. Reality card.";
    } else if (gtin) {
      p.textContent =
        "GTIN " + gtin + " is not in the EcoTracker seed catalogue yet. " +
        "Look it up on the live site — it will check Open Food Facts.";
    } else {
      p.textContent =
        "No GTIN found on this page. Paste the product URL or GTIN into the EcoTracker popup to audit it.";
    }
    badge.appendChild(p);
    var host = document.querySelector("#title, h1, #productTitle");
    if (host && host.parentNode) host.parentNode.insertBefore(badge, host.nextSibling);
    else if (document.body) document.body.prepend(badge);
  }

  function run() {
    var gtin = findGtin();
    injectBadge(gtin, gtin ? MINI_TABLE[gtin] || null : null);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
