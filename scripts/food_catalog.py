"""Build Tempo's public search files from unmodified USDA FoodData Central ZIPs.
Run python3 scripts/food_catalog.py DIRECTORY_WITH_THE_THREE_ZIPS from repo root.
Archive names can have the FoodData_Central_ prefix. Python 3.10+.
"""
import csv, gzip, io, json, math, re, sys, tempfile, zipfile
from pathlib import Path
from collections import defaultdict
from array import array

source = Path(sys.argv[1])
dest = Path("public/food-v1")
packs = dest / "packages"
packs.mkdir(parents=True, exist_ok=True)
csv.field_size_limit(8_000_000)


def rows(dataset, name):
    path, = source.glob("*" + dataset + ".zip")
    with zipfile.ZipFile(path) as archive:
        file, = [f for f in archive.namelist() if f.endswith("/" + name + ".csv")]
        with io.TextIOWrapper(archive.open(file), encoding="utf-8-sig", newline="") as stream:
            reader = csv.reader(stream)
            next(reader)
            yield from reader


def compact(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def number(s):
    try:
        v = float(s)
        if math.isfinite(v) and v >= 0:
            return int(v) if v.is_integer() else round(v, 4)
    except ValueError:
        pass


def clean(s):
    return " ".join(s.split())[:200]


def generic(dataset, survey):
    foods = {r[0]: [int(r[0]), clean(r[2]), None, None, None, None, []]
             for r in rows(dataset, "food")}
    keys = ["208", "203", "205", "204"] if survey else ["1008", "1003", "1005", "1004"]
    for r in rows(dataset, "food_nutrient"):
        if r[2] in keys and r[1] in foods:
            foods[r[1]][keys.index(r[2]) + 2] = number(r[3])
    for r in rows(dataset, "food_portion"):
        grams = number(r[7])
        label = clean(r[5] if survey else " ".join([r[3], r[6]]))
        if grams and label and r[1] in foods and not label.lower().startswith(("quantity not", "guideline", "ns as")):
            portions = foods[r[1]][6]
            if not any(p[0] == label for p in portions):
                portions.append([label, grams])
    return [v for v in foods.values() if v[1] and v[2] is not None]


common = generic("sr_legacy_food_csv_2018-04", False) + generic("survey_food_csv_2024-10-31", True)
(dest / "common.json").write_text(compact(common))
print(len(common), "common foods", flush=True)
dataset = "branded_food_csv_2026-10-29"
# Keep memory bounded during the join over millions of nutrient records.
nutrients = {key: array("d", [-1]) * 5000000 for key in ("1008", "1003", "1005", "1004")}
for r in rows(dataset, "food_nutrient"):
    if r[2] in nutrients:
        val = number(r[3])
        if val is not None:
            nutrients[r[2]][int(r[1])] = val
print("Read branded nutrients", flush=True)
names = [None] * len(nutrients["1008"])
for r in rows(dataset, "food"):
    key = int(r[0])
    if nutrients["1008"][key] >= 0:
        names[key] = clean(r[2])
print("Read product names", flush=True)
# Fixed, deterministic brand buckets. A product search downloads one bucket.
with tempfile.TemporaryDirectory() as tmp:
    count = 192
    files = [open(Path(tmp) / str(i), "w+") for i in range(count)]
    import zlib
    for r in rows(dataset, "branded_food"):
        key = int(r[0])
        name = names[key]
        brand = clean(r[2]) or clean(r[1])
        size, unit = number(r[7]), r[8].lower()
        if not name or not brand or r[16] or unit not in ("g", "ml"):
            continue
        label = clean(r[9]) if size else ""
        macros = [number(a[key]) for a in nutrients.values()]
        if macros[0] > 1000 or any((m or 0) > 110 for m in macros[1:]):
            continue
        brand = brand.upper()
        bucket = zlib.crc32(brand.encode()) % count
        files[bucket].write(compact([brand, key, name, *macros, unit, size, label]) + "\n")
    index = []
    for i, f in enumerate(files):
        f.seek(0)
        group = defaultdict(dict)
        for line in f:
            brand, key, *row = json.loads(line)
            item = tuple(row)
            group[brand][item] = max(key, group[brand].get(item, 0))
        f.close()
        result = []
        for brand in sorted(group):
            items = [[key, *data] for data, key in group[brand].items()]
            index.append([brand, i, len(result), len(items)])
            result.append(items)
        (packs / (str(i) + ".gz")).write_bytes(gzip.compress(compact(result).encode(), compresslevel=6, mtime=0))
    (dest / "brands.json").write_text(compact(sorted(index)))
    print(len(index), "brands with", sum(r[3] for r in index), "products")
