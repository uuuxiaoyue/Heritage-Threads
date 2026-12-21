# Heritage-Threads · 器物有声

ChinaVis 课程研究项目，包含馆藏总览、万象探索和文明互鉴三个页面。前端使用 Vue 3、TypeScript、Pinia 和 Vue Router，后端使用 FastAPI 与只读 SQLite。

## 快速启动

准备 Git、Node.js 24.x（含 npm）和 Python 3.11。以下命令使用 PowerShell。

### 1. 获取代码

```powershell
git clone -b develop-v3 https://github.com/uuuxiaoyue/Heritage-Threads.git
cd Heritage-Threads
```

已有仓库的成员可切换到团队指定分支并更新代码，切换前先保存自己的修改。

### 2. 放置运行数据

向数据负责人何亚熹索取获准共享的运行包，解压并合并至仓库根目录的 `data/`。目录应如下。

```text
data/
├── sample/                  # 100 条样本
├── exhibition/              # 展厅索引与本地展图
├── processed/heritage.sqlite
├── media/                   # 图片资源，含 picture-set
└── manifests/dataset.json
```

仓库不包含完整运行数据。启动无需原始 Excel、RAR 或 `data/cleaned/` 全量导出。图片仅限获准的本地研究。

### 3. 安装并启动

在项目根目录执行。

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 [馆藏总览](http://127.0.0.1:8000/overview)。左侧导航可切换探索和互鉴。按 Ctrl+C 停止服务。

## 开发与检查

三个页面的入口分别为 `frontend/src/pages/overview/`、`explore/` 和 `exchange/`。公共组件、图片队列和视口工具位于 `frontend/src/components/`、`resources/`、`visualization/`。数据服务和离线处理位于 `backend/`、`pipeline/`。

修改前端后重新执行 `npm --prefix frontend run build`，刷新单服务页面即可查看。需要热更新时，先确认 `frontend/vite.config.ts` 的 `/api` 和 `/legacy` 代理均指向后端实际端口，再另开终端运行 `npm --prefix frontend run dev`。

```powershell
npm --prefix frontend run check
npm --prefix frontend test
npm --prefix frontend run build
.venv/Scripts/python -X utf8 -m pipeline.build --check
.venv/Scripts/python -m pytest backend -q
```

## 常见问题

- **503 或无数据**：核对运行包路径和数据版本，确认 SQLite 存在，重启后端。
- **图片缺失**：核对 `data/media/` 和 `data/exhibition/`。图片候选仍需核验归属。
- **页面仍是旧版**：重新构建前端，重启服务并刷新浏览器。
- **端口占用**：为后端指定其他 `--port`，开发模式同步修改代理目标。

## 进一步阅读

[架构](docs/architecture.md) · [数据契约](docs/data-contract.md) · [协作分工](docs/collaboration.md) · [公共工具](docs/shared-tools.md) · [数据目录](docs/data-layout.md) · [素材出处](SOURCES.md)

原始数据、媒体、数据库及个人配置不提交 Git。未核定公开许可的资源不得公开发布。
