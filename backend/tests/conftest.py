import json
import sqlite3

import pytest
from backend.app import main


@pytest.fixture(autouse=True)
def sample_database(monkeypatch, tmp_path):
    """Small isolated API fixture; the licensed runtime package is checked separately."""
    db_path = tmp_path / "fixture.sqlite"
    monkeypatch.setattr(main, "DB", db_path)
    monkeypatch.setattr(main, "DATA", tmp_path)
    with sqlite3.connect(db_path) as db:
        db.executescript("""
        CREATE TABLE objects(main_id TEXT PRIMARY KEY,source_object_id TEXT,source_id TEXT,
          museum_ref TEXT,name TEXT,material_raw TEXT,excel_row INTEGER,raw TEXT);
        CREATE TABLE images(image_id TEXT PRIMARY KEY,credit_line TEXT,rights_status TEXT);
        CREATE TABLE object_images(image_id TEXT,main_id TEXT,source_url TEXT,caption TEXT,match_status TEXT);
        CREATE TABLE metadata(manifest TEXT);
        """)
        for n in range(3):
            mid = str(n + 1)
            raw = {"Main_ID": n + 1, "年代": "1200", "分类_EN": "vase", "技法_EN": "glazed", "来源地": "China"}
            db.execute("INSERT INTO objects VALUES(?,?,?,?,?,?,?,?)",
                       (mid, mid, "museum", None, "sample", None, n + 2, json.dumps(raw)))
        db.execute("INSERT INTO metadata VALUES(?)", (json.dumps({"schema_version": 1, "objects": 3, "data_version": "test"}),))
        db.execute("INSERT INTO images VALUES(?,?,?)", ("sample", "test", "local_study"))
        db.execute("INSERT INTO object_images VALUES(?,?,?,?,?)", ("sample", "1", "", "", "verified"))
    for kind in ("thumb", "preview", "original"):
        folder = tmp_path / "media" / kind
        folder.mkdir(parents=True)
        (folder / "sample.jpg").write_bytes(b"test image response")
