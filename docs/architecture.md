# 公共架构

从仓库根可运行 `pipeline.build --check`验证基础运行库。沿用 inspection.inspect_quality.read_source 的 OOXML 解析，导入前检查 SHA-256、字段、数量和普通 ID 分布；早期 `pipeline.build` 生成 raw-v1 基础库。当前分发的 `cleaned-v1`/schema 2 运行库还包含清洗规范化、AI补充与展平列；数据负责人另行维护最终增强脚本。拿到新运行包后还必须运行 `scripts/audit_data_pack.py`检查最终records、SQLite展平列、overview、媒体等（`pipeline.build --check`不覆盖这些）。服务只读SQLite，不自动导入数据；更新数据时停服。

backend/app/main.py 使用只读 SQLite 和 Pydantic 响应。接口分层：原始器物 `/objects`、详情及已验证图；最终清洗记录 `/cleaned`；可分页筛选的 `/collection`（museum/motif/evidence/date/q/order/scope）；`/collection/facets`（馆、纹样、五组证据来源计数）；`/collection/stats`（与列表同筛选的馆别、分类、材质、技法、纹样、证据来源、年代覆盖聚合）； `/collection/atlas?source=all|sample`；以及候选图片 `/objects/{id}/candidates`、去重资产 `/picture-assets/{asset_id}/{variant}`。接口字段和错误码见 [data-contract](data-contract.md)。

frontend/src/main.ts 挂载 Vue Router；`frontend/src/pages/{overview,explore,exchange,collection}/` 为各页面入口，`components/`提供公共详情抽屉、候选图、对照等，`resources/`负责图片请求队列，`stores/catalog.ts`保存器物选择/对照。开发时 Vite 代理 `/api`，演示时先 `npm --prefix frontend run build` 再启动 FastAPI；服务为根路径和前端路由回退 index.html。

stores/catalog.ts 用 shallowRef 保存响应并按 main_id 建 Map。URL 是选择来源。对照候选跨页保留，详情支持双器对照。选择数据和坐标分离，页面自由叠放 Canvas、SVG 与固定 HTML 控件。公共视口、图层、图片队列及使用示例见 [shared-tools](shared-tools.md)。总览的材质分组/补名来自 `data/overview/`静态派生层（不是主字段）；探索/互鉴可用 `/collection/atlas`或`/collection/stats`、并可按 `AI补充`/`纹样证据字段`自行区分推断候选来源。AI/低置信补充由页面决定如何展示，后端不清除这些信息。

参考 VIKUS Viewer 90ebde14、PixPlot 3afce47b、Vue Flow 8f609f99、Vue ECharts f40b8dd4、Datasette 421d60ec 的身份、资源、视口、生命周期和只读发布思路。未复制这些项目源码。
