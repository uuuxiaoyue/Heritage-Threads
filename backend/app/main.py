from contextlib import closing, contextmanager
import json
from pathlib import Path
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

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
    excel_row: int
    raw: dict[str, str | int | float | None]
    images: list[Picture]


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
            yield db
    except sqlite3.Error as exc:
        raise HTTPException(503,"数据库未就绪，请检查数据包") from exc


def inspect(db):
    row = db.execute("SELECT manifest FROM metadata").fetchone()
    total = db.execute("SELECT count(*) FROM objects").fetchone()[0]
    try:
        info = json.loads(row[0])
        ready = info["schema_version"] == 1 and total == info["objects"] == 4312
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
    sql = """SELECT o.main_id,source_id,source_object_id,museum_ref,name,material_raw,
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
        row = db.execute("SELECT raw,excel_row FROM objects WHERE main_id=?",(main_id,)).fetchone()
        if not row:
            raise HTTPException(404,"未找到该器物")
        images = db.execute("""SELECT image_id,credit_line,rights_status,source_url
            FROM images JOIN object_images USING(image_id) WHERE main_id=? AND match_status='verified'
            AND rights_status='local_study' ORDER BY image_id""",(main_id,))
        return Detail(**summaries(db,main_id)[0].model_dump(),raw=json.loads(row["raw"]),
                      excel_row=row["excel_row"],images=[dict(r) for r in images])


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


app.mount("/assets",StaticFiles(directory=DIST/"assets",check_dir=False),name="assets") if (DIST/"assets").is_dir() else None


@app.get("/",include_in_schema=False)
@app.get("/overview",include_in_schema=False)
@app.get("/explore",include_in_schema=False)
@app.get("/exchange",include_in_schema=False)
def page():
    if not (DIST/"index.html").is_file():
        raise HTTPException(503,"请先构建前端")
    return FileResponse(DIST/"index.html")
