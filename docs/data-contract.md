# 数据契约 v1（cleaned-v1 / schema 2）

运行数据包以 `data/manifests/dataset.json` 为准；当前 `data_version=cleaned-v1`、`schema_version=2`。原始表、媒体与数据库由获准渠道分发，不入 Git。原始字段只读；清洗和推断是候选层。API 前缀 `/api/v1`，服务只读 SQLite。

## 1. 运行表与记录

- `cleaned/records.jsonl` 是完整清洗记录；同一数组另存 `records.json`，CSV 是查阅副本（数组/对象为 JSON 字符串），`sample/` 是100条开发样本。
- `processed/heritage.sqlite`：`objects` 保存原始器物与展平列，`cleaned_objects(main_id,record_json,version)` 是 API 实际使用的最终清洗记录。`objects.raw` 对应 `source.jsonl`；`objects.patterns`、`pattern_evidence` 必须等于最终记录的 `纹样`、`纹样证据字段`，可用 `scripts/audit_data_pack.py --fix-db` 重建展平列。
- `main_id` 是字符串器物主键；普通 `source_object_id` 可跨馆重复，馆藏索引号、图片ID、资产哈希互不等同。
- 记录字段（18）：`Main_ID,博物馆,索引号,名称,分类,材质,技法,纹样,纹样证据字段,起始年,终止年,年代依据,年代原文,来源地,来源地原文,作者,未映射词,AI补充`。分类/材质/技法/纹样和对应的 `未映射词` 保留多值；未知值保留为未知，不删记录。
- `起始年/终止年` 为天文纪年整数：1 BCE = 0，公元前y年 = 1−y；0 是有效年份。`source.jsonl` 与 `objects.raw` 保留原始历史纪年文本。
- `纹样证据字段` 形如 `{"花卉":["AAT","英文描述"],"莲纹":["视觉API"]}`。证据来源规范化为：**AAT**（`AAT/AAT中文`）、**Metadata**（`Metadata/Metadata中文`）、**描述**（`英文描述/中文描述`）、**描述推断**、**视觉API**。证据只表示来源，不表示人工核验；`视觉API` 与 `描述推断` 是待复核候选来源。
- `AI补充` 可选，保存描述推断候选、视觉API原始/写入/丢弃、人工复核与低置信推断；前端展示推断标签时应自行标明待复核。`纹样=[]` 表示未识别到候选，不等同于确认“无纹样”。

## 2. 查询接口

| 方法/路径 | 说明 |
|---|---|
| `GET /api/v1/health` | `status,database,ready,data_version,objects,mapped,available`；SQLite就绪返回200，未就绪503 |
| `GET /api/v1/objects` | `data_version,total,items`：原始器物摘要（含原表 raw 字段）|
| `GET /api/v1/objects/{main_id}` | 摘要 + `excel_row,raw,images` |
| `GET /api/v1/objects/{main_id}/candidates` | 图片候选及状态 `candidate/ambiguous`、证据、缩略图/预览地址；未人工核验不得当 verified |
| `GET /api/v1/images/{image_id}/{variant}` | verified 图片三档，仅获准本地研究 |
| `GET /api/v1/picture-assets/{asset_id}/{variant}` | 去重后图片资产三档 `thumb/preview/original` |
| `GET /api/v1/cleaned` | 完整最终清洗记录数组 |
| `GET /api/v1/collection` | 分页清洗记录查询，参数见下；返回 `total,items,offset,limit` |
| `GET /api/v1/collection/facets` | `museums,motifs,evidenceSources`；证据来源为五个规范化组的全局记录数（缺省0也返回） |
| `GET /api/v1/collection/stats` | 公共聚合统计，支持与 `/collection` 相同的筛选，见下 |
| `GET /api/v1/collection/atlas?source=all|sample` | 展厅用紧凑全量/样本记录，附候选图 `缩略图/预览图`（provisional） |

### `/api/v1/collection` 筛选参数

- 分页：`offset>=0`、`1<=limit<=200`（超出/区间起晚于止返回422）；
- `scope=full|sample`，`order=id|motif|place|time`；
- `museum`：博物馆全名；`motif`：单个纹样规范词；
- `start` / `end`：天文年在区间上相交（`终止年>=start` 且 `起始年<=end`；无年代记录不会命中时间范围）；
- `q`：完整 JSON 清洗记录的包含搜索（不是专门的分词全文检索）；
- `evidence`：可重复的参数，如 `?evidence=AAT&evidence=视觉API`。取值为 `AAT|Metadata|描述|描述推断|视觉API`；同一维度多个值之间是 **OR**，不同参数之间是 AND。非法取值422。按规范化证据组判断，件去重。

### `/api/v1/collection/stats` 聚合响应

`GET /api/v1/collection/stats?museum=...&motif=...&evidence=...&start=...&end=...&q=...&scope=full`

- 全部统计在该筛选后的记录集上重算；多标签字段按 `Main_ID` 去重，同一器物同一标签只计1次，标签数之和可以大于 `total`。`evidence` 语义与上相同（多个值OR）。
- 响应：`total`；
  `museums/categories/materials/techniques/motifs/evidenceSources`: `[{value,count}]`，按 count 降序、value 升序；
  `dates`: `{withRange,unknown,startMin,startMax,endMin,endMax,basis}`；`basis` 是 `年代依据` 频次。
- 该接口供需要统计的页面直接取数，不必先下载完整 `/cleaned` 或 `/atlas`。需要每条记录明细时才用后两者。

## 3. 验收与边界

- 运行 `python -X utf8 scripts/audit_data_pack.py --data <解压目录>/data`：检查JSON/JSONL/CSV/SQLite、展平列、日期、媒体、overview与派生视图。全量包体检18项；后端 `pytest`、前端check/test/build亦须通过。
- 候选图片（`picture_candidates` 4,406条关系、覆盖4,312器，其中4,221 candidate/91 ambiguous；3,981独立资产）只进研究视图；只有人工核验关联可进 `verified/object_images`（目前5条研究案例）。普通ID文件名匹配不能当馆藏确认。
- 缺失/推断与馆方事实分开：材质、年代“非空”包含描述/人工/低置信AI补齐；作者、来源地、名称等未支持的缺口保持未知。纹样共现/相似不能证明传播。
