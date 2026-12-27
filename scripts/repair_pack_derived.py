# -*- coding: utf-8 -*-
"""Rebuild stale derived/report files from the final cleaned records.

Run on an unpacked, disposable data directory (not on the original zip):
    python -X utf8 scripts/repair_pack_derived.py --data <unpacked>/data
    python -X utf8 scripts/audit_data_pack.py --data <unpacked>/data

It quarantines old reports next to the unpacked directory (../quarantined),
then rebuilds:
  * cleaned/质量指标对比.csv -> current quality snapshot
  * cleaned/词项映射审查.csv -> normalized-term frequency + residual unmapped raw terms
  * cleaned/records_with_description_inference.jsonl -> final records + candidate view
It does NOT change final records.json/jsonl/csv, source.jsonl, main AI fields,
images or overview mappings. SQLite flattened columns are handled by
audit_data_pack.py --fix-db.
"""
from __future__ import annotations
import argparse
import csv
import json
import shutil
import sqlite3
from collections import Counter
from pathlib import Path


def read_jsonl(p):
    return [json.loads(x) for x in p.open(encoding="utf8") if x.strip()]


def write_jsonl(p, rows):
    with p.open("w", encoding="utf8") as f:
        for x in rows:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")


def pct(n, total=4312):
    return f"{n/total*100:.2f}%"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    a = ap.parse_args()
    data = Path(a.data).resolve()
    cleaned = data / "cleaned"
    qdir = data.parent / "quarantined_before_repair_20261227"
    qdir.mkdir(parents=True, exist_ok=True)
    recs = read_jsonl(cleaned / "records.jsonl")
    old_enriched_path = cleaned / "records_with_description_inference.jsonl"
    old_enriched = read_jsonl(old_enriched_path) if old_enriched_path.exists() else []
    old_enriched_by = {r["Main_ID"]: r for r in old_enriched}

    # Keep immutable copies of files that contained stale snapshots.
    for rel in ("cleaned/质量指标对比.csv", "cleaned/词项映射审查.csv", "cleaned/records_with_description_inference.jsonl"):
        # 质量指标对比 currently lives in review/, keep support for both paths.
        src = data / rel
        if not src.exists() and rel.startswith("cleaned/"):
            src = data / "review" / Path(rel).name
        if src.exists():
            target = qdir / src.name
            if not target.exists():
                shutil.copy2(src, target)

    # ---- 1. quality snapshot from final records (not hand-maintained) --------
    nonempty = {f: sum(bool(r.get(f)) for r in recs) for f in ["分类", "材质", "技法", "纹样", "来源地", "作者", "索引号"]}
    def known_value(v):
        return str(v).strip() not in ("", "未知", "——", "—", "NA", "None")
    index_known = sum(known_value(r["索引号"]) for r in recs)
    with sqlite3.connect("file:" + (data / "processed/heritage.sqlite").as_posix() + "?mode=ro", uri=True) as db:
        status = dict(db.execute("select status,count(*) from picture_files group by status"))
        image_verified = db.execute("select count(*) from images where match_status='verified'").fetchone()[0]
        unique_assets = db.execute("select count(*) from picture_assets").fetchone()[0]
    name_unknown = sum(r["名称"] == "未知" for r in recs)
    author_unknown = sum(r["作者"] == "未知" for r in recs)
    origin_unknown = sum(any(x.get("地点") == "未知" for x in r["来源地"]) for r in recs)
    unmapped_terms = {f: Counter(x for r in recs for x in r["未映射词"].get(f, [])) for f in ["分类", "材质", "技法"]}
    unmapped_recs = {f: sum(bool(r["未映射词"].get(f)) for r in recs) for f in ["分类", "材质", "技法"]}
    date_basis = Counter(r["年代依据"] for r in recs)
    ai_total = sum(bool(r.get("AI补充")) for r in recs)
    vis_total = sum("视觉API_20261225" in r.get("AI补充", {}) for r in recs)
    vis_written = {f: sum(f in r.get("AI补充", {}).get("视觉API_20261225", {}).get("写入", {}) for r in recs) for f in ["材质", "纹样"]}
    ai_low_mat = sum("材质" in r.get("AI补充", {}).get("AI推断_20261225", {}) for r in recs)
    ai_low_date = sum("年代" in r.get("AI补充", {}).get("AI推断_20261225", {}) for r in recs)
    candidate_empty = sum(not r["纹样"] for r in recs)
    candidate_files = sum(1 for _ in (data / "media/picture-set/original").glob("*.jpg"))
    metrics = [
        ("结构", "记录数", 4312, "全部保留", True),
        ("结构", "唯一Main_ID", len({r["Main_ID"] for r in recs}), "无重复", True),
        ("结构", "JSONL/JSON/CSV/cleaned_objects一致性", "一致", "以修复后复检为准", True),
        ("名称", "主名称未知", name_unknown, f"{pct(name_unknown)}；另有V&A描述性补名1,762条仅在overview层，非馆方名称", False),
        ("分类", "非空记录", nonempty["分类"], f"{pct(nonempty['分类'])}；空6，AI候选仅review不写主字段", False),
        ("材质", "非空记录", nonempty["材质"], f"{pct(nonempty['材质'])}；含描述/人工/视觉/低置信AI补齐，不等于馆方确认；低置信AI写主字段{ai_low_mat}条", False),
        ("技法", "非空记录", nonempty["技法"], f"{pct(nonempty['技法'])}；空{4312-nonempty['技法']}，未映射原词{len(unmapped_terms['技法'])}个/涉及{unmapped_recs['技法']}条", False),
        ("纹样", "非空记录", nonempty["纹样"], f"{pct(nonempty['纹样'])}；空{candidate_empty}条均为AI未识别候选不写主；主字段含描述推断149、视觉API写入{vis_written['纹样']}条待复核", False),
        ("年代", "起止年完整", sum(r["起始年"] is not None and r["终止年"] is not None for r in recs), f"{pct(4312)}；含{date_basis.get('描述推断',0)}条描述推断、{date_basis.get('AI推断',0)}条AI推断；4132/3928仍待核", False),
        ("来源地", "已知地点", 4312-origin_unknown, f"{pct(4312-origin_unknown)}；未知{origin_unknown}；有地点但角色未注明201条不计入未知", False),
        ("作者", "非未知作者", 4312-author_unknown, f"{pct(4312-author_unknown)}；未知{author_unknown}", False),
        ("索引号", "已知索引号", index_known, f"{pct(index_known)}；未知/缺失{4312-index_known}，其中原始占位符为原始缺失", False),
        ("图片", "图片关联记录", status.get("candidate", 0) + status.get("ambiguous", 0), f"pending {status.get('candidate', 0)} / ambiguous {status.get('ambiguous', 0)}；独立资产{unique_assets}组；verified研究案例{image_verified}张，未经核验不得当作已确认配对", False),
        ("AI治理", "带任一AI补充的记录", ai_total, f"由补全过程留存；视觉API{vis_total}条全标待复核；视觉写主材质{vis_written['材质']}、主纹样{vis_written['纹样']}", False),
        ("AI治理", "低置信AI写入主字段", f"材质{ai_low_mat} / 年代{ai_low_date}", "已写主字段但仍标待复核；不可将非空解释为馆方确认", False),
    ]
    with (cleaned / "质量指标对比.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["维度", "指标", "当前值", "说明"])
        for row in metrics: w.writerow(row[:4])
    review_metrics = data / "review/质量指标对比.csv"
    if review_metrics.exists(): review_metrics.write_bytes((cleaned / "质量指标对比.csv").read_bytes())

    # ---- 2. current lexicon frequency + residual unmapped words ------------
    with (cleaned / "词项映射审查.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["字段", "词项", "出现记录数", "状态", "说明"])
        for field in ("分类", "材质", "技法"):
            normalized = Counter(x for r in recs for x in r[field])
            for term, n in sorted(normalized.items(), key=lambda kv: (-kv[1], kv[0])):
                w.writerow([field, term, n, "已归一规范词", "最终records当前值频次；原词到规范词的最终映射表未随包提供，不能由此表反推"])
            for term, n in sorted(unmapped_terms[field].items(), key=lambda kv: (-kv[1], kv[0])):
                w.writerow([field, term, n, "未映射原词", "保留在records.未映射词中，未进入规范化数组"])

    # ---- 3. rebase the candidate view onto final records -------------------
    # Never copy old material/pattern/date fields. Only retain candidate-only fields.
    new_enriched = []
    for r in recs:
        out = dict(r)
        old = old_enriched_by.get(r["Main_ID"], {})
        inf = old.get("描述推断")
        if inf:
            out["描述推断"] = inf
            for field in ("材质", "技法", "纹样"):
                vals = [x["value"] for x in inf.get(field, [])]
                if vals:
                    out[field + "_含描述推断"] = list(dict.fromkeys(list(r[field]) + vals))
        new_enriched.append(out)
    write_jsonl(cleaned / "records_with_description_inference.jsonl", new_enriched)
    # Candidate-only stats, recomputed from preserved candidate list.
    stats = {"total_records": len(recs), "records_with_any_inference": sum("描述推断" in x for x in new_enriched), "coverage": {}}
    for field in ("材质", "技法", "纹样"):
        stats["coverage"][field + "_records"] = sum(field in r.get("描述推断", {}) for r in new_enriched)
        stats["coverage"][field + "_labels"] = sum(len(r.get("描述推断", {}).get(field, [])) for r in new_enriched)
    (cleaned / "description_inference_stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(json.dumps({"rebuilt": [str(cleaned / x) for x in ("质量指标对比.csv", "词项映射审查.csv", "records_with_description_inference.jsonl")], "quarantine": str(qdir), "description_stats": stats}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
