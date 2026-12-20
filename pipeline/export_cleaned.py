"""Export complete cleaned records as JSON arrays, including the selected sample."""
import csv
import json
from pathlib import Path
import sqlite3

DATA = Path(__file__).resolve().parents[1] / "data"


def main():
    cleaned = DATA / "cleaned"
    records = [json.loads(line) for line in (cleaned / "records.jsonl").read_text("utf8").splitlines() if line]
    lookup = {str(r["Main_ID"]): r for r in records}
    if len(lookup) != len(records):
        raise ValueError("Main_ID 重复")
    sample = DATA / "sample"
    selected = json.loads((sample / "records.json").read_text("utf8"))
    subset = [lookup[str(r["Main_ID"])] for r in selected]
    def write_json(path, value):
        path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    write_json(cleaned / "records.json", records)
    write_json(sample / "data.json", subset)
    write_json(sample / "records.json", subset)
    with (sample / "records.jsonl").open("w",encoding="utf8") as stream:
        for record in subset:
            stream.write(json.dumps(record,ensure_ascii=False)+"\n")
    with (sample / "records.csv").open("w",encoding="utf-8-sig",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=list(records[0]))
        writer.writeheader()
        for record in subset:
            writer.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v for k,v in record.items()})
    stats_path = sample / "统计.json"
    stats=json.loads(stats_path.read_text("utf8"))
    stats.update({"总数":len(subset),"有纹样":sum(bool(r["纹样"]) for r in subset),
                  "有年代区间":sum(r["起始年"] is not None for r in subset),
                  "有来源地":sum(any(p["地点"] != "未知" for p in r["来源地"]) for r in subset)})
    write_json(stats_path,stats)
    database = DATA / "processed/heritage.sqlite"
    if database.is_file():
        with sqlite3.connect(database.as_uri()+"?mode=ro", uri=True) as db:
            exists = db.execute("SELECT 1 FROM sqlite_master WHERE name='picture_candidates'").fetchone()
            if exists:
                links = {}
                for row in subset:
                    mid = str(row["Main_ID"])
                    links[mid] = [
                        {"filename":filename,"asset_id":asset,"status":status,
                         "thumb":f"/api/v1/picture-assets/{asset}/thumb",
                         "preview":f"/api/v1/picture-assets/{asset}/preview"}
                        for filename,asset,status in db.execute(
                            """SELECT f.filename,f.asset_id,f.status FROM picture_candidates c
                            JOIN picture_files f USING(filename) WHERE c.main_id=? ORDER BY f.filename""",(mid,))
                    ]
                write_json(sample / "picture-candidates.json",links)
                stats["有图片候选"] = sum(bool(v) for v in links.values())
                write_json(stats_path,stats)
    print(f"完整记录 {len(records)} 条，样本 {len(subset)} 条")


if __name__ == "__main__":
    main()
