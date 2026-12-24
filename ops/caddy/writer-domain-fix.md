# aiwriter.aixoai.com 部署记录

2026 年 12 月 16 日后台重构版本已发布，当前站点根目录为 `/data/aiwriter/releases/20261216-console`。新版后台源码、验证结果、缓存策略及回退路径见 [后台重构发布记录](console-redesign-20261216.md)。以下保留初次部署记录。

2026 年 12 月 16 日通过 MCP cloudssh 完成美国帷云服务器部署和公网验收。保存的服务器编号为 9，名称为帷云-美国，公网地址为 50.2.59.47。正式域名为 `aiwriter.aixoai.com`，Cloudflare 代理保持开启。

已将 Caddy 的站点域名由 `writer.aixora.com` 修正为 `aiwriter.aixoai.com`。候选配置通过 Caddy 校验后，备份原文件，原位写入并平滑重载。Let’s Encrypt 证书签发成功，公网 HTTPS 与直接连接源站的 HTTPS 都通过可信证书校验，HTTP 请求返回 301 并跳转 HTTPS。

API 和健康检查分别由独立的 `handle` 处理，页面回退位于兜底 `handle` 中。前端文件已从容器可写层复制至 Caddy 的持久化卷 `caddy_data`，站点根目录为 `/data/aiwriter/releases/20261215`。重新创建 Caddy 时沿用该卷。保留宿主机发布目录可重新复制静态资源。

已复现 HTTPS 登录来源检查返回 403 的问题，并在后端 Compose 环境中设置 `SERVER_FORWARD_HEADERS_STRATEGY=framework`。重建后端容器后，同源登录请求正常进入参数校验，注册、登录和 JWT 鉴权均实测通过。现有数据库、Redis、JWT 和加密密钥沿用部署生成的值。

部署路径如下。

- 源码和 Compose 位于 `/opt/aiwriter/releases/20261215/source`，Compose 文件为 `docker-compose.server.yml`，项目名为 `source`。
- 生产环境文件为发布目录下的 `.env.prod`，权限为 600。密钥未写入本记录。
- 后端仅绑定 `127.0.0.1:18081`，PostgreSQL 和 Redis 均未发布宿主机端口。
- Caddy 配置位于 `/opt/caddy/Caddyfile`，单文件绑定至容器的 `/etc/caddy/Caddyfile`。
- Caddy 备份为 `/opt/caddy/Caddyfile.before-writer-20261216T0611`。
- Compose 备份为发布目录下的 `docker-compose.server.yml.before-proxy-20261216T0611`。
- 本目录的 `Caddyfile.writer-aixoai.candidate` 已更新为部署后完整配置的本地副本，包含该服务器其他站点，使用前须核对最新远端文件。

验收结果如下。

- 首页、登录页、注册页、管理路由页面回退和入口 JS/CSS 资源均返回 200，资源类型正确。浏览器登录页显示正常，访问 `/admin/ops` 会跳转登录页。
- `/api/v1/settings/public` 返回 JSON，支付与订阅开关均为 false，邮箱验证为 false，注册为 true。
- `/actuator/health` 返回 UP。后端、PostgreSQL 和 Redis 容器均为 healthy。
- Flyway 共 45 条迁移，版本到 V44，全部成功。
- 使用随机普通账号完成注册、密码登录、JWT 鉴权、令牌刷新、旧刷新令牌拒绝、退出及退出后刷新令牌拒绝。验收账号和级联数据已删除，正常审计记录保留。
- 已登录用户建单和公开支付回调均返回 503 与 `BILLING_DISABLED`，未启用付费。
- 原有 `aixoai.com`、`www.aixoai.com`、`shop.aixoai.com` 和 `tg.aixoai.com` 的公网首页均返回 200。

尚未配置 SMTP，邮箱验证暂时关闭，邮件找回密码未验证。已建立所有者管理员登录账号 `admin@aixoai.com`，账号 ID 为 `9a1f351f-581d-44ba-beff-15ceeaceb8a4`。已验证密码登录、`rootAdmin=true` 和管理概览接口。该邮箱地址暂作登录标识，未进行邮箱所有权验证。初始密码通过聊天交付，未写入部署文档，验收登录的刷新令牌已撤销。真实模型供应商凭据尚未配置，未验证模型生成。此次部署没有发布桌面客户端安装包。

后续运维可在发布目录执行 `docker compose --env-file .env.prod -f docker-compose.server.yml` 的相应子命令，保留项目名、数据卷和当前密钥。更新绑定的 Caddyfile 时，先校验和备份，再保留 inode 原位写入并 reload，避免原子替换导致运行中容器仍读取旧 inode。生产环境文件、数据库和 Caddy 数据卷应一起纳入备份。
