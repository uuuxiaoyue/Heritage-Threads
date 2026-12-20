"""Run from repository root with python -m pipeline.build [--check]."""
import argparse
from collections import Counter
from contextlib import closing
import json
from pathlib import Path
import shutil
import sqlite3
import tempfile

from PIL import Image, ImageOps
import rarfile

from pipeline.inspection.inspect_quality import ROOT, SOURCE, digest, read_source

DATA = ROOT / "data"
ARCHIVE = DATA / "raw/channel2_data.rar"
DB = DATA / "processed/heritage.sqlite"
MANIFEST = DATA / "manifests/dataset.json"
CASES = DATA / "research/cases.json"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


def identifier(value):
    require(value is not None and str(value).strip(), "缺失 ID")
    return str(int(value) if isinstance(value, float) and value.is_integer() else value)


def inventory():
    with rarfile.RarFile(ARCHIVE) as archive:
        files = [r.filename for r in archive.infolist() if r.filename.lower().endswith(".jpg")]
    prefixes = Counter(Path(name).stem.split("_")[0] for name in files)
    require(len(files) == 4312 and len(prefixes) == 4266, "RAR 条目异常")
    return files, prefixes


def media(case):
    file = DATA / "research/demo" / case["image_file"]
    checksum = digest(file)
    require(checksum == case["sha256"], "样本文件已变化")
    image_id = "va-" + checksum[:20]
    for variant, size in (("thumb", 224), ("preview", 1024), ("original", None)):
        target = DATA / "media" / variant / (image_id + ".jpg")
        target.parent.mkdir(exist_ok=True, parents=True)
        if size:
            with Image.open(file) as src:
                img = ImageOps.exif_transpose(src).convert("RGB")
                img.thumbnail((size, size), Image.Resampling.LANCZOS)
                img.save(target, quality=91)
        else:
            shutil.copyfile(file, target)
        with Image.open(target) as img:
            img.verify()
    return image_id


def build(db):
    hashes = dict(excel=digest(SOURCE), rar=digest(ARCHIVE), samples=digest(CASES))
    require(hashes["excel"] == "62daa1eee623a89d95775eade283318dfe11cf6e551eceac5931efbff39fde80"
            and hashes["rar"] == "5f4159c0fb624da681e75fec81b9dff2886ac0f89384a281196f34415eaf243e", "原始文件版本不符")
    files, counts = inventory()
    frame, sheets, _ = read_source(SOURCE)
    require(frame.shape == (4312, 28) and frame["博物馆"].nunique() == 8, "数据基线不符")
    require(Counter(map(identifier, frame["ID"])) == counts, "普通 ID 数量异常")
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE objects(main_id TEXT PRIMARY KEY NOT NULL,source_object_id TEXT NOT NULL,
        source_id TEXT NOT NULL,museum_ref TEXT,name TEXT,material_raw TEXT,
        excel_row INTEGER UNIQUE,raw TEXT NOT NULL);
    CREATE TABLE images(image_id TEXT PRIMARY KEY, original_filename TEXT, origin TEXT,
        source_object_id TEXT,match_status TEXT,checksum TEXT,credit_line TEXT,rights_status TEXT);
    CREATE TABLE object_images(image_id TEXT REFERENCES images,main_id TEXT REFERENCES objects,
        evidence TEXT,reviewer TEXT,source_url TEXT,caption TEXT,PRIMARY KEY(image_id,main_id));
    CREATE TABLE metadata(manifest TEXT);
    """)
    for row, values in zip(frame.index, frame.itertuples(index=False, name=None)):
        raw = dict(zip(frame.columns, values))
        db.execute("INSERT INTO objects VALUES(?,?,?,?,?,?,?,?)", (
            identifier(raw["Main_ID"]),identifier(raw["ID"]),raw["博物馆"],raw["博物馆索引号"],
            raw["藏品名称_ZN"],raw["材质_EN"],int(row),encode(raw)))
    for path in files:
        sid = Path(path).stem.split("_")[0]
        import hashlib
        key = "rar-" + hashlib.sha256(path.encode()).hexdigest()[:24]
        db.execute("INSERT INTO images VALUES(?,?,?,?,?,NULL,NULL,'unknown')",
                   (key,Path(path).name,path,sid,"ambiguous" if counts[sid]>1 else "pending"))
    cases = json.loads(CASES.read_text("utf8"))
    for case in cases:
        mid = case["main_id"]
        sid, source, ref = db.execute("SELECT source_object_id,source_id,museum_ref FROM objects WHERE main_id=?", (mid,)).fetchone()
        require(source == "the V&A" and ref == case["museum_ref"] == "O"+Path(case["image_file"]).stem, "馆藏号不符")
        image_id = media(case)
        db.execute("INSERT INTO images VALUES(?,?,?,?,?,?,?,?)",
                   (image_id,case["image_file"],"demo@1b51464",sid,"verified",case["sha256"],
                    "© Victoria and Albert Museum, London","local_study"))
        db.execute("INSERT INTO object_images VALUES(?,?,?,?,?,?)",
                   (image_id,mid,"SOURCES.md + Excel 馆藏索引 + 图像目视比对","Codex",case["source_url"],case["n"]))
    info = dict(data_version="raw-v1-"+hashes["samples"][:10],schema_version=1, importer="pipeline.build v1",
                sha256=hashes, sheet=sheets[0],objects=4312,fields=28,sources=8,
                archive_jpg=len(files),archive_verified=0,archive_ambiguous=sum(n for n in counts.values() if n>1),
                archive_pending=sum(n==1 for n in counts.values()),demo_verified=len(cases))
    db.execute("INSERT INTO metadata VALUES(?)",(encode(info),))
    db.commit()
    return info


def check(path, info):
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro",uri=True)) as db:
        require(db.execute("PRAGMA integrity_check").fetchone()==("ok",),"SQLite 损坏")
        require(json.loads(db.execute("SELECT manifest FROM metadata").fetchone()[0])==info,"版本异常")
        rows = db.execute("SELECT main_id,raw FROM objects").fetchall()
        decoded = [(mid,json.loads(raw)) for mid,raw in rows]
        columns = set().union(*(raw.keys() for _,raw in decoded))
        require(len(rows)==info["objects"] and len(columns)==info.get("fields", 28)
                and all(identifier(raw["Main_ID"])==mid for mid,raw in decoded),"身份异常")
        expected_images = info.get("images_total")
        if expected_images is None:
            expected_images = info["archive_jpg"] + info["demo_verified"]
        require(db.execute("SELECT count(*) FROM images").fetchone()[0]==expected_images,"图片数量异常")
        for key, checksum in db.execute("SELECT image_id,checksum FROM images WHERE match_status='verified'"):
            for kind in ("original","thumb","preview"):
                file = DATA/"media"/kind/(key+".jpg")
                with Image.open(file) as img:
                    img.verify()
                if kind=="original":
                    require(digest(file)==checksum,"图片校验失败")
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='cleaned_objects'").fetchone():
            require(db.execute("SELECT count(*) FROM cleaned_objects").fetchone()[0] == len(rows),
                    "清洗记录数量异常")
            require(not db.execute("PRAGMA foreign_key_check").fetchall(),"关联记录异常")
            for (asset,) in db.execute("SELECT asset_id FROM picture_assets"):
                require(all((DATA/"media/picture-set"/kind/(asset+".jpg")).is_file()
                            for kind in ("original","thumb","preview")),"图片版本缺失")
    print(encode(info))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true")
    if parser.parse_args().check:
        check(DB,json.loads(MANIFEST.read_text("utf8")))
    else:
        DB.parent.mkdir(exist_ok=True)
        MANIFEST.parent.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=DB.parent) as folder:
            temp = Path(folder)/DB.name
            with closing(sqlite3.connect(temp)) as db:
                result = build(db)
            check(temp,result)
            temp.replace(DB)
            MANIFEST.write_text(json.dumps(result,indent=2)+"\n","utf8")
