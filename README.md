# Heritage-Threads

ChinaVis 2024「数智互鉴」课程研究。根路径进入保留原设计的器物展厅。总览、探索、互鉴分别使用独立路由。新版公共查阅工具保留在 /workbench/overview、/workbench/explore 和 /workbench/exchange。

## 展厅与数据

原版展厅代码保留在 frontend/exhibition/，选样索引和本地展图位于 data/exhibition/，由后端通过 /legacy 提供。Vue 页面使用独立展厅容器隔离原版样式。公共查阅工具使用新版 SQLite API。两者的统计口径和数据版本需分别核对。

默认的 /overview、/explore、/exchange 使用原版展厅的配色、导航和图形设计。展厅由 Vue 路由管理，探索和互鉴从 SQLite 接入清洗记录。原版精选可通过 /curated/explore 和 /curated/exchange 查看。Vue 研究视图保留在 /research/explore 和 /research/exchange，公共工具工作台位于 /workbench/ 下。候选图片需核验归属。

图片资源仅在获准的本地环境使用，需通过团队批准的资源包另行放置。Git 忽略规则会排除未跟踪的图片。新版运行包还需包含 data/processed、data/media 和清单。目录、候选图片和重建方法见 [数据说明](docs/data-layout.md)。

## 新成员起步

从团队验收后的 develop-v2 克隆或切换分支。以下 PowerShell 命令均在仓库根执行。使用 Node 24.x、npm 和 64 位 Python 3.11（本机 3.11.9），无需全局安装前端工具。

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
```

请向数据负责人何亚熹索取与 data/manifests/dataset.json 匹配的内部数据包，解包到仓库根目录，确保只有一层 data/。共享渠道由团队另行确认。无需克隆其他仓库。以下两种方式任选其一。

1. 运行包需 data/processed/heritage.sqlite、data/media/{thumb,preview,original} 和对应 data/manifests/dataset.json，直接执行下方 --check。
2. 重建需 data/raw/channel2_original/博物馆数据精选.xlsx、data/raw/channel2_data.rar 及 data/research/demo/ 下的 136464.jpg、41227.jpg、77829.jpg、40723.jpg、299116.jpg。样本必须为获准使用的历史版本原文件。停服后执行 `.venv/Scripts/python -X utf8 -m pipeline.build`。原始文件不被覆盖。不要把新数据直接套用旧版哈希。

```powershell
.venv/Scripts/python -X utf8 -m pipeline.build --check
.venv/Scripts/python -m pytest backend -q
.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

另开终端运行 `npm --prefix frontend run dev`。打开 http://localhost:5173/ ，API 文档 http://127.0.0.1:8000/docs 。Vite 代理 /api 和 /legacy。若 5173 被占用按终端显示的端口访问。调整后端端口可设置 VITE_API_TARGET。

## 单服务课程演示

```powershell
npm --prefix frontend run check
npm --prefix frontend run build
.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

先停旧服务再启动。浏览 http://127.0.0.1:8000/overview ，切换页面并刷新。单服务无需运行 Vite。其他系统用 .venv/bin/python 替换解释器路径。

## 单独共享的研究资料

docs/references/ 下的官方说明、参考作品调研、五人分工 PDF 和处理规则草案保留在本机，未确认公开分发权。旧 Demo 的 36 件人工标签、全量精简 JSON 和 42 张图片也仅保留在本地 data/research/demo/。经许可后通过团队内部渠道共享。运行包无需这些参考资料；从原始数据重建只需上述五张样本图及原始数据。历史 Git 提交仍含旧图片。

## 工程入口

- frontend/src 使用 Vue 3、TypeScript、Pinia、Vue Router。backend/app 使用 FastAPI 与 SQLite。pipeline 负责离线建库与检查。
- [架构](docs/architecture.md) · [数据契约](docs/data-contract.md) · [协作](docs/collaboration.md) · [迁移](docs/migration.md) · [素材出处](SOURCES.md)
- data/raw、media、processed 和历史 Demo 本地副本不随 Git 分发。仓库克隆本身不包含运行数据。样本图 © Victoria and Albert Museum, London。仅供获准的本地课程研究，未核定公开再分发许可，不得直接公开部署。
