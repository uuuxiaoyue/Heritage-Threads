# Heritage-Threads 开发约定

- 正式入口为 frontend/src、backend/app 和 pipeline。历史 docs/references、旧提交和旧分工仅供研究参考。不得引入旧前端或依赖其他仓库的路径。
- Vue 3、TS、Pinia、Vue Router 与 FastAPI、只读 SQLite。原始 Excel、RAR、原图只读，禁止提交原始文件、媒体、数据库和个人环境配置。
- 字符串 main_id 是唯一器物身份。普通 ID、馆藏号、图片 ID 各自独立。字段保留来源与状态，缺失保留原值，推测和史料区分。不得凭相似度断言传播或未经核验补齐信息。
- 三页自由构图。使用墨色展厅变量与原创 SVG 导航。只有业务选择跨页共享，动画与视口在本地清理。
- 韩睿轩维护公共前端、研究工具和集成。谭舒月负责 overview，韩若惜负责 explore，姜雅文负责 exchange，何亚熹负责数据和服务。共享契约改动先协调，同步 Pydantic、TS、文档与测试。
- develop-v2 集成，按功能开分支。保护未提交工作，不擅自提交、推送、合并、重置或发布。
- 按 README 验证构建、后端测试和相关页面。数据改动另跑清单检查，说明未测范围。
