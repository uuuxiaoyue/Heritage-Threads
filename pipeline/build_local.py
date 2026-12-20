"""本地简化版构建脚本。

从本地 Excel + pictures 文件夹 + V&A 样本图构建 SQLite 数据库。
跳过 SHA-256 版本校验，适合本地开发测试。
用法：在 shared-tools/ 目录运行：
  .venv/Scripts/python -X utf8 -m pipeline.build_local
"""
from collections import Counter
from contextlib import closing
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import tempfile

import pandas as pd
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"

# 数据源路径 —— 指向你本地的原始文件
EXCEL_PATH = Path(r"C:\Users\13161\Downloads\channel2_data\人文可视化创意赛数据\博物馆数据精选.xlsx")
PICTURES_DIR = Path(r"C:\Users\13161\Downloads\channel2_data\人文可视化创意赛数据\pictures")

# 输出路径
DB = DATA / "processed/heritage.sqlite"
MANIFEST = DATA / "manifests/dataset.json"
CASES = DATA / "research/cases.json"
DEMO_DIR = DATA / "research/demo"
MEDIA_DIR = DATA / "media"


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def identifier(value) -> str:
    if value is None:
        raise ValueError("缺失 ID")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def scan_pictures(pic_dir: Path) -> tuple[list[str], Counter]:
    """扫描图片文件夹，返回文件列表和按 ID 前缀的计数。"""
    files = [f.name for f in pic_dir.iterdir()
             if f.is_file() and f.suffix.lower() == ".jpg"]
    prefixes = Counter(Path(name).stem.split("_")[0] for name in files)
    return files, prefixes


def read_excel(path: Path) -> pd.DataFrame:
    """读取 Excel 第一张表，保留所有原始字段。"""
    df = pd.read_excel(path, sheet_name=0, dtype=object)
    # 去掉全空行
    df = df.dropna(how="all")
    return df


def process_image(src: Path, image_id: str):
    """生成三档尺寸图片：thumb(224), preview(1024), original."""
    # original
    orig_target = MEDIA_DIR / "original" / (image_id + ".jpg")
    shutil.copyfile(src, orig_target)

    # thumb
    thumb_target = MEDIA_DIR / "thumb" / (image_id + ".jpg")
    with Image.open(src) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((224, 224), Image.Resampling.LANCZOS)
        img.save(thumb_target, quality=91)

    # preview
    preview_target = MEDIA_DIR / "preview" / (image_id + ".jpg")
    with Image.open(src) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        img.save(preview_target, quality=91)

    # 验证
    for p in (thumb_target, preview_target, orig_target):
        with Image.open(p) as img:
            img.verify()


def build_database(df: pd.DataFrame, pic_files: list[str], pic_counts: Counter):
    """构建 SQLite 数据库。"""
    info = {
        "data_version": "local-build",
        "schema_version": 1,
        "importer": "pipeline.build_local",
        "objects": len(df),
        "fields": len(df.columns),
        "sources": df["博物馆"].nunique() if "博物馆" in df.columns else 0,
        "archive_jpg": len(pic_files),
        "archive_ambiguous": sum(n for n in pic_counts.values() if n > 1),
        "archive_pending": sum(n == 1 for n in pic_counts.values()),
        "demo_verified": 0,
    }

    with tempfile.TemporaryDirectory(dir=DB.parent) as folder:
        temp_db = Path(folder) / DB.name
        with closing(sqlite3.connect(temp_db)) as db:
            db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE objects(
                main_id TEXT PRIMARY KEY NOT NULL,
                source_object_id TEXT NOT NULL,
                source_id TEXT NOT NULL,
                museum_ref TEXT,
                name TEXT,
                material_raw TEXT,
                excel_row INTEGER UNIQUE,
                raw TEXT NOT NULL
            );
            CREATE TABLE images(
                image_id TEXT PRIMARY KEY,
                original_filename TEXT,
                origin TEXT,
                source_object_id TEXT,
                match_status TEXT,
                checksum TEXT,
                credit_line TEXT,
                rights_status TEXT
            );
            CREATE TABLE object_images(
                image_id TEXT REFERENCES images,
                main_id TEXT REFERENCES objects,
                evidence TEXT,
                reviewer TEXT,
                source_url TEXT,
                caption TEXT,
                PRIMARY KEY(image_id, main_id)
            );
            CREATE TABLE metadata(manifest TEXT);
            """)

            # 插入器物记录
            for excel_row_idx, (idx, row) in enumerate(df.iterrows()):
                raw_dict = {col: (None if pd.isna(row[col]) else row[col]) for col in df.columns}
                raw_json = json.dumps(raw_dict, ensure_ascii=False, allow_nan=False, default=str)
                main_id = identifier(raw_dict.get("Main_ID"))
                source_obj_id = identifier(raw_dict.get("ID"))
                source_id = raw_dict.get("博物馆", "") or ""
                museum_ref = raw_dict.get("博物馆索引号") or raw_dict.get("馆藏号") or None
                name = raw_dict.get("藏品名称_ZN") or raw_dict.get("名称_ZN") or None
                material_raw = raw_dict.get("材质_EN") or None

                db.execute(
                    "INSERT INTO objects VALUES(?,?,?,?,?,?,?,?)",
                    (main_id, source_obj_id, source_id, museum_ref, name,
                     material_raw, excel_row_idx, raw_json)
                )

            # 插入图片索引（来自 pictures 文件夹）
            for filename in pic_files:
                sid = Path(filename).stem.split("_")[0]
                key = "pic-" + hashlib.sha256(filename.encode()).hexdigest()[:24]
                status = "ambiguous" if pic_counts[sid] > 1 else "pending"
                db.execute(
                    "INSERT INTO images VALUES(?,?,?,?,?,NULL,NULL,'unknown')",
                    (key, filename, "channel2_pictures", sid, status)
                )

            # 处理 V&A 验证样本
            demo_count = 0
            if CASES.is_file() and DEMO_DIR.is_dir():
                cases = json.loads(CASES.read_text("utf8"))
                for case in cases:
                    mid = case["main_id"]
                    # 查找对应的器物
                    obj_row = db.execute(
                        "SELECT source_object_id, source_id, museum_ref FROM objects WHERE main_id=?",
                        (mid,)
                    ).fetchone()
                    if not obj_row:
                        print(f"  警告: 案例 {mid} 不在数据中，跳过")
                        continue

                    src_obj_id, src_id, mus_ref = obj_row
                    img_file = case["image_file"]
                    src_path = DEMO_DIR / img_file
                    if not src_path.is_file():
                        print(f"  警告: 样本图 {img_file} 不存在，跳过")
                        continue

                    checksum = digest(src_path)
                    image_id = "va-" + checksum[:20]
                    process_image(src_path, image_id)

                    db.execute(
                        "INSERT INTO images VALUES(?,?,?,?,?,?,?,?)",
                        (image_id, img_file, "demo@local", src_obj_id, "verified",
                         checksum, "© Victoria and Albert Museum, London", "local_study")
                    )
                    db.execute(
                        "INSERT INTO object_images VALUES(?,?,?,?,?,?)",
                        (image_id, mid, "SOURCES.md + Excel 馆藏索引 + 图像目视比对",
                         "local-build", case["source_url"], case.get("n", ""))
                    )
                    demo_count += 1

            info["demo_verified"] = demo_count

            # 写入元数据
            db.execute("INSERT INTO metadata VALUES(?)",
                       (json.dumps(info, ensure_ascii=False, indent=2),))
            db.commit()

        # 替换正式数据库
        temp_db.replace(DB)

    return info


def check_database(info: dict) -> bool:
    """校验数据库完整性。"""
    try:
        with closing(sqlite3.connect(DB.as_uri() + "?mode=ro", uri=True)) as db:
            # 完整性检查
            result = db.execute("PRAGMA integrity_check").fetchone()
            if result != ("ok",):
                print(f"  数据库损坏: {result}")
                return False

            # 元数据
            manifest_row = db.execute("SELECT manifest FROM metadata").fetchone()
            if not manifest_row:
                print("  缺少 metadata")
                return False

            # 器物数量
            obj_count = db.execute("SELECT count(*) FROM objects").fetchone()[0]
            print(f"  器物记录: {obj_count} 条 (预期 {info['objects']})")

            # 图片数量
            img_count = db.execute("SELECT count(*) FROM images").fetchone()[0]
            print(f"  图片索引: {img_count} 张")

            # 验证图
            verified = db.execute(
                "SELECT count(*) FROM images WHERE match_status='verified'"
            ).fetchone()[0]
            print(f"  已验证图片: {verified} 张")

            return True
    except Exception as e:
        print(f"  校验失败: {e}")
        return False


def main():
    print("=" * 50)
    print("Heritage Threads - 本地数据构建")
    print("=" * 50)

    # 检查输入
    if not EXCEL_PATH.is_file():
        raise FileNotFoundError(f"找不到 Excel 文件: {EXCEL_PATH}")
    if not PICTURES_DIR.is_dir():
        raise FileNotFoundError(f"找不到图片文件夹: {PICTURES_DIR}")

    print(f"\n[1/5] 读取 Excel: {EXCEL_PATH.name}")
    df = read_excel(EXCEL_PATH)
    print(f"  {len(df)} 条记录，{len(df.columns)} 个字段")
    print(f"  来源: {df['博物馆'].nunique() if '博物馆' in df.columns else 'N/A'} 个")

    print(f"\n[2/5] 扫描图片: {PICTURES_DIR.name}/")
    pic_files, pic_counts = scan_pictures(PICTURES_DIR)
    print(f"  {len(pic_files)} 张图片，{len(pic_counts)} 个唯一 ID 前缀")
    print(f"  多图 ID: {sum(1 for n in pic_counts.values() if n > 1)} 个")

    print(f"\n[3/5] 构建 SQLite 数据库...")
    DB.parent.mkdir(parents=True, exist_ok=True)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    for sub in ("thumb", "preview", "original"):
        (MEDIA_DIR / sub).mkdir(exist_ok=True)

    info = build_database(df, pic_files, pic_counts)
    print(f"  数据库已生成: {DB}")
    print(f"  已验证样本: {info['demo_verified']} 件")

    print(f"\n[4/5] 校验数据库...")
    ok = check_database(info)
    if not ok:
        raise RuntimeError("数据库校验失败")

    print(f"\n[5/5] 写出版本清单...")
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", "utf8")
    print(f"  {MANIFEST}")

    print(f"\n{'=' * 50}")
    print("构建完成！")
    print(f"  器物: {info['objects']} 件")
    print(f"  图片索引: {info['archive_jpg']} 张")
    print(f"  已验证样本: {info['demo_verified']} 件")
    print(f"{'=' * 50}")


if __name__ == "__main__":
    main()
