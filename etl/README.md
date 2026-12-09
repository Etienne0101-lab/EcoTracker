# EcoTracker ETL — Open Food Facts to polymer_profile

`off_to_polymer.py` filters an Open Food Facts Parquet dump to plastics /
bioplastics SKUs and maps each row onto the EcoTracker `polymer_profile`
schema, joining the indicative LCA factors in `data/lca-factors.json`.

## The Parquet file is fetched by you — it is not vendored here

The Open Food Facts dump is multi-GB. Download it yourself:

1. Get the dump from the Open Food Facts data portal
   (<https://world.openfoodfacts.org/data>) or the Hugging Face dataset
   (`openfoodfacts/product-database`, Parquet). Save it as `openfoodfacts.parquet`.
2. Run the ETL from the repo root:

```bash
pip install pandas pyarrow        # only needed for a real Parquet run
python3 etl/off_to_polymer.py --dry-run
python3 etl/off_to_polymer.py --input openfoodfacts.parquet --limit 5000
```

3. Review `data/off-seed.json`, then merge the rows you want into
   `data/seed-products.json` via a pull request. Imported rows carry
   `"confidence": "Crowdsourced Label"`, weight 0 (CO₂e not estimable), and an
   UNVERIFIED placeholder claim — they are starting points for community
   verification, not audits.

## What the script does

- Keeps rows whose `packaging_tags` contain pet, hdpe, ldpe, pp, ps, pla,
  pbAT, pvc, bioplastic or compostable.
- Maps each tag to a polymer (`PET`, `HDPE`, `LDPE`, `PP`, `PS`, `PLA`,
  `PBAT`, `PHA`, `PVC`) and attaches the resin code and the indicative MRF
  access % from `data/lca-factors.json`.
- Writes `data/off-seed.json` in the same shape as `data/seed-products.json`.

## No pandas? No problem for a check

`--dry-run` uses a built-in five-row sample and needs no dependencies:

```bash
python3 etl/off_to_polymer.py --dry-run
```

A real run without pandas/pyarrow exits with a clear install message.
