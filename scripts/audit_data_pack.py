# -*- coding: utf-8 -*-
"""Audit a locally unpacked Heritage-Threads data pack (stdlib only).

Usage:
    python -X utf8 scripts/audit_data_pack.py --data data
    python -X utf8 scripts/audit_data_pack.py --data <unpacked>/data --fix-db

--fix-db only refreshes SQLite objects.patterns and objects.pattern_evidence from
cleaned_objects.record_json (the final/current runtime records). It does not
change records, AI fields, overview data, source data or the original zip.
Exit code 0 = all checks passed; 1 = one or more checks failed.
"""
from __future__ import annotations
import argparse
import csv
import json
import sqlite3
import sys
from collections import Counter, defaultdict
from pathlib import Path

GROUPS = ["丝织", "纤维与织物", "陶瓷", "金属", "玉石玻璃", "纸墨", "木竹漆器", "其他"]
FLAT = {
    "museum": "博物馆", "museum_ref": "索引号", "name": "名称", "start_year": "起始年",
    "end_year": "终止年", "date_basis": "年代依据", "date_raw": "年代原文", "categories": "分类",
    "materials": "材质", "techniques": "技法", "patterns": "纹样", "locations": "来源地",
    "pattern_evidence": "纹样证据字段", "unmapped": "未映射词",
}
JSON_FLAT = {"categories", "materials", "techniques", "patterns", "locations", "pattern_evidence", "unmapped"}


def load_jsonl(path):
    return [json.loads(x) for x in path.open(encoding="utf8") if x.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--fix-db", action="store_true")
    a = ap.parse_args()
    data = Path(a.data).resolve()
    cleaned = data / "cleaned"
    errors, warnings = [], []
    checks = {}

    def check(name, ok, detail=""):
        checks[name] = bool(ok)
        if not ok:
            errors.append(f"{name}: {detail}")

    recs = load_jsonl(cleaned / "records.jsonl")
    by_id = {r["Main_ID"]: r for r in recs}
    check("records count=4312 and Main_ID unique int", len(recs) == len(by_id) == 4312 and all(isinstance(k, int) for k in by_id), f"{len(recs)}/{len(by_id)}")
    check("JSON array equals JSONL", json.loads((cleaned / "records.json").read_text(encoding="utf-8-sig")) == recs)
    source = load_jsonl(cleaned / "source.jsonl")
    src = {str(r["Main_ID"]): r for r in source}
    check("source IDs equal records", set(src) == {str(k) for k in by_id})
    with (cleaned / "records.csv").open(encoding="utf-8-sig", newline="") as f:
        rd = csv.DictReader(f)
        csvrows = list(rd)
    csv_errors = []
    if len(csvrows) != len(recs):
        csv_errors.append(f"rows {len(csvrows)}")
    for row in csvrows:
        r = by_id.get(int(row["Main_ID"]))
        if r is None:
            csv_errors.append(f"unknown id {row['Main_ID']}"); continue
        for k, v in r.items():
            try:
                if isinstance(v, (list, dict)):
                    got = json.loads(row[k])
                elif isinstance(v, int) and not isinstance(v, bool):
                    got = int(row[k]) if row[k] != "" else None
                elif v is None:
                    got = None if row[k] == "" else row[k]
                else:
                    got = row[k]
            except Exception as e:
                csv_errors.append(f"{r['Main_ID']} {k}: {e}"); continue
            if got != v:
                csv_errors.append(f"{r['Main_ID']} {k}")
                break
    check("CSV equals records", not csv_errors, str(csv_errors[:5]))

    # SQLite
    db = sqlite3.connect("file:" + (data / "processed/heritage.sqlite").as_posix() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    check("SQLite integrity_check", db.execute("pragma integrity_check").fetchone()[0] == "ok")
    db_recs = {int(r["main_id"]): json.loads(r["record_json"]) for r in db.execute("select main_id,record_json from cleaned_objects")}
    check("cleaned_objects equals records by ID", db_recs == by_id, f"{sum(db_recs.get(k) != v for k, v in by_id.items())} mismatched")
    manifest = json.loads((data / "manifests/dataset.json").read_text(encoding="utf-8-sig"))
    meta = json.loads(db.execute("select manifest from metadata").fetchone()[0])
    check("DB metadata equals dataset.json", manifest == meta)
    check("objects count matches manifest", db.execute("select count(*) from objects").fetchone()[0] == manifest["objects"])

    # flattened objects columns vs final records
    cols = [r["name"] for r in db.execute("pragma table_info(objects)")]
    mismatches = Counter()
    examples = {}
    for r in recs:
        row = db.execute("select * from objects where main_id=?", (str(r["Main_ID"]),)).fetchone()
        if row is None:
            mismatches["missing_object"] += 1; continue
        for col, key in FLAT.items():
            if col not in cols:
                mismatches["missing_column"] += 1; break
            val = json.loads(row[col]) if col in JSON_FLAT else row[col]
            if val != r[key]:
                mismatches[col] += 1
                examples.setdefault(col, (r["Main_ID"], val, r[key]))
        if row["record"] is not None and json.loads(row["record"]) != r:
            mismatches["objects.record"] += 1
        if row["raw"] is not None and r["Main_ID"] in src and json.loads(row["raw"]) != src[str(r["Main_ID"])]:
            mismatches["objects.raw"] += 1
    if a.fix_db and mismatches:
        # Refresh ONLY the two derived flattened pattern columns. ids are integers in JSON.
        rw = sqlite3.connect(data / "processed/heritage.sqlite")
        try:
            with rw:
                for r in recs:
                    rw.execute("update objects set patterns=?,pattern_evidence=? where main_id=?",
                               (json.dumps(r["纹样"], ensure_ascii=False), json.dumps(r["纹样证据字段"], ensure_ascii=False), str(r["Main_ID"])))
            print("FIXED objects.patterns/pattern_evidence:", dict(mismatches))
        finally:
            rw.close()
        # re-open and re-evaluate this part below
        db.close()
        db = sqlite3.connect("file:" + (data / "processed/heritage.sqlite").as_posix() + "?mode=ro", uri=True)
        db.row_factory = sqlite3.Row
        mismatches = Counter()
        for r in recs:
            row = db.execute("select * from objects where main_id=?", (str(r["Main_ID"]),)).fetchone()
            for col, key in FLAT.items():
                val = json.loads(row[col]) if col in JSON_FLAT else row[col]
                if val != r[key]: mismatches[col] += 1
            if row["record"] is not None and json.loads(row["record"]) != r: mismatches["objects.record"] += 1
    check("SQLite objects flattened columns/record/raw equal records/source", not mismatches, str(dict(mismatches)) + " examples=" + str(examples)[:500])

    # dates
    bad_dates = [r["Main_ID"] for r in recs if (r["起始年"] is not None and r["终止年"] is not None and (r["起始年"] > r["终止年"] or not isinstance(r["起始年"], int) or not isinstance(r["终止年"], int)))]
    check("date intervals valid and astronomical ints", not bad_dates, str(bad_dates[:5]))
    # media
    verified = list(db.execute("select image_id from images where match_status='verified'"))
    missing_verified = [v[0] for v in verified if not all((data / "media" / kind / (v[0] + ".jpg")).is_file() for kind in ("thumb", "preview", "original"))]
    check("verified images have all three files", not missing_verified, str(missing_verified))
    assets = [r[0] for r in db.execute("select asset_id from picture_assets")]
    missing_assets = [x for x in assets if not all((data / "media/picture-set" / kind / (x + ".jpg")).is_file() for kind in ("thumb", "preview", "original"))]
    check("all picture assets have three files", not missing_assets, f"{len(missing_assets)} missing e.g. {missing_assets[:2]}")

    # overview derived data, when present
    mgp, msp = data / "overview/material_groups.json", data / "overview/museum_stats.json"
    if mgp.is_file() and msp.is_file():
        mg = json.loads(mgp.read_text(encoding="utf8")); ms = json.loads(msp.read_text(encoding="utf8"))
        check("overview material_groups covers all IDs", set(mg) == {str(k) for k in by_id}, f"{len(mg)} entries")
        check("overview material_groups has no stale null", not any(v is None and by_id[int(k)]["材质"] for k, v in mg.items()), str(sum(v is None for v in mg.values())))
        check("overview groups use allowed labels", all(v is None or v in GROUPS for v in mg.values()), str(set(mg.values()) - set(GROUPS) - {None}))
        actual = defaultdict(Counter)
        for k, r in by_id.items():
            if mg.get(str(k)) is not None: actual[r["博物馆"]][mg[str(k)]] += 1
        st_errs = []
        if set(ms) != {r["博物馆"] for r in recs}: st_errs.append("museum keys differ")
        for m, sub in ((m, [r for r in recs if r["博物馆"] == m]) for m in ms):
            st = ms[m]
            if st.get("馆藏") != len(sub): st_errs.append(f"{m} 馆藏")
            for g in GROUPS:
                if st.get("分组", {}).get(g, 0) != actual[m].get(g, 0): st_errs.append(f"{m}/{g} {st.get('分组', {}).get(g)}!={actual[m].get(g,0)}")
        check("overview museum_stats matches recomputed groups", not st_errs, str(st_errs[:8]))
    else:
        warnings.append("data/overview files not present; overview check skipped")

    # report files that must agree with final records
    stats_p = cleaned / "统计.json"
    if stats_p.is_file():
        st = json.loads(stats_p.read_text(encoding="utf-8-sig"))
        want = {"有分类": sum(bool(r["分类"]) for r in recs), "有材质": sum(bool(r["材质"]) for r in recs), "有纹样候选": sum(bool(r["纹样"]) for r in recs)}
        got = {k: st.get(k) for k in want}
        check("cleaned/统计.json matches records", got == want, f"{got} != {want}")
    enriched_p = cleaned / "records_with_description_inference.jsonl"
    if enriched_p.is_file():
        enriched = load_jsonl(enriched_p)
        stale = sum(any(w.get(k) != v for k, v in by_id.get(w.get("Main_ID"), {}).items()) for w in enriched)
        check("description-inference view rebased on final records", len(enriched) == len(recs) and stale == 0, f"{len(enriched)} rows, {stale} stale base records")

    print(json.dumps({"data": str(data), "checks": len(checks), "passed": sum(checks.values()), "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
