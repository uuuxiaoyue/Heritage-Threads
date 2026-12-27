# 数据与文件目录（cleaned-v1 / schema 2）

运行数据包由数据负责人通过获准渠道分发，解压后放在仓库根目录 `data/`；原始表、图片、数据库、AI原始预测和审计证据不提交 Git。当前契约见 [data-contract](data-contract.md)，变更说明见 [数据补充与修复说明](数据补充与修复说明_20261227.md)。

## 目录

- `data/cleaned/`
  - `records.jsonl` / `records.json` / `records.csv`：4,312条最终清洗记录（18字段：原始来源字段经规范化 + `AI补充`），JSONL是主交换格式，CSV数组/对象为JSON文本；`source.jsonl`是原始28字段的逐条导出。
  - `统计.json`：按最终记录重算的数量与前缀统计；`date_scheme=astronomical`。
  - `词项映射审查.csv`：当前为最终规范词频次与剩余未映射原词（分类/材质全部已归一，技法仍有171个原词/876条）；不是旧的原词映射全表。
  - `description_inferences.jsonl` / `description_inference_stats.json`：描述推断候选池（595条有候选，不等于都写进主字段）。
  - `records_with_description_inference.jsonl`：审阅视图，以最终记录为底仅附加 `描述推断`、`*_含描述推断`；不是运行数据。
  - `质量指标对比.csv`：2026-12-27从最终记录重算的质量快照（`data/review/`同名文件为副本）。
- `data/processed/heritage.sqlite`：后端只读库。`objects`保存原始字段、raw/record和展平列；`cleaned_objects(main_id, record_json, version)`保存最终记录；`images/object_images`为馆方研究案例与验证关系；`picture_assets/picture_files/picture_candidates`为去重图片资产与候选关系。`objects.raw`对应source，`objects.categories/materials/techniques/patterns/pattern_evidence`必须与最终记录一致。
- `data/media/`：`picture-set/{original,preview,thumb}/`为按内容哈希资产名存的三档图（3,981组）；`original/preview/thumb`根目录为5张已核验研究案例。`data/media/thumb`其余文件为旧版衍生缩略图保留，不参与当前候选资产API。
- `data/overview/`：前端总览的静态派生层，`display_names.json`（1,762条描述性补名，仅展示、非馆方名称）、`material_groups.json`（4,312条全部有材质主分组）、`museum_stats.json`（8馆合计/纳入与分组）。它们不是主数据；补全后必须重算，否则会漏计。
- `data/sample/`：100条按馆平衡、纹样偏多的开发样例，不是随机抽样；`data.json/records.*`与全量对应记录同步，`legacy-index.json`是旧紧凑索引。
- `data/manifests/dataset.json`：数据版本、schema版本、器物数、馆数、图片/缩略图数量、天文纪年标识。
- `data/research/`：5条已核验研究案例元数据及示例图。`data/review/`：AI原始输出、候选/待复核清单、质量审计；不参与页面运行。
- `frontend/src/`：Vue 3、TypeScript页面与公共组件；`frontend/exhibition/`是旧展厅绘制源码（由脚本恢复到 `src/exhibition/`），不是页面入口。
- `scripts/`：`clean_museum.py`（基础词表/天文纪年清洗）、`lexicon_extensions.json`（词表扩展）、`infer_from_descriptions.py`（描述推断候选）、`audit_data_pack.py`（全量体检，`--fix-db`只同步两列纹样展平值）、`repair_pack_derived.py`（重建过期派生报告/候选审阅视图）。最终分发版还叠加了数据负责人另行维护的最终词表、视觉API/人工复核等步骤，当前仓库脚本重跑不保证逐字等价于最终分发zip。

## 数据口径

- 主键：`Main_ID`为字符串器物身份；普通ID、馆藏索引、图片ID、资产sha256互不等同。
- 多标签：分类、材质、技法、纹样均多值、不设单一主类；按记录去重统计。原始词、规范词、未映射词分开；空数组表示候选层未识别，不等同馆方确认“无”。
- 年代：`起始年`/`终止年`为天文纪年整数（1 BCE=0，0是有效年），空值保留null；原始历史纪年保留在source/raw。`4132/3928`仍标待核。
- 图片：只有 `images.match_status='verified'` 并有`object_images`证据的5张是已核验研究案例。其余4,312条文件名关联（pending 4,221、ambiguous91）只作候选；相同字节跨器物复用不表示同一器物，238组重复资产需按馆藏号/名称/图片核对。普通ID不得直接拼成已确认图片。
- AI补充：`AI补充`、`纹样证据字段`记录推断来源/证据；视觉API和描述推断均为待复核候选，不是馆方事实。低置信值可能已在主字段，统计时必须保留这一限定。

## 运行、检查与重建

- 启动前按 README放置运行包，先构建前端再启动FastAPI；服务只读SQLite。`/api/v1/collection`、`/collection/stats`支持同筛选（含`evidence`分组），`/facets`给出馆/纹样/证据组；接口详见data-contract。
- 每次拿到新包先体检：

```powershell
python -X utf8 scripts/audit_data_pack.py --data data
```

  体检覆盖JSON/JSONL/CSV/SQLite、展平列、纪年、媒体文件、overview分组与统计、统计.json、描述候选视图。对解压的备份副本可加 `--fix-db`仅重建`objects.patterns/pattern_evidence`；对已生成旧报告可用 `repair_pack_derived.py --data <路径>`但会隔离旧文件到包外quarantine。
- `python -X utf8 -m pipeline.build --check`只做运行库的既有基础校验（图片、数量、版本），不覆盖`objects`全部展平列与overview一致性；不能替代上面的全量体检。
- 当前最终包含数据负责人另行维护的词表扩展、描述/视觉/人工/低置信补充；如需从原始XLSX完整重建，需同时取得对应脚本/映射/运行记录。基础`pipeline.export_cleaned`、`pipeline.enrich_collection`是早期工具，不能单独复原当前最终包的AI补充与最终分组。
