# 支付模块验收记录

2026 年 12 月 16 日完成本地代码移植验收，并于当日 11 时 50 分 27 秒 UTC 切换生产后端与账号网站。工作区为 `E:/AiWriter`，参考源码为 `E:/sub2api`。未配置真实商户，环境开关和数据库支付配置均保持 `false`。生产迁移、公网资源和接口、线上浏览器最终验收均已通过。

## 自动化验证

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 完整后端测试与打包 | 158 项通过，0 失败、0 错误、0 跳过 | `output/payment-migration/backend-tests.log` |
| 数据库迁移 | 全新数据库及历史升级至 V45 通过，包含 Spring HTTP 验收 | `DatabaseMigrationIntegrationTest` |
| 支付核心数据库测试 | 18 项通过，使用隔离 PostgreSQL 与模拟渠道 | `PaymentModuleIntegrationTest` |
| 月赠积分并发 | 2 项通过，验证等待退款锁并重查提交状态 | `PaymentMonthlyGrantIntegrationTest` |
| 渠道协议与回调路由 | 国内渠道 14 项、国际渠道 26 项、回调路由 14 项通过 | 后端完整测试日志 |
| 完整前端测试 | 387 个文件共 2951 项通过 | `output/payment-migration/frontend-tests.log` |
| 入口补充验证 | 5 个相关文件共 48 项通过，覆盖导航、搜索、支付页独立加载与关闭下单 | 相关 Vitest 测试与本轮命令退出码为 0 |
| 生产前端构建 | 国际化检查、Vue 类型检查与 Vite 构建通过 | `output/payment-migration/frontend-build.log` |
| 入口更新后生产构建 | Vue 类型检查与 Vite 构建通过，共 121 个前端文件 | `output/payment-migration/entry-frontend-build.log` |
| ESLint | 支付界面、API、布局与路由涉及文件通过 | 本轮命令退出码为 0 |
| 差异格式 | `git diff --check` 通过 | 只有既有换行符转换提示 |
| 本地 HTTP 验收 | 6 项通过 | `output/payment-migration/local-api-checks.json` |
| 写作端入口 | 联网版与本地版构建、入口、作者中心、桥接与本地版隔离测试通过 | `client/scripts/test-payment-entries.mjs` 等相关脚本 |

后端打包于 18:10:14（UTC+8）完成。最后一轮完整前端测试于 18:41:03（UTC+8）开始，2951 项均通过。最终前端构建随后完成。

## 本地浏览器验收

浏览器连接回环地址上的真实 Spring Boot 服务与临时 PostgreSQL，使用专门创建的本地管理员和作者账号。渠道数据均为停用草稿，订单为合成验收数据。

- 管理页显示用户下单关闭、服务器开关关闭及支付配置未启用。
- 编辑渠道时，已保存私钥和验签密钥保持空白，并提示留空保留原值。修改名称后回调地址保持稳定。
- 未选择支付方式时，页面阻止保存并显示有效提示。
- 按 Escape 关闭渠道抽屉后，焦点返回编辑按钮。
- 购买页显示 SVIP 与积分包的服务端价格，提示付费尚未开放，购买按钮禁用。
- 付费关闭后历史订单仍可访问，列表链接携带完整 UUID，详情正确展示人民币金额与状态。
- 作者顶部显示从积分接口读取的 `0 分`，购买页标题为“会员与积分”，订单详情标题为“支付订单”。
- “我的订单”在付费关闭时仍保留导航入口。

浏览器没有提交真实付款、退款或渠道查单。尚未验证真实 Stripe、Airwallex SDK 收款或微信授权链路。

入口补齐后，账号网站侧栏与页面搜索均保留“会员与积分” `/purchase` 和“我的订单” `/orders`。后台“成员与权益”增加“支付管理” `/admin/payment`，按 `billing.view` 控制访问，且不依赖会员统计接口加载。购买页在付费关闭时继续禁止创建订单，简单模式沿用既有导航隐藏行为。

写作端本地联网构建已完成桌面浏览器视觉检查。“设置 → 账号”和手机端账号页提供会员、订单网站链接，地址使用 `aiwriter.aixoai.com`，新标签页不携带令牌，首次访问沿用网站登录流程。本地免费版和 `?backend=0` 保持隔离。手机端入口通过自动化测试，本轮未单独进行手机浏览器视觉验收。这些结果适用于 `client/web-connected`，本次未生成或发布新的桌面 EXE。

## 生产切换

2026 年 12 月 16 日 11 时 50 分 27 秒 UTC 已将生产后端和账号网站切换到 `20261216-payment-entry`。生产数据库副本先在隔离环境完成 V44 升级 V45，正式数据库随后完成 V45。后端容器健康检查通过，原有数据、密钥与数据卷保留，环境变量 `AIWRITER_BILLING_ENABLED` 和数据库 `payment_settings.enabled` 均为 `false`。

当日 11 时 54 分 38 秒 UTC 公网验收通过。5 个 HTML 路径均引用最新入口，120 个非 HTML 静态资源的 SHA256 与构建一致。公开支付状态与认证后的用户、管理支付接口符合关闭状态，创建订单返回 HTTP 503 与 `BILLING_DISABLED`。已有管理员浏览器会话成功打开独立支付管理页，并确认侧栏与页面搜索入口、关闭状态及空列表。会员页显示尚未开放，订单页正常加载，未捕获浏览器错误或警告。

最终核验后端、PostgreSQL 与 Redis 均健康，数据库仍为 1 位用户、0 笔订单、0 个旧支付事件。临时验证容器、数据库和环境文件已清理，本地写作端预览已停止。结构化证据见 `output/payment-migration/public-verification.json` 等记录。

后端仍使用 `/opt/aiwriter/releases/20261215/source/docker-compose.server.yml`、同目录 `.env.prod` 和 `source` 项目，发布镜像为 `aiwriter-backend:20261216-payment-entry`。重建或更新后端时应同时传入 `/opt/aiwriter/releases/20261216-payment-entry/deployment.override.yml`。源码位于该 release 的 `source/backend` 与 `source/admin-console`，Caddy 根目录为 `/data/aiwriter/releases/20261216-payment-entry`。详细发布和回退操作见 [支付入口上线记录](../ops/caddy/payment-entry-20261216.md)。

## 构建产物

- 后端为 `backend/target/aiwriter-backend-0.1.0-SNAPSHOT.jar`，大小为 60173513 字节。
- 本地完整后端 JAR 的 SHA256 为 `DA489384D819CF3C3A76AEE48B48143EA2C14DBA33B5FA32B69BFE394FFC6C39`。线上运行文件的校验记录见发布记录。
- 前端为 `admin-console/dist`。
- 配置、API、退款和回调边界见 [支付模块移植记录](PAYMENT_MODULE_MIGRATION.md)。
- 来源提交与许可副本见 [第三方来源说明](../THIRD_PARTY_NOTICES.md)。

## 接入边界

当前支持整单退款，不支持部分退款。新购买页没有微信公众号 OAuth 与 OpenID 获取流程。易支付若在渠道退款完成与结果落库之间中断，需要人工核对，系统不会自动重发退款。

历史订单使用保存的原始配置验签和查单。回调密钥轮换后，若渠道以新密钥签署历史通知，该通知会被拒绝，需要通过有效历史凭据主动查单，并在真实商户联调中验证密钥过渡。

本次已交付本地源码与构建产物，并完成生产 V45 迁移、后端与账号网站切换、公网和线上浏览器验收。真实商户接入与桌面客户端重新打包尚未完成，付费保持关闭。
