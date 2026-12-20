"""Add cleaned records and image candidates to a copy of the local catalog."""
import argparse
from collections import Counter
from contextlib import closing
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import tempfile

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
DB = DATA / "processed/heritage.sqlite"
MEDIA = DATA / "media/picture-set"


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def variants(path, asset):
    targets = {kind: MEDIA / kind / (asset + ".jpg") for kind in ("original", "thumb", "preview")}
    for target in targets.values():
        target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(path) as original:
        if all(target.exists() for target in targets.values()):
            width, height = original.size
            if original.getexif().get(274) in (5, 6, 7, 8):
                width, height = height, width
            return width, height
        image = ImageOps.exif_transpose(original).convert("RGB")
        width, height = image.size
        for kind, limit in (("thumb", 224), ("preview", 1024)):
            if not targets[kind].exists():
                resized = image.copy()
                resized.thumbnail((limit, limit), Image.Resampling.LANCZOS)
                resized.save(targets[kind], quality=90)
    if not targets["original"].exists():
        shutil.copyfile(path, targets["original"])
    return width, height


def enrich(pictures):
    records = [json.loads(line) for line in (DATA / "cleaned/records.jsonl").open(encoding="utf8") if line.strip()]
    ids = [str(r["Main_ID"]) for r in records]
    if len(set(ids)) != len(ids):
        raise ValueError("清洗记录 Main_ID 重复")
    files = sorted(p for p in pictures.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg"))
    if not files:
        raise ValueError("未找到图片")
    if not DB.is_file():
        raise FileNotFoundError(DB)
    backup = ROOT / ".local/heritage-before-enrichment.sqlite"
    backup.parent.mkdir(exist_ok=True)
    if not backup.exists():
        with closing(sqlite3.connect(DB)) as source, closing(sqlite3.connect(backup)) as dest:
            source.backup(dest)
    with tempfile.TemporaryDirectory(dir=DB.parent) as temp:
        staged = Path(temp) / DB.name
        with closing(sqlite3.connect(DB)) as source, closing(sqlite3.connect(staged)) as dest:
            source.backup(dest)
        with closing(sqlite3.connect(staged)) as db:
            db.execute("PRAGMA foreign_keys=ON")
            db.executescript("""
            CREATE TABLE IF NOT EXISTS cleaned_objects(
              main_id TEXT PRIMARY KEY REFERENCES objects(main_id), record_json TEXT NOT NULL,
              version TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS picture_assets(
              asset_id TEXT PRIMARY KEY, sha256 TEXT UNIQUE NOT NULL, width INTEGER, height INTEGER);
            CREATE TABLE IF NOT EXISTS picture_files(
              filename TEXT PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES picture_assets(asset_id),
              source_object_id TEXT, status TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS picture_candidates(
              filename TEXT REFERENCES picture_files(filename), main_id TEXT REFERENCES objects(main_id),
              evidence TEXT NOT NULL, PRIMARY KEY(filename,main_id));
            CREATE INDEX IF NOT EXISTS picture_candidates_main_id ON picture_candidates(main_id);
            """)
            objects = dict(db.execute("SELECT main_id,source_object_id FROM objects"))
            if set(ids) != set(objects):
                raise ValueError("清洗记录与数据库 Main_ID 不一致")
            db.execute("DELETE FROM picture_candidates")
            db.execute("DELETE FROM picture_files")
            db.execute("DELETE FROM picture_assets")
            db.execute("DELETE FROM cleaned_objects")
            db.executemany("INSERT INTO cleaned_objects VALUES(?,?,?)",
                [(str(r["Main_ID"]),json.dumps(r,ensure_ascii=False),"candidate-v1") for r in records])
            by_source = {}
            for mid, sid in objects.items():
                by_source.setdefault(sid, []).append(mid)
            counts = Counter(p.stem.split("_")[0] for p in files)
            stats = Counter()
            manifest = []
            for path in files:
                sha = digest(path)
                asset = sha
                width, height = variants(path, asset)
                db.execute("INSERT OR IGNORE INTO picture_assets VALUES(?,?,?,?)", (asset,sha,width,height))
                sid = path.stem.split("_")[0]
                matches = by_source.get(sid, [])
                status = "candidate" if len(matches) == counts[sid] == 1 else "ambiguous" if matches else "unmatched"
                db.execute("INSERT INTO picture_files VALUES(?,?,?,?)",(path.name,asset,sid,status))
                for mid in matches:
                    db.execute("INSERT INTO picture_candidates VALUES(?,?,?)",
                               (path.name,mid,"文件名普通 ID 匹配，未经图像核验"))
                stats[status] += 1
                manifest.append(dict(filename=path.name,asset_id=asset,source_object_id=sid,
                                     status=status,candidate_main_ids=matches,width=width,height=height))
            db.commit()
            if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("数据库检查失败")
        # SQLite backup writes the destination transactionally and works with
        # Windows readers that keep the database file open.
        with closing(sqlite3.connect(staged)) as source, closing(sqlite3.connect(DB, timeout=60)) as dest:
            source.backup(dest)
    out = DATA / "processed"
    with (out / "picture-manifest.jsonl").open("w",encoding="utf8") as f:
        for row in manifest:
            f.write(json.dumps(row,ensure_ascii=False)+"\n")
    print(json.dumps({"清洗记录":len(records),"图片文件":len(files),"图片状态":dict(stats)},ensure_ascii=False))


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--pictures",type=Path,required=True)
    enrich(parser.parse_args().pictures)
