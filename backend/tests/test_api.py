import json
from fastapi.testclient import TestClient
from backend.app import main

client = TestClient(main.app)


def test_data():
    state = client.get("/api/v1/health").json()
    assert state["ready"] and state["mapped"] == state["available"] == 5
    items = client.get("/api/v1/objects").json()["items"]
    assert len(items) == len({x["main_id"] for x in items}) == 4312
    assert len({x["source_id"] for x in items}) == 8
    assert all(isinstance(x["main_id"],str) for x in items)
    assert client.get("/api/v1/objects/130981").json()["source_object_id"]=="100"
    assert client.get("/api/v1/objects/100").json()["images"]==[]
    for item in items:
        if item["thumb"]:
            obj=client.get("/api/v1/objects/"+item["main_id"]).json()
            assert len(obj["raw"]) == 28 and str(obj["raw"]["Main_ID"])==obj["main_id"]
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
