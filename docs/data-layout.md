# 数据与展厅目录

## 文件位置

- frontend/src/ 存放 Vue 3、TypeScript 页面和公共组件。frontend/exhibition/ 保留旧展厅绘制源码，供 `restore-exhibition.mjs` 生成当前控制器；不是当前页面入口。
- docs/ 存放架构、数据契约、协作及研究说明。
- data/cleaned/records.json 是完整清洗候选数组，records.jsonl 便于逐行处理。词项映射审查表记录未映射词。原始字段另存 source.jsonl，本地保留。
- 清洗记录中的 `起始年`、`终止年` 采用天文纪年（公元前 1 年 = 0）；`source.jsonl` 和 SQLite `objects.raw` 保留原始历史纪年与年代原文，`data/manifests/dataset.json` 的 `date_scheme` 标明当前口径。
- data/sample/data.json 与 records.json 均为完整清洗记录，保留多标签、证据、年代原文和未映射词。legacy-index.json 是旧版紧凑索引。
- data/exhibition/ 存放旧版展厅索引和本地展图；当前新版展厅不读取该目录，运行包已移除。需要复现旧版展厅时使用旧备份。
- data/media/picture-set/ 存放按内容哈希命名的 original、preview、thumb 图片。
- data/processed/heritage.sqlite 保存器物原文、清洗候选、图片文件、内容资产及候选关联。图片二进制留在文件系统。

## 数据使用

SQLite 适合器物检索、分页、关联图片及版本管理。小规模图形分析也可直接读取完整 JSON。清洗结果仍需抽查，尤其是 AAT 和描述提取的纹样。空标签表示本轮未识别到，不能断言器物没有该属性。

图片依据文件名前缀与普通 ID 建立候选关联。普通 ID 可跨馆重复。candidate 表示唯一编号匹配候选，ambiguous 表示有歧义，均需结合馆藏号、名称和图像复核。相同字节图片共享内容哈希，器物数和图片数分别统计。

API 提供 /api/v1/cleaned、/api/v1/objects/{main_id}/candidates 和 /api/v1/picture-assets/{asset_id}/{variant}。已有已核验图片接口保持独立。图片仅限获准的本地研究。

页面负责人自行决定筛选、分类归并、专题分析和视觉映射。公共数据层保留原文与候选证据，不规定页面主类。

万象互鉴和专题互鉴默认使用全量清洗记录。页面顶部可切换全量与 sample。开发默认值在 `frontend/src/data/source.ts`，也可在 `frontend/.env.local` 设置 `VITE_COLLECTION_SCOPE=sample` 或 `VITE_COLLECTION_SCOPE=full`，修改后重启开发服务并重新构建生产版本。sample 使用 `data/sample/data.json` 中的器物身份，具体记录从数据库读取。专题中的任意双器对照属于探索性比较，原版五件精选及馆方说明保留在 `/curated/exchange`。

## 重建

停用后端服务后，从项目根目录执行以下命令。先按 README 生成基础数据库，再运行清洗导出和图片补充。图片源路径由成员自行指定。

```powershell
.venv/Scripts/python -X utf8 -m pipeline.export_cleaned
.venv/Scripts/python -X utf8 -m pipeline.enrich_collection --pictures "图片目录"
```

补充脚本先备份数据库至 .local/，在副本中写入并检查，随后通过 SQLite 备份机制更新正式数据库。图片清单输出至 data/processed/picture-manifest.jsonl。图片及数据库由获准的内部渠道共享。补充完成后再次运行 export_cleaned 可生成样本图片候选索引。
