# Heritage-Threads 开发交接

## 快速开始

这是 ChinaVis 课程研究项目，包含馆藏总览、探索和跨文化互鉴三个独立页面。先读 README.md、docs/architecture.md、docs/data-contract.md、docs/collaboration.md 和 docs/shared-tools.md。数据与图片来源见 SOURCES.md。

使用 Node 24.x、Python 3.11 和 npm。运行数据包由何亚熹通过团队获准渠道提供，仓库克隆不含图片和数据库。按照 README 放置并核对清单。

各页面涉及的具体数据筛选、分类归并、专题分析和视觉映射，由页面负责人根据自己的设计需求完成，不需要全部交给数据处理的同学
技术上准备采用前后端分离，前端使用 Vue 3 + TypeScript，可视化库根据各自页面需求选择，后端使用 FastAPI + SQLite

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run check
npm --prefix frontend test
npm --prefix frontend run build
.venv/Scripts/python -X utf8 -m pipeline.build --check
.venv/Scripts/python -m pytest backend -q
```

后端用 `.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`，另开终端运行 `npm --prefix frontend run dev`。访问终端显示的地址。

## 目录与职责

- frontend/src/pages/{overview,explore,exchange} 各自管理构图和交互。公共变量放 styles/theme.css，组件样式使用 scoped 或明确的组件类。
- frontend/src/components 放复用组件，visualization 放视口、图层和命中检测工具，resources 放图片队列，data 放统计工具。
- frontend/src/stores/catalog.ts 管理器物选择、对照与跨页状态。页面相机和动画由页面管理并在卸载时清理。
- backend/app 提供只读 FastAPI 接口。pipeline 负责离线导入和检查。修改接口时同步 Pydantic、TS、契约和测试。
- 韩睿轩负责公共工具与集成，谭舒月负责总览，韩若惜负责探索，姜雅文负责互鉴，何亚熹负责数据。公共契约变化需通知相关负责人。

## 数据和研究约定

- main_id 是字符串器物身份。普通 ID、馆藏号和图片 ID 分开处理。图片归属须有证据，不能直接凭普通 ID 推断。
- 原始数据只读。多标签按器物去重统计，保留原词、出处和核验状态。年代范围、来源地角色及未知值需明确。相似纹样不能独立证明传播关系。
- 未获许可的图片仅限获准的本地研究。原始表、媒体、数据库、个人配置及参考资料不提交 Git。
- 新数据先核对版本清单和证据。运行包缺失时明确报告，不生成假数据冒充真实记录。

## 开发与验收

- 从 develop-v2 按功能开发。保护已有修改，未经授权不提交、推送、合并或发布。
- 优先复用现有工具。用 VisualLayers、CanvasLayer 和视口工具时参考 docs/shared-tools.md。图片走 ResourceImage 或 images 队列。
- 新增测试应从数据清单或测试夹具取数量。验证类型、构建、单元测试、后端及受影响页面。缺少真实资源时列出未验证项。
- 不覆盖三个页面的独立构图，保持墨色展厅视觉和原创 SVG 导航。
