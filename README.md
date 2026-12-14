# 器物有声 · Heritage Threads

[在线演示](https://museum-echoes-7t4x.mellowpeace18.chatgpt.site) · [ChinaVis 2024 人文可视化创意赛](https://chinavis.org/2024/challenge.html)

## 本地运行

在本目录打开 PowerShell，使用 Python 3 启动静态服务器。

```powershell
py -m http.server 8000 --bind 127.0.0.1 --directory docs
```

打开 http://127.0.0.1:8000/ 即可。也可以把 py 换成 python3 或 python。无需 npm 或后端。页面用 fetch 读取 JSON，双击 HTML 可能加载失败。

## 两个模块

- 馆藏总览用八瓣团花、文明织锦和岁月长河探索 4,312 条记录。每个 Main_ID 只计一次。
- 万象互鉴用 36 件 V&A 藏品对照纹样、制作地、年代与工艺。万花筒和文明之河展示其中 5 件专题案例。未入选的器物在进入专题时会切换到上次选中的专题案例。相似纹样不能单独证明传播关系。

## 协作

建议私有仓库，每位成员从 main 创建自己的功能分支，提交 Pull Request 后合并。静态网站位于 docs，原演示站与 GitHub 仓库各自独立，提交代码不会自动改变演示站。

| 文件 | 功能 |
| --- | --- |
| docs/index.html | 页面骨架 |
| docs/navigation.js、navigation.css | 模块导航、选择状态与专题文案 |
| docs/overview.js、overview.css | 总览、搜索、音效 |
| docs/atlas.js、atlas.css | 纹谱、交互与互鉴样式 |
| docs/lab.js | 织网、边缘检测、万花筒、年代图、纹章 |
| docs/data.json | 样表中页面所需的字段 |
| docs/objects.json | 36 件藏品、图片路径与人工标签 |

如果调整 objects.json 的排序或增删条目，请同步更新 lab.js 中按顺序对应的 materials 和 crafts。修改后检查首页、筛选、视图切换、叠图和总览查询。

## 首次推送

在 GitHub 新建空的 Private 仓库。不要预先添加 README、许可证或 .gitignore。在包含本文件的目录运行下列命令，替换远程地址中的用户名。

```powershell
git init -b main
git add .
git commit -m "Initial museum visualization"
git remote add origin https://github.com/YOUR-USERNAME/Heritage-Threads.git
git push -u origin main
```

## 数据和图像

详见 [SOURCES.md](SOURCES.md)。项目包含第三方素材，按课程内部协作准备。公开分发前逐项核对许可。未包含原始大压缩包、访问凭据或原站配置。
