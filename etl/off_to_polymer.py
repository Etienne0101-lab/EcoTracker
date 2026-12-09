#!/usr/bin/env python3
"""EcoTracker v1 — off_to_polymer.py

Filter an Open Food Facts Parquet dump to plastics / bioplastics SKUs and map
each row onto the EcoTracker polymer_profile schema, joining the indicative
LCA factors in data/lca-factors.json. Output: data/off-seed.json.

The Parquet dump is NOT vendored in this repo (multi-GB). Fetch it yourself —
see etl/README.md. This script reads it from the path you give with --input.

Usage:
    python3 etl/off_to_polymer.py --help
    python3 etl/off_to_polymer.py --dry-run --input openfoodfacts.parquet
    python3 etl/off_to_polymer.py --input openfoodfacts.parquet --limit 5000

Dependencies: pandas + pyarrow are optional. With them, the Parquet file is
read directly. Without them, the script only runs --dry-run (which exercises
the tag mapping and factor join on a built-in sample) and exits with a clear
message for a real run.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FACTORS_PATH = ROOT / "data" / "lca-factors.json"
DEFAULT_OUTPUT = ROOT / "data" / "off-seed.json"

# Packaging tags that mark a row as plastics / bioplastics (case-insensitive).
PLASTIC_TAG_RES = [
    re.compile(r"\bpet\b", re.I),
    re.compile(r"\bhdpe\b", re.I),
    re.compile(r"\bldpe\b", re.I),
    re.compile(r"\bpp\b", re.I),
    re.compile(r"\bps\b", re.I),
    re.compile(r"\bpla\b", re.I),
    re.compile(r"\bpbat\b", re.I),
    re.compile(r"\bpha\b", re.I),
    re.compile(r"\bpvc\b", re.I),
    re.compile(r"bioplastic", re.I),
    re.compile(r"compostable", re.I),
]

# Open Food Facts packaging tag -> EcoTracker polymer (first match wins).
TAG_TO_POLYMER = [
    (re.compile(r"pet-?1|^en:pet$", re.I), "PET"),
    (re.compile(r"hdpe-?2|^en:hdpe$", re.I), "HDPE"),
    (re.compile(r"ldpe-?4|^en:ldpe$", re.I), "LDPE"),
    (re.compile(r"pp-?5|^en:pp$", re.I), "PP"),
    (re.compile(r"ps-?6|^en:ps$", re.I), "PS"),
    (re.compile(r"pla", re.I), "PLA"),
    (re.compile(r"pbat", re.I), "PBAT"),
    (re.compile(r"pha", re.I), "PHA"),
    (re.compile(r"pvc-?3|^en:pvc$", re.I), "PVC"),
    (re.compile(r"bioplastic", re.I), "Bioplastic (unspecified)"),
    (re.compile(r"compostable", re.I), "Compostable (unspecified)"),
]

RESIN_FOR_POLYMER = {
    "PET": "1", "HDPE": "2", "PVC": "3", "LDPE": "4",
    "PP": "5", "PS": "6", "PLA": "7", "PBAT": "7", "PHA": "7",
}


def load_factors():
    with open(FACTORS_PATH, encoding="utf-8") as f:
        return json.load(f)["factors"]


def is_plastic_row(packaging_tags):
    tags = " ".join(packaging_tags or [])
    return any(rx.search(tags) for rx in PLASTIC_TAG_RES)


def map_tags_to_polymers(packaging_tags):
    found = []
    for tag in packaging_tags or []:
        for rx, polymer in TAG_TO_POLYMER:
            if rx.search(tag) and polymer not in found:
                found.append(polymer)
    return found


def row_to_product(row, factors):
    """Map one Open Food Facts row (dict) to an EcoTracker product dict."""
    gtin = str(row.get("code") or "").strip()
    tags = row.get("packaging_tags") or []
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",") if t.strip()]
    polymers = map_tags_to_polymers(tags)
    components = []
    for polymer in polymers:
        factor = factors.get(polymer)
        components.append({
            "component": "packaging (from Open Food Facts tags)",
            "resin_code": RESIN_FOR_POLYMER.get(polymer, ""),
            "polymer": polymer,
            "weight_grams": 0,
            "embodied_co2e_kg": 0,
            "mrf_recyclable": False,
            "mrf_access_pct": factor.get("mrf_access_pct") if factor else None,
            "contamination_flag": "Weight unknown — CO2e cannot be estimated from this record.",
        })
    if not components:
        components.append({
            "component": "packaging (unknown)",
            "resin_code": "",
            "polymer": "Multi-layer film",
            "weight_grams": 0,
            "embodied_co2e_kg": 0,
            "mrf_recyclable": False,
            "contamination_flag": "No packaging tags in the Open Food Facts record.",
        })
    return {
        "gtin": gtin,
        "product_name": row.get("product_name") or row.get("product_name_en") or "Unnamed product (Open Food Facts)",
        "brand": (row.get("brands") or "Unknown brand").split(",")[0].strip(),
        "category": "",
        "packaging_components": components,
        "claims_audit": [{
            "claim_text": "No sustainability claim recorded for this product",
            "status": "UNVERIFIED",
            "evidence_urls": [],
            "audit_note": "Imported from Open Food Facts packaging tags. Nothing audited yet — submit evidence to add claims.",
        }],
        "confidence": "Crowdsourced Label",
        "sources": ["Open Food Facts (ODbL)"],
        "composting": None,
        "bpi_listed": False,
        "tuv_listed": False,
    }


def sample_rows():
    """Small built-in sample so --dry-run works with no Parquet file."""
    return [
        {"code": "3017620422003", "product_name": "Sample Biscuits",
         "brands": "Sample Brand", "packaging_tags": ["en:pp-5", "en:ldpe-4"]},
        {"code": "5000112637922", "product_name": "Sample Juice",
         "brands": "Sample Brand", "packaging_tags": ["en:pet-1", "en:pvc-3"]},
        {"code": "4000417025005", "product_name": "Sample Yoghurt",
         "brands": "Sample Brand", "packaging_tags": ["en:ps-6"]},
        {"code": "8712100869758", "product_name": "Sample Water",
         "brands": "Sample Brand", "packaging_tags": ["en:pla"]},
        {"code": "7613035989535", "product_name": "Sample Pasta",
         "brands": "Sample Brand", "packaging_tags": ["en:cardboard"]},
    ]


def run(input_path, output_path, limit, dry_run):
    factors = load_factors()
    if dry_run:
        rows = sample_rows()
        kept = [r for r in rows if is_plastic_row(r.get("packaging_tags"))]
        products = [row_to_product(r, factors) for r in kept]
        print(f"Dry run: {len(rows)} sample rows, {len(kept)} matched plastics/bioplastics tags.")
        for p in products:
            polys = ", ".join(c["polymer"] for c in p["packaging_components"])
            print(f"  {p['gtin']}  {p['product_name']}  -> {polys}")
        print("Dry run complete. No files written.")
        return 0

    try:
        import pandas as pd  # noqa: F401  (needs pyarrow for Parquet)
    except ImportError:
        print("ERROR: pandas (and pyarrow for Parquet) are required for a real run.",
              file=sys.stderr)
        print("Install with: pip install pandas pyarrow", file=sys.stderr)
        print("Or run with --dry-run to exercise the mapping on the built-in sample.",
              file=sys.stderr)
        return 2

    df = pd.read_parquet(input_path, columns=["code", "product_name", "product_name_en",
                                              "brands", "packaging_tags"])
    print(f"Loaded {len(df)} rows from {input_path}")
    kept = 0
    products = []
    for _, row in df.iterrows():
        tags = row.get("packaging_tags")
        tags = list(tags) if tags is not None and not (isinstance(tags, float)) else []
        if not is_plastic_row(tags):
            continue
        kept += 1
        products.append(row_to_product({
            "code": row.get("code"),
            "product_name": row.get("product_name"),
            "product_name_en": row.get("product_name_en"),
            "brands": row.get("brands"),
            "packaging_tags": tags,
        }, factors))
        if limit and len(products) >= limit:
            break
    print(f"Kept {kept} plastics/bioplastics rows.")
    output = {
        "meta": {
            "label": "Bulk import from Open Food Facts (ODbL). Crowdsourced data — weights unknown, claims unaudited. Verify before trusting any audit built on it.",
            "source": "Open Food Facts Parquet dump",
            "version": 1,
        },
        "products": products,
    }
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)
    print(f"Wrote {len(products)} products to {output_path}")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Filter an Open Food Facts Parquet dump to plastics/bioplastics SKUs "
                    "and map them to the EcoTracker polymer_profile schema.")
    parser.add_argument("--input", default="openfoodfacts.parquet",
                        help="Path to the Open Food Facts Parquet dump (default: openfoodfacts.parquet).")
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT),
                        help=f"Output JSON path (default: {DEFAULT_OUTPUT}).")
    parser.add_argument("--limit", type=int, default=0,
                        help="Maximum products to write (0 = no limit).")
    parser.add_argument("--dry-run", action="store_true",
                        help="Exercise the tag mapping and factor join on a built-in sample. Writes nothing.")
    args = parser.parse_args(argv)
    return run(args.input, args.output, args.limit, args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
