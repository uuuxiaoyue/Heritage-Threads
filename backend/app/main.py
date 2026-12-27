from contextlib import closing, contextmanager
import json
from pathlib import Path
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from collections import Counter

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
DB = DATA / "processed/heritage.sqlite"
DIST = ROOT / "frontend/dist"
app = FastAPI(title="Heritage Threads", version="1")
API = "/api/v1"


class Health(BaseModel):
    status: str = "not_ready"
    database: bool = False
    ready: bool = False
    data_version: str | None = None
    objects: int = 0
    mapped: int = 0
    available: int = 0


class Summary(BaseModel):
    main_id: str
    source_id: str
    source_object_id: str
    museum_ref: str | None
    name: str | None
    material_raw: str | None
    date_raw: str | None
    category_raw: str | None
    technique_raw: str | None
    location_raw: str | None
    caption: str | None
    image_id: str | None
    thumb: str | None


class Catalog(BaseModel):
    data_version: str
    total: int
    items: list[Summary]


class Picture(BaseModel):
    image_id: str
    source_url: str
    credit_line: str
    rights_status: str


class Detail(Summary):
    excel_row: int | None
    raw: dict[str, str | int | float | None]
    images: list[Picture]


EvidenceGroup = Literal["AAT", "Metadata", "描述", "描述推断", "视觉API"]
EVIDENCE_GROUPS: dict[str, tuple[str, ...]] = {
    "AAT": ("AAT", "AAT中文"),
    "Metadata": ("Metadata", "Metadata中文"),
    "描述": ("英文描述", "中文描述"),
    "描述推断": ("描述推断",),
    "视觉API": ("视觉API",),
}


class CountItem(BaseModel):
    value: str
    count: int


class CollectionFacets(BaseModel):
    museums: list[str]
    motifs: list[str]
    evidenceSources: dict[str, int]


class DateCoverage(BaseModel):
    withRange: int
    unknown: int
    startMin: int | None = None
    startMax: int | None = None
    endMin: int | None = None
    endMax: int | None = None
    basis: dict[str, int]


class CollectionStats(BaseModel):
    total: int
    museums: list[CountItem]
    categories: list[CountItem]
    materials: list[CountItem]
    techniques: list[CountItem]
    motifs: list[CountItem]
    evidenceSources: list[CountItem]
    dates: DateCoverage


def image_path(key, kind):
    folder = DATA / "media" / kind
    path = (folder / (key+".jpg")).resolve()
    if path.parent == folder and path.is_file():
        return path


@contextmanager
def database():
    try:
        with closing(sqlite3.connect(DB.as_uri()+"?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA temp_store=MEMORY")
            yield db
    except sqlite3.Error as exc:
        raise HTTPException(503,"数据库未就绪，请检查数据包") from exc


def inspect(db):
    row = db.execute("SELECT manifest FROM metadata").fetchone()
    total = db.execute("SELECT count(*) FROM objects").fetchone()[0]
    try:
        info = json.loads(row[0])
        ready = info["schema_version"] in (1, 2) and total == info["objects"]
        version = info["data_version"]
    except (TypeError,ValueError,KeyError):
        raise HTTPException(503,"数据清单损坏")
    keys = [r[0] for r in db.execute("SELECT image_id FROM object_images JOIN images USING(image_id) WHERE match_status='verified'")]
    available = sum(all(image_path(k,v) for v in ("thumb","preview","original")) for k in keys)
    return Health(status="ok" if ready and available == len(keys) else "degraded" if ready else "not_ready",
                  database=True,ready=ready,data_version=version,objects=total,mapped=len(keys),available=available)


@app.get(API+"/health")
def health(response: Response) -> Health:
    try:
        with database() as db:
            state = inspect(db)
    except HTTPException:
        state = Health()
    if not state.ready:
        response.status_code = 503
    return state


def summaries(db, mid=None):
    columns = {r["name"] for r in db.execute("PRAGMA table_info(objects)")}
    if "museum" in columns and "source_id" not in columns:
        sql = """SELECT o.main_id, o.museum AS source_id, o.source_object_id,
            o.museum_ref, o.name, json_extract(o.raw,'$."材质_EN"') AS material_raw,
            o.date_raw, json_extract(o.raw,'$."分类_EN"') AS category_raw,
            json_extract(o.raw,'$."技法_EN"') AS technique_raw,
            json_extract(o.raw,'$.来源地') AS location_raw, a.image_id, a.caption
            FROM objects o LEFT JOIN (
              SELECT main_id,image_id,caption,row_number() OVER(PARTITION BY main_id ORDER BY image_id) AS n
              FROM object_images JOIN images USING(image_id)
              WHERE match_status='verified' AND rights_status='local_study'
            ) a ON a.main_id=o.main_id AND a.n=1"""
        rows = db.execute(sql + (" WHERE o.main_id=?" if mid else " ORDER BY CAST(o.main_id AS INTEGER),o.main_id"),
                          (mid,) if mid else ())
        return [Summary(**dict(r), thumb=f"{API}/images/{r['image_id']}/thumb" if r["image_id"] else None) for r in rows]
    sql = """SELECT o.main_id,source_id,source_object_id,museum_ref,name,material_raw,
                    json_extract(o.raw,'$.年代') AS date_raw,
                    json_extract(o.raw,'$.分类_EN') AS category_raw,
                    json_extract(o.raw,'$.技法_EN') AS technique_raw,
                    json_extract(o.raw,'$.来源地') AS location_raw,
                    image_id,caption FROM objects o LEFT JOIN (
              SELECT main_id,image_id,caption,row_number() OVER(PARTITION BY main_id ORDER BY image_id) AS n
              FROM object_images JOIN images USING(image_id)
              WHERE match_status='verified' AND rights_status='local_study'
              ) a ON a.main_id=o.main_id AND n=1"""
    rows = db.execute(sql+" WHERE o.main_id=?", (mid,)) if mid else db.execute(sql+" ORDER BY excel_row")
    return [Summary(**dict(r),thumb=f"{API}/images/{r['image_id']}/thumb" if r["image_id"] else None) for r in rows]


@app.get(API+"/objects")
def objects() -> Catalog:
    with database() as db:
        state = inspect(db)
        if not state.ready:
            raise HTTPException(503,"数据未就绪")
        return Catalog(data_version=state.data_version,total=state.objects,items=summaries(db))


@app.get(API+"/objects/{main_id}")
def detail(main_id: str) -> Detail:
    with database() as db:
        columns = {r["name"] for r in db.execute("PRAGMA table_info(objects)")}
        row_column = "excel_row" if "excel_row" in columns else "NULL AS excel_row"
        row = db.execute(f"SELECT raw,{row_column} FROM objects WHERE main_id=?",(main_id,)).fetchone()
        if not row:
            raise HTTPException(404,"未找到该器物")
        images = db.execute("""SELECT image_id,credit_line,rights_status,source_url
            FROM images JOIN object_images USING(image_id) WHERE main_id=? AND match_status='verified'
            AND rights_status='local_study' ORDER BY image_id""",(main_id,))
        return Detail(**summaries(db,main_id)[0].model_dump(),raw=json.loads(row["raw"]),
                      excel_row=row["excel_row"],images=[dict(r) for r in images])


@app.get(API+"/cleaned")
def cleaned():
    """Full candidate records, preserving their original field structure."""
    with database() as db:
        return [json.loads(r[0]) for r in db.execute(
            "SELECT record_json FROM cleaned_objects ORDER BY main_id")]


def collection_conditions(scope, q, museum, motif, evidence, start, end):
    """Shared filters for /collection and /collection/stats (multi-evidence is OR)."""
    conditions, args = [], []
    if scope == "sample":
        try:
            sample = json.loads((DATA / "sample/data.json").read_text(encoding="utf8"))
            ids = [str(r["Main_ID"]) for r in sample]
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise HTTPException(503, "样本数据未就绪") from exc
        conditions.append("c.main_id IN (SELECT value FROM json_each(?))")
        args.append(json.dumps(ids))
    if q:
        conditions.append("c.record_json LIKE ?")
        args.append("%"+q+"%")
    if museum:
        conditions.append("json_extract(c.record_json,'$.博物馆')=?")
        args.append(museum)
    if motif:
        conditions.append("EXISTS (SELECT 1 FROM json_each(c.record_json,'$.纹样') WHERE value=?)")
        args.append(motif)
    if evidence:
        wanted = []
        for group in evidence:
            for raw in EVIDENCE_GROUPS[group]:
                if raw not in wanted:
                    wanted.append(raw)
        marks = ",".join("?" for _ in wanted)
        conditions.append("EXISTS (SELECT 1 FROM json_each(c.record_json,'$.纹样证据字段') ev, json_each(ev.value) src WHERE src.value IN ("+marks+"))")
        args.extend(wanted)
    if start is not None:
        conditions.append("json_extract(c.record_json,'$.终止年')>=?")
        args.append(start)
    if end is not None:
        conditions.append("json_extract(c.record_json,'$.起始年')<=?")
        args.append(end)
    return conditions, args


def evidence_groups(record):
    labels = {x for arr in (record.get("纹样证据字段") or {}).values() for x in arr}
    return [group for group, raws in EVIDENCE_GROUPS.items() if labels.intersection(raws)]


@app.get(API+"/collection")
def collection(offset: int = 0, limit: int = 60, q: str = "", museum: str = "",
               motif: str = "", evidence: list[EvidenceGroup] | None = Query(default=None),
               start: int | None = None, end: int | None = None,
               scope: Literal["full", "sample"] = "full",
               order: Literal["id", "motif", "place", "time"] = "id"):
    """Paginated full collection. Candidate images remain explicitly provisional."""
    if offset < 0 or not 1 <= limit <= 200 or (start is not None and end is not None and start > end):
        raise HTTPException(422, "分页或年代范围无效")
    conditions, args = collection_conditions(scope, q, museum, motif, evidence, start, end)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    sort = {
        "id": "",
        "motif": "json_extract(c.record_json,'$.纹样[0]'),",
        "place": "json_extract(c.record_json,'$.来源地[0].地点'),",
        "time": "json_extract(c.record_json,'$.起始年') IS NULL,json_extract(c.record_json,'$.起始年'),",
    }[order]
    with database() as db:
        total = db.execute("SELECT count(*) FROM cleaned_objects c"+where,args).fetchone()[0]
        rows = db.execute("""SELECT c.record_json,
            (SELECT count(*) FROM picture_candidates p WHERE p.main_id=c.main_id) AS image_count,
            (SELECT f.asset_id FROM picture_candidates p JOIN picture_files f USING(filename)
             WHERE p.main_id=c.main_id AND f.status='candidate' ORDER BY f.filename LIMIT 1) AS asset
            FROM cleaned_objects c""" + where + " ORDER BY " + sort + "CAST(c.main_id AS INTEGER),c.main_id LIMIT ? OFFSET ?",
            [*args,limit,offset])
        items = []
        for row in rows:
            record = json.loads(row["record_json"])
            record["图片候选数"] = row["image_count"]
            record["候选缩略图"] = (f"{API}/picture-assets/{row['asset']}/thumb" if row["asset"] else None)
            items.append(record)
    return {"total":total,"items":items,"offset":offset,"limit":limit}


@app.get(API+"/collection/facets")
def collection_facets() -> CollectionFacets:
    with database() as db:
        museums = [r[0] for r in db.execute("""SELECT DISTINCT json_extract(record_json,'$.博物馆') AS value
             FROM cleaned_objects WHERE value IS NOT NULL AND value != '' ORDER BY value""")]
        motifs = [r[0] for r in db.execute("""SELECT DISTINCT j.value FROM cleaned_objects c,
             json_each(c.record_json,'$.纹样') j WHERE j.value IS NOT NULL ORDER BY j.value""")]
        records = [json.loads(r[0]) for r in db.execute("SELECT record_json FROM cleaned_objects")]
    sources = Counter(g for r in records for g in evidence_groups(r))
    return {"museums": museums, "motifs": motifs,
            "evidenceSources": {g: sources.get(g, 0) for g in EVIDENCE_GROUPS}}


@app.get(API+"/collection/stats", response_model=CollectionStats)
def collection_stats(q: str = "", museum: str = "", motif: str = "",
                     evidence: list[EvidenceGroup] | None = Query(default=None),
                     start: int | None = None, end: int | None = None,
                     scope: Literal["full", "sample"] = "full"):
    """Public aggregate counts over the same filters as /collection.

    Multi-label fields count each Main_ID at most once per value. Evidence filters
    are OR within this dimension (e.g. evidence=AAT&evidence=描述 means either).
    """
    if start is not None and end is not None and start > end:
        raise HTTPException(422, "年代范围无效")
    conditions, args = collection_conditions(scope, q, museum, motif, evidence, start, end)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    with database() as db:
        records = [json.loads(r[0]) for r in db.execute("SELECT c.record_json FROM cleaned_objects c" + where, args)]

    def counts(key):
        c = Counter()
        for r in records:
            c.update(set(r.get(key) or []))
        return [{"value": k, "count": v} for k, v in sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))]

    src = Counter(g for r in records for g in evidence_groups(r))
    dated = [r for r in records if r.get("起始年") is not None and r.get("终止年") is not None]
    basis = Counter(r.get("年代依据", "未知") for r in records)
    return {
        "total": len(records),
        "museums": counts("博物馆"),
        "categories": counts("分类"),
        "materials": counts("材质"),
        "techniques": counts("技法"),
        "motifs": counts("纹样"),
        "evidenceSources": [{"value": g, "count": src.get(g, 0)} for g in EVIDENCE_GROUPS],
        "dates": {
            "withRange": len(dated), "unknown": len(records) - len(dated),
            "startMin": min((r["起始年"] for r in dated), default=None),
            "startMax": max((r["起始年"] for r in dated), default=None),
            "endMin": min((r["终止年"] for r in dated), default=None),
            "endMax": max((r["终止年"] for r in dated), default=None),
            "basis": dict(sorted(basis.items(), key=lambda kv: (-kv[1], kv[0]))),
        },
    }


@app.get(API+"/collection/atlas")
def atlas_records(source: Literal["all", "sample"] = "all"):
    """Compact exhibition records with provisional image references."""
    with database() as db:
        rows = db.execute("""SELECT c.record_json,
            (SELECT f.asset_id FROM picture_candidates p JOIN picture_files f USING(filename)
             WHERE p.main_id=c.main_id AND f.status='candidate' ORDER BY f.filename LIMIT 1) AS asset
            FROM cleaned_objects c ORDER BY CAST(c.main_id AS INTEGER),c.main_id""")
        sample_ids = None
        if source == "sample":
            sample_path = DATA / "sample/data.json"
            if not sample_path.is_file():
                raise HTTPException(503, "样本数据未就绪")
            sample_ids = {str(r["Main_ID"]) for r in json.loads(sample_path.read_text(encoding="utf-8"))}
        return [{**json.loads(r["record_json"]),
                 "缩略图": f"{API}/picture-assets/{r['asset']}/thumb" if r["asset"] else None,
                 "预览图": f"{API}/picture-assets/{r['asset']}/preview" if r["asset"] else None}
                for r in rows if sample_ids is None or str(json.loads(r["record_json"])["Main_ID"]) in sample_ids]


@app.get(API+"/objects/{main_id}/candidates")
def picture_candidates(main_id: str):
    with database() as db:
        if not db.execute("SELECT 1 FROM objects WHERE main_id=?", (main_id,)).fetchone():
            raise HTTPException(404, "未找到该器物")
        rows = db.execute("""SELECT f.filename,f.asset_id,f.status,c.evidence
            FROM picture_candidates c JOIN picture_files f USING(filename)
            WHERE c.main_id=? ORDER BY f.filename""", (main_id,))
        return [{**dict(row), "thumb": f"{API}/picture-assets/{row['asset_id']}/thumb",
                 "preview": f"{API}/picture-assets/{row['asset_id']}/preview"} for row in rows]


@app.get(API+"/picture-assets/{asset_id}/{variant}", response_class=FileResponse)
def picture_asset(asset_id: str, variant: Literal["thumb", "preview", "original"]):
    with database() as db:
        if not db.execute("SELECT 1 FROM picture_assets WHERE asset_id=?", (asset_id,)).fetchone():
            raise HTTPException(404, "图片不存在")
    path = DATA / "media/picture-set" / variant / (asset_id+".jpg")
    if not path.is_file():
        raise HTTPException(404, "图片文件未就绪")
    return FileResponse(path, headers={"Cache-Control":"private, max-age=3600"})


@app.get(API+"/images/{image_id}/{variant}",response_class=FileResponse)
def image(image_id: str, variant: Literal["thumb","preview","original"]):
    with database() as db:
        row = db.execute("""SELECT rights_status FROM images JOIN object_images USING(image_id)
                           WHERE image_id=? AND match_status='verified'""",(image_id,)).fetchone()
        if not row:
            raise HTTPException(404,"未映射")
        if row[0] != "local_study":
            raise HTTPException(403,"图片不可展示")
        path = image_path(image_id,variant)
        if not path:
            raise HTTPException(404,"图片文件未就绪")
        return FileResponse(path, headers={"Cache-Control":"private, max-age=3600"})


@app.get("/legacy/{name:path}", include_in_schema=False)
def exhibition_asset(name: str):
    """Serve the retained exhibition assets for local course use."""
    allowed = {"index.html", "bridge.js", "data-source.js", "overview.js", "atlas.js", "lab.js",
               "navigation.js", "overview.css", "atlas.css", "navigation.css",
               "data.json", "objects.json"}
    if name in allowed - {"data.json", "objects.json"}:
        path = ROOT / "frontend/exhibition" / name
    elif name in {"data.json", "objects.json"}:
        path = DATA / "exhibition" / name
    else:
        base = (DATA / "exhibition/images").resolve()
        path = (base / name).resolve()
        if path.suffix.lower() != ".jpg" or path.parent not in (base, base / "objects"):
            raise HTTPException(404, "展厅资源不存在")
    if not path.is_file():
        raise HTTPException(404, "展厅资源不存在")
    return FileResponse(path)


app.mount("/assets",StaticFiles(directory=DIST/"assets",check_dir=False),name="assets") if (DIST/"assets").is_dir() else None


@app.get("/",include_in_schema=False)
@app.get("/overview",include_in_schema=False)
@app.get("/explore",include_in_schema=False)
@app.get("/exchange",include_in_schema=False)
@app.get("/curated/exchange",include_in_schema=False)
@app.get("/workbench/overview",include_in_schema=False)
@app.get("/workbench/explore",include_in_schema=False)
@app.get("/workbench/exchange",include_in_schema=False)
@app.get("/curated/explore",include_in_schema=False)
@app.get("/research/explore",include_in_schema=False)
def page():
    if not (DIST/"index.html").is_file():
        raise HTTPException(503,"请先构建前端")
    return FileResponse(DIST/"index.html")
