# 公共架构

从仓库根运行 pipeline.build。沿用 inspection.inspect_quality.read_source 的 OOXML 解析，导入前检查 SHA-256、字段、数量和普通 ID 分布。生成临时 SQLite，经校验后替换。五件展图衍生文件在替换前生成，更新期间请停服。服务不自动导入数据。

backend/app/main.py 使用只读 SQLite 和 Pydantic 响应。frontend/src/main.ts 懒加载三个页面。开发时 Vite 代理 /api，演示时先构建再启动 FastAPI，只有根路径和三个页面回退 index.html。

App.vue 管理悬浮导航、RouterView 和 Drawer。三个 Page.vue 暂时挂载可整体替换的 Study.vue，提供 Lookup、Picture、样本选择和页面提示。详情按需加载，切换身份时取消过时请求。图片按尺寸请求并使用私有 HTTP 缓存。暂未实现图集和 LRU。

stores/catalog.ts 用 shallowRef 保存响应并按 main_id 建 Map。URL 是选择来源。比较候选仅预留 compare 数组。选择数据和坐标分离，页面自由叠放 Canvas、SVG 与固定 HTML 控件。visualization/viewport.ts 提供 useCanvas、screen、world，页面控制 CSS 尺寸和相机，按需调用 update。ResizeObserver、窗口事件与帧在卸载时清理。工具尚未用于正式图形。

参考 VIKUS Viewer 90ebde14、PixPlot 3afce47b、Vue Flow 8f609f99、Vue ECharts f40b8dd4、Datasette 421d60ec 的身份、资源、视口、生命周期和只读发布思路。未复制这些项目源码。
