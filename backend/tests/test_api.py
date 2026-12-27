import json
from fastapi.testclient import TestClient
from backend.app import main

client = TestClient(main.app)


def test_data():
    state = client.get("/api/v1/health").json()
    assert state["ready"] and state["mapped"] == state["available"]
    catalog = client.get("/api/v1/objects").json()
    items = catalog["items"]
    assert len(items) == len({x["main_id"] for x in items}) == catalog["total"] == state["objects"]
    assert all(isinstance(x["main_id"],str) for x in items)
    for item in items[:20]:
        assert all(key in item for key in ("date_raw", "category_raw", "technique_raw", "location_raw"))
    # Check one available image across variants without tying the suite to a count.
    for item in [x for x in items if x["thumb"]][:1]:
        if item["thumb"]:
            obj=client.get("/api/v1/objects/"+item["main_id"]).json()
            assert str(obj["raw"]["Main_ID"])==obj["main_id"]
            for v in ("thumb","preview","original"):
                assert client.get(item["thumb"].replace("/thumb","/"+v)).headers["content-type"]=="image/jpeg"


def test_errors(monkeypatch,tmp_path):
    for path in ("objects/missing","images/bad/thumb","images/%2e%2e%2fsecret/preview","unknown"):
        assert client.get("/api/v1/"+path).status_code==404
    assert client.get("/api/v1/images/bad/invalid").status_code==422
    monkeypatch.setattr(main,"DB",tmp_path/"missing.sqlite")
    assert client.get("/api/v1/health").status_code==503
    assert client.get("/api/v1/objects").status_code==503
    assert not main.DB.exists()


def test_cleaned_and_candidate_endpoints():
    import sqlite3
    with sqlite3.connect(main.DB) as db:
        db.executescript("""
        CREATE TABLE cleaned_objects(main_id TEXT,record_json TEXT);
        CREATE TABLE picture_assets(asset_id TEXT);
        CREATE TABLE picture_files(filename TEXT,asset_id TEXT,status TEXT);
        CREATE TABLE picture_candidates(filename TEXT,main_id TEXT,evidence TEXT);
        """)
        db.execute("INSERT INTO cleaned_objects VALUES(?,?)", ("1", json.dumps({"Main_ID": 1, "博物馆": "甲馆", "分类": ["陶瓷"], "材质": ["瓷", "釉"], "技法": ["施釉"], "纹样": ["花卉"], "纹样证据字段": {"花卉": ["AAT", "英文描述"]}, "起始年": 1200, "终止年": 1250, "年代依据": "原表起止年"}, ensure_ascii=False)))
        db.execute("INSERT INTO cleaned_objects VALUES(?,?)", ("2", json.dumps({"Main_ID": 2, "博物馆": "乙馆", "分类": [], "材质": ["纸"], "技法": [], "纹样": ["鸟纹"], "纹样证据字段": {"鸟纹": ["Metadata", "描述推断", "视觉API"]}, "起始年": None, "终止年": None, "年代依据": "未知"}, ensure_ascii=False)))
        db.execute("INSERT INTO picture_assets VALUES(?)", ("test-asset",))
        db.execute("INSERT INTO picture_files VALUES(?,?,?)", ("1.jpg","test-asset","candidate"))
        db.execute("INSERT INTO picture_candidates VALUES(?,?,?)", ("1.jpg","1","编号候选"))
    folder = main.DATA / "media/picture-set/thumb"
    folder.mkdir(parents=True)
    (folder / "test-asset.jpg").write_bytes(b"fixture")
    assert client.get("/api/v1/cleaned").json()[0]["纹样"] == ["花卉"]
    candidates = client.get("/api/v1/objects/1/candidates").json()
    assert candidates[0]["status"] == "candidate"
    assert client.get(candidates[0]["thumb"]).status_code == 200
    page = client.get("/api/v1/collection", params={"limit": 1}).json()
    assert page["total"] == 2 and len(page["items"]) == 1
    assert page["items"][0]["候选缩略图"] is not None
    assert client.get("/api/v1/collection", params={"offset": 1, "limit": 1}).json()["items"][0]["Main_ID"] == 2
    assert client.get("/api/v1/collection", params={"museum": "甲馆", "motif": "花卉", "start": 1220, "end": 1300}).json()["total"] == 1
    assert client.get("/api/v1/collection", params={"q": "鸟纹"}).json()["total"] == 1
    assert client.get("/api/v1/collection", params={"limit": 201}).status_code == 422
    assert client.get("/api/v1/collection", params={"start": 1300, "end": 1200}).status_code == 422
    facets = client.get("/api/v1/collection/facets").json()
    assert set(facets["museums"]) == {"甲馆", "乙馆"}
    assert set(facets["motifs"]) == {"鸟纹", "花卉"}
    assert facets["evidenceSources"] == {"AAT": 1, "Metadata": 1, "描述": 1, "描述推断": 1, "视觉API": 1}
    # evidence filters: canonical source groups, repeated parameters mean OR
    def evidence_ids(*values):
        return {x["Main_ID"] for x in client.get("/api/v1/collection", params={"evidence": list(values), "limit": 200}).json()["items"]}
    assert evidence_ids("AAT") == {1}
    assert evidence_ids("描述") == {1}
    assert evidence_ids("Metadata") == {2}
    assert evidence_ids("描述推断") == {2}
    assert evidence_ids("视觉API") == {2}
    assert evidence_ids("AAT", "视觉API") == {1, 2}
    assert evidence_ids("AAT", "Metadata", "描述") == {1, 2}
    assert client.get("/api/v1/collection", params={"evidence": "not-a-source"}).status_code == 422
    # public aggregate endpoint: multi-label counts are by record, not raw occurrences
    stats = client.get("/api/v1/collection/stats").json()
    assert stats["total"] == 2
    assert {x["value"]: x["count"] for x in stats["materials"]} == {"瓷": 1, "釉": 1, "纸": 1}
    assert stats["techniques"] == [{"value": "施釉", "count": 1}]
    assert stats["categories"] == [{"value": "陶瓷", "count": 1}]
    assert {x["value"]: x["count"] for x in stats["motifs"]} == {"花卉": 1, "鸟纹": 1}
    assert {x["value"]: x["count"] for x in stats["evidenceSources"]} == {"AAT": 1, "Metadata": 1, "描述": 1, "描述推断": 1, "视觉API": 1}
    assert stats["dates"] == {"withRange": 1, "unknown": 1, "startMin": 1200, "startMax": 1200, "endMin": 1250, "endMax": 1250, "basis": {"原表起止年": 1, "未知": 1}}
    only = client.get("/api/v1/collection/stats", params={"evidence": "视觉API", "motif": "鸟纹"}).json()
    assert only["total"] == 1 and only["materials"] == [{"value": "纸", "count": 1}]
    assert client.get("/api/v1/collection/stats", params={"start": 1300, "end": 1200}).status_code == 422
    sample_dir = main.DATA / "sample"
    sample_dir.mkdir()
    (sample_dir / "data.json").write_text('[{"Main_ID": 2}]', encoding="utf-8")
    assert len(client.get("/api/v1/collection/atlas", params={"source": "all"}).json()) == 2
    sample = client.get("/api/v1/collection/atlas", params={"source": "sample"}).json()
    assert [r["Main_ID"] for r in sample] == [2]
    assert sample[0]["预览图"] is None
