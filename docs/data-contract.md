# 数据契约 v1

以 data/manifests/dataset.json 为本地数据基准，API 独立版本为 v1。当前 raw-v1-974f4a246f 对应固定 Excel 和 RAR 及五件样本清单。变更原始基线需审核并改版本。运行中不修改 SQLite。

objects.main_id 是 TEXT 主键。source_id 直接保留来源名称，source_object_id 是可重复的普通 ID，museum_ref 是馆藏索引。excel_row 指向 Sheet1。raw JSON 保存 28 个字段、原数值、空字符串、占位符和 null。材质、技法原文不拆分。界面将空值和“——”显示为未记录，仅为显示策略。年代、分词、分类、地点及修订口径均未冻结。

| GET /api/v1 下的路径 | 响应 |
|---|---|
| /health | status、database、ready、data_version、objects、mapped、available。后两项为已关联数与三档文件均存在的数量 |
| /objects | total、data_version、items。每件包含 main_id、source_id、source_object_id、museum_ref、name、material_raw、caption、image_id、thumb |
| /objects/{main_id} | 单项加 excel_row、raw、images 数组。图片含独立 image_id、source_url、credit_line、rights_status |
| /images/{image_id}/{variant} | thumb、preview、original 三档 JPEG，仅本地研究 |

列表和详情同时提供 date_raw、category_raw、technique_raw、location_raw，分别对应原表年代、分类_EN、技法_EN、来源地。字段可为 null，原表占位符原样保留。规范词和年代区间尚未纳入正式接口。

数据库未就绪返回 503，记录或资源不存在为 404，拒绝访问为 403，非法规格为 422。OpenAPI 见 /docs。名称 caption 来自初始案例，原表名称仍可查。无可展示图片时 thumb 为 null，images 为空，不代表藏品没有图片。

images.origin 为 RAR 条目路径或历史 Demo 版本。RAR 4312 条中 pending 4221、ambiguous 91（45 组）、verified 0。官方说明 4321 张，多 9 张，原因未知。独立 Demo 资源 verified 5，仅确认样本身份，非公开许可。object_images 记录证据、复核方与链接，允许多图，未确认时无关联行。后续可记录 unmatched。严禁从普通 ID 直接拼图。原图指样本 JPG 原文件，并非馆方最高分辨率母版。

全量、候选、已核验纹样和有历史证据的案例需独立统计。后续多值属性、纹样、地点角色、案例关联与多条证据分别增加关联表。保留原文、出处、不确定性与核验状态。当前没有正式语义字段或证据库。
