# 馆藏总览本地运行

在仓库根目录按照 README 准备团队运行包。总览还使用以下本地资源，请从获准的团队渠道取得并在构建前放好。

- 八馆织珍图集放在 `frontend/src/pages/overview/octet/brocade.webp`。缺失时无法绘制织带。
- 千年流转山石纹理放在 `frontend/src/pages/overview/cliff.webp`。缺失时山石细节不完整。
- 完整的材质细分、年代与补充词条使用 `data/overview/details.json` 和 `data/overview/silk_terms.json`。需与仓库中的材质映射同版本。缺失时使用接口已有字段，细分可能与完整运行包不同。
- 藏品拾遗使用 atlas 的候选配图地址，图片归属待核验。无可用图片时仍可查阅记录。

运行 `npm --prefix frontend run build`，启动后访问 `/overview`、`/overview?view=1` 和 `/overview?view=2`。图片、数据库、原始表和本地运行包不提交。

修改展厅控制器时编辑 `frontend/exhibition/overview.js` 和 `frontend/scripts/restore-exhibition.mjs`，再执行 `node frontend/scripts/restore-exhibition.mjs` 并核对生成差异。
