# 支付入口上线记录

2026 年 12 月 16 日 11 时 50 分 27 秒 UTC，后端与账号网站已切换到 `20261216-payment-entry`。北京时间与新加坡时间为当日 19 时 50 分 27 秒。付费环境开关与数据库开关均保持关闭。

## 入口与交付范围

此前账号网站的购买导航依赖支付开关，后台也缺少独立支付导航。写作端没有连接新账号网站。本轮补齐以下入口。

| 位置 | 入口 | 路径与行为 |
| --- | --- | --- |
| 账号网站侧栏与页面搜索 | 会员与积分 | `/purchase`，付费关闭时仍可访问 |
| 账号网站侧栏与页面搜索 | 我的订单 | `/orders`，付费关闭时仍可访问 |
| 后台成员与权益 | 支付管理 | `/admin/payment`，需 `billing.view` 权限，独立加载支付接口 |
| 后台会员与积分 | 打开支付管理 | 从 `/admin/billing` 链接到独立管理页面 |
| 写作端设置的账号页与手机账号页 | 会员与积分、我的订单 | 新标签页访问正式账号网站，URL 不携带令牌，沿用网站登录 |

正式域名为 `aiwriter.aixoai.com`。简单模式沿用既有导航隐藏行为。写作端本地免费版及 `?backend=0` 不显示网站支付入口。

账号网站与后端已经上线。写作端已完成源码、联网构建和桌面浏览器视觉检查，产物位于 `client/web-connected`。本轮未重新打包或分发桌面 EXE，已安装客户端尚未获得这些入口。手机账号入口由自动化测试覆盖，本轮没有单独进行手机浏览器视觉验收。

## 当前生产部署

| 项目 | 值 |
| --- | --- |
| 连接 | MCP cloudssh 服务器 9，帷云-美国，50.2.59.47 |
| Release | `/opt/aiwriter/releases/20261216-payment-entry` |
| Compose 项目 | `source` |
| 原 Compose 与环境 | `/opt/aiwriter/releases/20261215/source/docker-compose.server.yml`、同目录 `.env.prod` |
| 当前 Compose 覆盖文件 | `/opt/aiwriter/releases/20261216-payment-entry/deployment.override.yml` |
| 后端镜像 | `aiwriter-backend:20261216-payment-entry` |
| 后端容器与端口 | `aiwriter-backend`，`127.0.0.1:18081` → `8081` |
| 后端及后台源码 | release 下的 `source/backend` 与 `source/admin-console` |
| Caddy 配置 | `/opt/caddy/Caddyfile` |
| 当前网站目录 | `/data/aiwriter/releases/20261216-payment-entry`，位于 `caddy_data` 卷 |
| 旧网站目录 | `/data/aiwriter/releases/20261216-console` |
| 数据库 | Flyway V45 成功，`payment_settings.enabled=false` |
| 后端支付环境变量 | `AIWRITER_BILLING_ENABLED=false` |
| 支付回调站点根地址 | `https://aiwriter.aixoai.com` |

生产数据库、Redis、JWT、加密主密钥、管理员密码及现有数据卷沿用既有配置。只重建后端容器，PostgreSQL、Redis 与其他站点未重新部署。Caddy 只替换 writer 的根目录，保留配置文件 inode，校验后 reload。

新目录保留旧版本的带哈希资源，已打开页面仍能加载原资源。5 个公网 HTML 路径均返回 `Cache-Control: no-cache`。未带哈希文件沿用现有 HTML 缓存处理，带哈希资源在源站长期缓存。

## 构建与传输校验

本地完成后端打包和 Vue 构建。服务器没有运行 Maven。原 SSH 私钥认证不可用，本轮继续通过已授权的 MCP cloudssh 上传，未修改服务器认证方式。

为减少传输量，以原生产 JAR 为基线上传 36 个变化条目，并按清单重组。最终运行 JAR 的 503 个文件条目逐项 SHA256 与本地完整构建一致，补齐 73 个 ZIP 目录条目，嵌套依赖 JAR 使用 ZIP_STORED。外层 ZIP 字节不同，因此本地与运行 JAR 的整体哈希分别记录。

| 产物 | 字节数 | SHA256 |
| --- | --- | --- |
| 本地完整 JAR | 60173513 | `da489384d819cf3c3a76aee48b48143ea2c14dba33b5fa32b69bfe394ffc6c39` |
| 实际运行 JAR | 60159367 | `35122ab35073589042e98cf31812ba0b0da63937be7d9c22b29762c67016db63` |
| 原生产 JAR | 见服务器备份 | `7d75a19943fa995d960bd4fde7f1973d9ed5704c1eb1dc1a2954afb2c1ea49bd` |
| 上传发布包 | 3728976 | `56c9d62b7676aa17cdd05b1542d3ef02b88ec7debe0c1940e0eb190a7e41f89f` |

首次重组缺少目录条目，在隔离容器启动时出现主类加载失败。补齐目录条目后重建镜像，隔离验证全部通过后才切换生产。生产容器内 `/app/app.jar` 的哈希已再次核验。

## 验收证据

- 后端完整测试 158 项通过，Vue 完整测试 387 个文件共 2951 项通过。补齐导航后，5 个相关文件共 48 项通过，类型检查、ESLint 与最新生产构建通过。
- 从生产备份恢复隔离数据库，先验证 V44 升级 V45。隔离后端健康，管理员配置、渠道与订单接口均返回 200，两个支付开关均关闭。
- 正式库迁移到 V45 成功。切换后仍为 1 位用户、0 笔订单、0 个旧支付事件。
- 2026 年 12 月 16 日 11 时 54 分 38 秒 UTC，公网首页、登录、会员、订单和支付管理 5 个路径均引用 `/assets/index-YNUw-UW9.js`。
- 120 个非 HTML 资源的公网响应 SHA256 与构建清单一致。Cloudflare 会改写 HTML，HTML 使用入口引用核验。
- 公网用户与管理支付接口均通过 Bearer 鉴权验证。环境、数据库配置与对外支付状态均为关闭，渠道与订单列表为空。
- 认证后请求创建订单返回 HTTP 503，错误码为 `BILLING_DISABLED`，没有生成订单或调用支付渠道。
- 已有管理员浏览器会话成功打开正式 `/admin/payment`，侧栏、页面搜索、独立渠道与订单面板均显示。页面显示用户下单关闭、服务器开关关闭和支付配置未启用。
- 正式 `/purchase` 显示付费尚未开放，`/orders` 正常显示订单空状态，浏览器未捕获错误或警告。
- 写作端桌面浏览器实际显示“会员与订单”区块，两个地址和 `noopener noreferrer` 已核验。
- 临时验证容器、隔离数据库和包含临时运行环境的 `verify.env` 已清理，本地预览进程已停止。

结构化记录位于本地 `output/payment-migration` 与服务器 release 根目录，包括 `activation.json`、`jar-verification.json`、`public-verification.json` 和 `cleanup-verification.json`。完整本地测试证据见 [支付模块验收记录](../../docs/PAYMENT_MODULE_VERIFICATION.md)。

公网接口检查使用服务器上的既有签名密钥生成短期测试令牌，令牌与私钥均未输出，未重设管理员密码。浏览器验收使用已有登录会话。没有配置真实商户，也没有提交真实付款、到账核验或退款。

## 备份与回退

release 的 `backup` 目录保留原 JAR、环境文件、Compose、Caddy 配置、切换前数据库备份与 JAR 清单。首轮数据库备份为 147838 字节，切换前又创建 `aiwriter-pre-switch.sql`。旧镜像已标记为 `aiwriter-backend:before-payment-entry`。

后端回退使用同一项目、环境和数据卷，并明确指定旧镜像覆盖文件。

```bash
docker compose --project-directory /opt/aiwriter/releases/20261215/source -p source --env-file /opt/aiwriter/releases/20261215/source/.env.prod -f /opt/aiwriter/releases/20261215/source/docker-compose.server.yml -f /opt/aiwriter/releases/20261216-payment-entry/rollback.override.yml up -d --no-deps --no-build backend
```

恢复当前发布使用相同命令，将最后一个覆盖文件改为 `deployment.override.yml`。未来正常更新也需要显式传入当前覆盖文件，避免 Compose 重新使用原来的构建配置。

网站回退时读取最新 `/opt/caddy/Caddyfile`，仅把 writer 的根目录替换回 `/data/aiwriter/releases/20261216-console`。先在临时文件验证候选配置，再用 `r+` 原地写入和截断，保持 inode，随后执行以下检查和重载。不要用重命名替换这个单文件 bind 的宿主文件。

```bash
docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
curl -fsS http://127.0.0.1:18081/actuator/health
```

代码回退保留 V45 的新增表和字段，不自动恢复数据库备份。生产数据库恢复需另行核对切换后数据，不能用本次回退命令覆盖。

## 尚未完成的商户能力

当前只支持整单退款。微信公众号 OAuth 与 OpenID 获取尚未实现。易支付未知退款结果需要商户人工核对。历史订单绑定下单时的验签配置，商户密钥轮换需要验证历史通知的过渡行为。SMTP 和真实商户联调仍待配置。以上事项均未通过本轮上线宣称完成。
