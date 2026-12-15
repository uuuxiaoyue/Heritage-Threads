# 协作与联调

人工验收后由团队决定提交、推送。五人以同一 develop-v2 提交和清单版本为起点。

| 负责人 | 建议分支 | 入口及任务 |
|---|---|---|
| 韩睿轩 | feat/shared-tools | frontend/src/app、components、stores、visualization，详情、局部观察、双器对照、联动、集成部署 |
| 谭舒月 | feat/overview | frontend/src/pages/overview，总览构图与材质等专题统计 |
| 韩若惜 | feat/explore | frontend/src/pages/explore，文明嵌合、纹片、重组、纹样专题 |
| 姜雅文 | feat/exchange | frontend/src/pages/exchange，案例与证据研究及呈现 |
| 何亚熹 | feat/data | backend、pipeline、data，优先核查 1038 条材质缺失，记录依据，无依据保留未知 |

页面负责人替换各自 Page.vue 的 Study。用 useCatalog() 取得 index、id 和 detail，调用 select(main_id) 定位，设置 open=true 查看详情。Picture 接收 Detail 类型的 item。保留目标范围外选择并提示。不要用 caption 长期判断正式案例成员资格。各自管理专题归并、布局与交互。

公共需求先提供具体使用场景和数据样例，商定语义后同步更新后端响应、src/api、契约与测试。不要改动其他人的页面。合并前核对本地构建、跨页定位和异常状态。

资源由何亚熹通过获准的内部渠道另行分发。核对同一 manifest，按 README 放置并校验。原始资源和生成包不入 Git，禁止公开发布未确认许可图片。其他成员环境需分别实测。

本轮韩若惜参与公共视觉与原创导航方案确定、研究边界和框架要求整理，组织 AI 辅助实施与本地验证。代码生成及本轮自动化测试由 Codex 执行。旧研究与其他成员后续成果分别记录。
