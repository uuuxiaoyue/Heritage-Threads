# 迁移记录

## traces-of-exchange（本地 master 80fe8f7）

- data/raw/channel2_data.rar 与 channel2_original/博物馆数据精选.xlsx 同路径只读复制，忽略 Git。压缩包与原表摘要见 data/manifests/dataset.json。
- docs/项目启动阶段/channel2_dataDes.docx → docs/references/。docs/data_dictionary.md、data_quality_report.md 同路径保留原文。旧路径和角色不再有效。
- analysis/scripts/inspect_structure.py、inspect_quality.py 和 analysis/requirements.txt → pipeline/inspection/。相对路径无需变更。Hanxxi 的历史提交包括 9842446、b3b7f4d、ee836d3、a650ecf。复查请用默认只读模式，勿用 --write-report 覆盖历史报告。
- docs/处理规则.md（heyaxi 24e4ecb，Hanxxi 80fe8f7）和参考作品调研_C.md（uuuxiaoyue 649db0c）→ docs/references/。前者为未冻结草案，后者仅供查阅研究方法，旧风格及部分相对链接已失效。
- 工作区根目录《器物跨文化再创造_五人分工方案.pdf》→ docs/references/，参考第 2 页研究依据，原作者未确认，旧分工不适用。未迁入旧 Vue、Mock、旧图表及协作制度。

## Heritage-Threads（main 1b51464，提交账号 uuuxiaoyue）

- docs/data.json、objects.json、42 张 JPG 含 objects/ 子目录 → data/research/demo/。共 44 文件逐项核对 SHA-256，保留在本机并忽略 Git。保留 SOURCES.md。全量位置数组只用于 ID 核对，36 件人工研究样本并未按统一标准核验。t 编号 0 至 6 分别为花叶、禽鸟、龙纹、山水、人物、几何、走兽。
- docs/navigation.js 的五个案例 → data/research/cases.json。n、era、type、ask、zh 为原展示文案，补入字符串身份、馆藏索引、来源和文件哈希。五图通过 Excel 馆藏号、SOURCES、文件编号与缩略图目视复核。13132 在样本表称孔雀蓝釉梅瓶，在案例称梅瓶。二者同一身份。未重新核查馆方历史原文。照片版权属原馆，未核定公开再分发。
- 本地验收后移除 docs/index.html、三份 CSS 和四份 JS，历史可用 git show 1b51464:docs/atlas.js 查看 arrange、fit。lab.js 的 splitLayer、showContours、coPanel 可参考比较和共现，overview.js 可参考 Canvas 绘制。新前端无旧代码依赖。
- 仓库未见 Pages 工作流，公开 Pages 配置查询返回 404，无法确认分支发布设置。main 未修改。若以后将清理合入发布分支，旧 docs 静态站将失去入口。合并前核对 Settings → Pages。GitHub Pages 无法运行 FastAPI，清理目录也不会抹除历史图片。

上述作者为提交账号记录，不能由此推断所有研究、图像或设计的个人作者。
