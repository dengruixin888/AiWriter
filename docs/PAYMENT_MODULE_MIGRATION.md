# 支付模块移植记录

2026 年 12 月 16 日。实现位于 `backend` 和 `admin-console`。本次以本地 `E:/sub2api` 为参考，将渠道能力接入 AiWriter 的 Java 21、Spring Boot、UUID 订单、SVIP 和积分账本。来源信息见 `THIRD_PARTY_NOTICES.md`。

## 交付范围

| 能力 | 当前实现 |
| --- | --- |
| 渠道 | 易支付、支付宝、微信支付 APIv3、Stripe、Airwallex |
| 收银台 | 二维码、HTTPS 跳转、Stripe Payment Element、Airwallex Checkout、已有 OpenID 的微信 JSAPI |
| 用户订单 | 服务器定价、幂等创建、UUID 归属检查、订单查询、主动查单与取消 |
| 权益 | SVIP 30 天续期、到期时间衔接、月赠积分、充值包积分 |
| 通知 | 原始报文验签、渠道与商户绑定、金额币种核对、交易号和事件去重 |
| 补偿 | 收款记录与权益事务分离、失败补发、定时查单、迟到付款确认 |
| 管理 | 加密渠道配置、开关、回调地址、订单查询、权益重试、复核后整单退款与退款查单 |

新购买页不包含微信公众号 OAuth 与 OpenID 获取流程。微信默认使用桌面 Native 或移动端 H5，JSAPI 接口接受调用方提供的 OpenID。

## 关闭付费与配置

新订单需要环境开关和数据库开关同时开启。V45 的 `payment_settings.enabled` 默认 `false`，环境变量 `AIWRITER_BILLING_ENABLED` 也默认 `false`。本次移植保持关闭。关闭新下单后，已存在订单的验签、查单、退款和权益补偿继续可用。

| 环境变量 | 用途 | 默认值 |
| --- | --- | --- |
| `AIWRITER_BILLING_ENABLED` | 允许开放新支付订单 | `false` |
| `AIWRITER_PAYMENT_PUBLIC_URL` | 对外回调与支付返回地址的站点根地址 | `https://aiwriter.aixoai.com` |
| `AIWRITER_PAYMENT_RECONCILE_MS` | 后台查单间隔，毫秒 | `60000` |
| `AIWRITER_ENCRYPTION_KEY` | 既有服务端配置加密主密钥 | 生产环境须沿用已配置的值 |

渠道配置在所有者管理员的“支付管理”页面 `/admin/payment` 维护，入口位于后台“成员与权益”分组。其他管理员按 `billing.view` 等现有权限查看或处理订单。渠道私钥、API Key、验签密钥和收银台数据通过 `SecretCryptoService` 加密保存。管理接口返回已配置密钥的字段名，省略密钥值。编辑时省略未修改字段会保留原值。加密主密钥与数据库备份需要一起妥善保管。

支付宝与微信结算币种为 CNY。充值包沿用 AiWriter 当前的 CNY 数据模型。会员方案与渠道必须同币种，不进行换汇。金额使用最小货币单位整数，前端不提交购买金额或赠送积分。

## 数据迁移与一致性

Flyway `V45__payment_channels.sql` 新增渠道实例、配置版本、支付收件记录、唯一权益记录、退款记录和总开关。订单增加渠道快照、渠道修订版、商户订单号、收银台密文、权益状态与处理租约。商户订单号使用 32 位小写十六进制字符串，兼容微信长度限制。

订单保存当时的渠道配置、价格和赠送积分。修改或停用渠道不会改变历史订单。支付事件先独立提交，再在同一事务内锁定用户与订单、写入唯一权益记录、发放积分或续期，并更新完成状态。事务失败后可以安全补发。原 HMAC 回调仅能处理未绑定新渠道实例的历史订单。

Stripe 和 Airwallex 使用固定账户回调路径 `/api/v1/payment/webhook/{accountId}`。服务端先按报文中的商户订单号查找该账户下的订单，再使用订单保存的原始渠道快照验签。订单号仅用于定位，只有完整验签与交易核对通过后才会确认收款。已有带版本路径继续兼容这两个渠道。易支付、支付宝和微信使用逐单传递的 `/api/v1/payment/webhook/{accountId}/{revision}`，旧配置版本继续保留。

用户创建订单必须发送 `Idempotency-Key`。重试相同购买应继续使用该键，修改商品、渠道或支付方式后使用新键。同一用户最多保留 5 笔未过期待支付订单。取消或过期后收到真实付款仍会确认到账。已退款订单收到重复付款通知不会再次发放权益。

后台任务每轮最多处理 10 笔订单。同一订单通常至少间隔 2 分钟查单，待支付、取消和过期订单的自动查单窗口为创建后 3 天。超出自动窗口仍能手动查单。关闭付费开关不停止历史订单补偿。

## 退款边界

退款沿用已有 `REFUND_REQUEST` 独立复核流程，复核通过后再向渠道提交整单退款。当前不支持部分退款。确认退款成功后，积分冲销与会员剩余时间扣减在一个事务内完成。后续续费订单的权益区间会相应前移，保留其购买时长。已消耗积分仍按原发放额冲回，余额可能成为负数。

退款不因请求超时就被视为失败。对支持退款查询的渠道，使用稳定商户退款号恢复，并仅在明确未受理且渠道支持幂等时使用同号重试。易支付没有通用的关单和退款查询协议，未知退款结果需要在商户后台人工核对，系统不会自动再次汇款。

通过核对的渠道退款结果独立加密落库，再执行本地权益冲销。已保存成功结果时，服务重启或本地事务失败后的重试只恢复本地结算，因此也能恢复已明确成功的易支付退款。渠道返回失败后仍可查询，系统不会自动创建另一笔退款。

## API

所有用户和管理接口沿用现有 Bearer 鉴权。订单与渠道 ID 为 UUID。

| 方法与路径 | 用途 |
| --- | --- |
| `GET /api/v1/payment/config` | 支付状态、有效渠道、会员方案与积分包 |
| `POST /api/v1/payment/orders` | 幂等创建订单 |
| `GET /api/v1/payment/orders/my` | 当前用户分页订单 |
| `GET /api/v1/payment/orders/{id}` | 当前用户订单详情 |
| `POST /api/v1/payment/orders/{id}/verify` | 主动查单并补偿 |
| `POST /api/v1/payment/orders/{id}/cancel` | 取消待支付订单 |
| `GET/PUT /api/v1/admin/payment/config` | 管理支付开关 |
| `GET/POST /api/v1/admin/payment/providers` | 列出或创建渠道实例 |
| `PUT/DELETE /api/v1/admin/payment/providers/{id}` | 更新或停用实例 |
| `GET /api/v1/admin/payment/orders` | 全部订单分页 |
| `GET /api/v1/admin/payment/orders/{id}` | 管理订单详情 |
| `POST /api/v1/admin/payment/orders/{id}/verify` | 管理查单 |
| `POST /api/v1/admin/payment/orders/{id}/retry` | 重试已付款订单的权益发放 |
| `POST /api/v1/admin/payment/orders/{id}/refund` | 执行已复核整单退款 |
| `POST /api/v1/admin/payment/orders/{id}/refund/query` | 退款查单与本地结算恢复 |
| `POST /api/v1/payment/webhook/{accountId}` | Stripe 与 Airwallex 固定账户回调 |
| `POST /api/v1/payment/webhook/{accountId}/{revision}` | 带版本的原生渠道回调，易支付也接受 GET |

创建请求示例，其中 `plan_key` 和 `product_key` 二选一。

```json
{
  "plan_key": "svip",
  "provider_id": "渠道实例 UUID",
  "method": "alipay",
  "mobile": false
}
```

分页参数为 `page`、`page_size`，订单列表可按 `status` 过滤。响应使用 `amount_minor`、`currency`、`status` 和 `fulfillment_status`。只有 `PAID` 且 `COMPLETED` 才表示付款与权益均完成。

## 发布与验收

生产更新应先备份数据库与现有环境文件，在本地构建后端 JAR 和前端资源，再按云端运维记录发布。V45 包含新增表和订单字段，旧版本代码回退不会自动撤销这些字段。发布期间继续保持 `AIWRITER_BILLING_ENABLED=false`，并核对 `GET /api/v1/settings/public` 中的 `payment_enabled=false`。

实现验证使用模拟渠道响应、真实本地隔离 PostgreSQL 和本地浏览器。它覆盖本地协议处理和业务一致性。没有真实商户凭据，因此尚未完成商户沙箱、实际付款、实际到账或实际退款验证。

2026 年 12 月 16 日完成的完整验证包括后端 158 项测试、前端 387 个测试文件共 2951 项测试、生产构建及本地浏览器检查。补齐入口后，另有 5 个相关前端测试文件共 48 项通过，详情见 [支付模块验收记录](PAYMENT_MODULE_VERIFICATION.md)。

2026 年 12 月 16 日 11 时 50 分 27 秒 UTC 已切换生产后端与账号网站。发布前在隔离的生产数据库副本验证 V44 升级 V45，正式数据库随后完成 V45，后端健康检查通过。环境开关和数据库支付配置均保持 `false`，原有数据、密钥与数据卷保留。公网 120 个非 HTML 资源哈希、5 个 HTML 路径、认证支付接口与关闭下单检查通过，正式管理员浏览器已确认支付管理入口、会员页和订单页。发布、备份与回退记录见 [支付入口上线记录](../ops/caddy/payment-entry-20261216.md)。

后端继续使用 `/opt/aiwriter/releases/20261215/source` 的 Compose 文件、`.env.prod` 和 `source` 项目。当前镜像为 `aiwriter-backend:20261216-payment-entry`，由 `/opt/aiwriter/releases/20261216-payment-entry/deployment.override.yml` 指定。后续重建或更新后端时须同时传入原 Compose 与此覆盖文件，避免恢复到旧镜像。发布源码位于新 release 的 `source/backend` 和 `source/admin-console`。Caddy 的账号网站根目录已切换至 `/data/aiwriter/releases/20261216-payment-entry`。

账号网站侧栏和页面搜索在付费关闭时仍展示“会员与积分” `/purchase` 与“我的订单” `/orders`，购买页明确显示尚未开放并禁用创建订单。后台通过 `/admin/payment` 独立加载渠道与订单管理。简单模式沿用原有的导航隐藏行为。

写作端“设置 → 账号”和手机端账号页增加上述两个网站入口，使用新标签页和网站正常登录流程，链接不携带令牌。本地联网构建已完成浏览器视觉检查，构建产物位于 `client/web-connected`。本次没有生成或发布新的桌面 EXE，已安装客户端需要后续版本更新才能获得入口。

回调验签密钥轮换时，历史订单仍使用下单时保存的验签密钥。若渠道只使用新密钥签署历史订单通知，服务端会拒绝该通知，仍可通过历史配置主动查单。商户接入时需要验证渠道密钥过渡行为，确保旧凭据在历史订单处理完成前仍然可用。
