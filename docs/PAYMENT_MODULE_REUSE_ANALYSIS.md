**sub2api 支付模块复用分析**

分析日期为 2026 年 12 月 16 日。分析对象为本地 `E:/sub2api` 与 `E:/AiWriter` 的当前工作区。本轮没有修改业务代码、连接线上支付、部署服务或开启付费。

**结论**

sub2api 已有可参考的多渠道支付实现。AiWriter 可以继续复用支付前端，将渠道下单、验签、查单、退款和订单补偿流程移植到现有 Java 后端。支付成功后的处理应接入 AiWriter 的 SVIP 与积分账本。

两项目的技术栈和业务模型不同，完整后端源码不能直接放入 AiWriter 编译。sub2api 使用 Go、Gin 和 Ent，AiWriter 使用 Java 21、Spring Boot 和 JdbcTemplate。独立运行原 Go 支付服务也需要拆除用户、分组、兑换码、订阅、返佣和鉴权依赖，并设计跨服务一致性，因此本轮建议在现有 Java 后端实现对应能力。

**已有实现与复用范围**

| 部分 | sub2api 当前实现 | AiWriter 的迁移方式 |
| --- | --- | --- |
| 渠道 | 易支付、支付宝、微信支付、Stripe、Airwallex | 保留配置语义和接口设计，在 Java 中实现渠道适配 |
| 支付形态 | 跳转地址、二维码、微信 OAuth 与 JSAPI、支付意图 | 继续使用现有前端承接页，统一返回契约 |
| 生命周期 | 待付款、已付款、履约中、完成、失败及退款状态 | 引入收款与权益发放分离的状态，并映射现有订单 |
| 通知校验 | 渠道验签、订单渠道校验、商户与币种快照、金额核对 | 按渠道实现，保留原始请求用于验签 |
| 查单补偿 | 主动查单、过期处理、支付返回恢复 | 移植流程，补上任务和重试记录 |
| 退款 | 申请、渠道退款、处理中、查单确认、权益扣减与失败补偿 | 对接 AiWriter 的退款复核、会员期限和积分流水 |
| 余额与订阅履约 | 兑换码入余额、渠道分组订阅续期 | 改成积分充值包入账及 SVIP 续期、月赠积分 |
| 管理界面 | 渠道实例、订单、套餐和统计 | 接到新版后台的会员与积分页面，沿用当前样式 |

渠道接口见 `E:/sub2api/backend/internal/payment/types.go` 第 210 行，工厂见 `backend/internal/payment/provider/factory.go` 第 10 行。生命周期与履约见 `backend/internal/service/payment_fulfillment.go` 第 144、223、396 行，路由清单见 `backend/internal/server/routes/payment.go`。

**支付前端已经大量存在于 AiWriter**

以路径包含 payment、stripe、airwallex 或 UserOrdersView 的同路径文件为比较范围，两边共匹配 60 个文件，其中 24 个逐字节相同。该范围包含 42 个运行源码或资源文件、18 个测试文件。完全相同的代表包括 `src/api/admin/payment.ts`、`src/components/payment/currency.ts`、`OrderStatusBadge.vue`、`PaymentProviderList.vue` 和 `src/views/auth/WechatPaymentCallbackView.vue`。

AiWriter 副本还有自己的折扣、赠送、支付宝移动端跳转、多币种展示等改动。迁移应保留并审查现有副本，避免整目录覆盖丢失改动。二维码、渠道选择、状态标签、倒计时、支付结果页、SDK 承接页与渠道配置表单可继续使用。套餐卡片中的平台分组、美元额度等业务字段需要改为 SVIP 有效期和积分。

**当前接口尚未连通**

| 契约 | 已有支付前端 | AiWriter Java 后端 |
| --- | --- | --- |
| 创建订单 | `POST /api/v1/payment/orders` | `POST /api/v1/billing/orders` |
| 请求 | `amount`、`payment_type`、`order_type`、数值 `plan_id` | `planKey`、`provider`、必填 `Idempotency-Key` |
| 主键 | 数值订单和用户 ID | UUID |
| 金额 | `amount`、`pay_amount`、`fee_rate` | `amount_minor` 整数分 |
| 支付结果 | `pay_url`、`qr_code`、`client_secret`、`intent_id` | `checkout_url`、`code_url` |
| 管理接口 | `/admin/payment/*` | `/admin/studio/billing` 与复核动作 |
| 权益 | API 账户余额、分组订阅 | `point_entry`、`point_product`、SVIP 会员 |

前端 API 见 `E:/AiWriter/admin-console/src/api/payment.ts` 第 28 行及 `types/payment.ts` 第 183 行。Java 入口见 `backend/src/main/java/com/aiwriter/backend/billing/controller/BillingController.java` 第 10 行。现有积分订单与管理入口见 `admin/StudioController.java` 第 88 行。

旧支付管理路由 `/admin/orders/dashboard`、`/admin/orders`、`/admin/orders/plans` 目前均跳转会员权益页，见 `admin-console/src/router/index.ts` 第 594 行。用户购买入口受 `payment_enabled` 控制。文件存在不代表接口已经实现或页面已经启用。

另有一个需要清理的旧兼容逻辑。`admin-console/src/api/client.ts` 第 175 行会将不存在的 `/admin/payment/config` GET 接口包装成 `enabled=true`。恢复渠道管理时应移除该假成功响应，使用服务端真实配置。

**AiWriter 当前支付后端的实际边界**

`BillingService.java` 第 115 行仅拼接配置的外部收银台 URL，没有调用各渠道下单 API。第 307 行的验签为共享密钥 HMAC 通知协议，第 236 行只在回调包含金额、币种字段时做对应校验。该接口适用于可信收银台转发的内部协议，直接接渠道时需要各渠道的原生验签与必填交易字段校验。

当前已具备用户幂等订单、事件去重、订单行锁、会员有效期和积分流水。迁移应保留这些领域数据，补齐渠道交易号、渠道实例与商户快照、支付与履约状态、退款记录、通知收件记录及后台补偿任务。Java 金额继续使用最小币种整数或 BigDecimal。

当前退款复核通过后仅记录 `refund_requested_at`，见 `admin/StudioActions.java` 第 127 行，尚未调用支付渠道执行退款。

**原项目中需要修正的实现**

以下风险来自源码审查，尚未通过故障注入或并发测试复现。密钥存储格式由保存函数直接确认。

1. 渠道密钥按明文 JSON 存储。`E:/sub2api/backend/internal/service/payment_config_providers.go` 第 538 行的 `encryptConfig` 仅做 JSON 序列化，历史 AES 只用于兼容读取。移植时应使用 AiWriter 的加密服务，并让管理接口继续隐藏密钥。
2. 多 Stripe 实例通知可能未处理就成功应答。`handler/payment_webhook_handler.go` 第 149 行没有从 Stripe 通知提取订单标识，`service/payment_webhook_provider.go` 第 96 行在多实例时拒绝有歧义的 fallback，而 handler 第 90 行对非微信的实例解析错误直接成功应答。应先正确定位并验签，再决定响应策略。
3. 订阅发放存在故障后的重复续期窗口。`service/payment_fulfillment.go` 第 434 行以审计日志判断是否发放，续期与审计写入分开，`payment_stats.go` 第 153 行记录失败只写日志。续期成功但日志未写入、后续流程失败时，重试可能再次续期。应以订单关联的唯一权益发放记录与会员更新组成同一事务。
4. 退款确认存在并发重复扣减窗口。`service/payment_refund.go` 第 401 行先读取状态，再查渠道、扣权益、更新结果，第 480 行用审计日志防重，缺少与扣减统一的状态抢占和事务。应以退款记录唯一键、条件更新或行锁保证一次性扣减。

**建议实施顺序**

1. 统一订单与前端契约，保留 UUID、金额分、SVIP 和积分包，定义渠道接口与支付结果字段。
2. 接通渠道配置、加密保存、下单、扫码或跳转、原生通知、主动查单。先完成一个真实需要的渠道闭环，再扩展其余渠道。
3. 把付款确认接入现有积分账本和会员期限，增加与订单唯一关联的权益发放记录及重试流程。
4. 接通退款复核、渠道退款、退款查询和权益回收，统一退款幂等与并发控制。
5. 将渠道管理、订单详情和统计接入新版后台，清理旧路由与假成功兼容。
6. 验证金额与币种不匹配、重复通知、乱序通知、取消后付款、超时查单、履约失败重试及并发退款。付费开关继续独立控制，完成接入不会自动对外开放收费。

源码仓库的 `E:/sub2api/LICENSE` 标明 GNU LGPL 第 3 版，复制源码时需将来源与许可证纳入迁移记录。此处仅记录仓库标识，没有作分发许可的法律判断。

**本轮验证范围**

AiWriter 的 `mvn -o -Dtest=BillingServiceTest test` 已运行，7 项测试全部通过。这些测试使用数据库 mock，不构成支付渠道或真实到账验证。

sub2api 的 `go test -mod=readonly ./internal/payment/...` 在启动阶段被 Go 版本要求阻止。仓库要求 Go 1.26.4，本机为 1.26.2，本轮没有下载工具链或运行其测试。因此本分析对原项目可靠性的结论以源码证据为限。
