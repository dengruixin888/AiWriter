# WriterX (AiWriter) 海外生产环境部署与运维手册

当前生产部署于 2026 年 12 月 16 日完成，使用 MCP cloudssh 保存的服务器 9（帷云-美国，50.2.59.47），域名为 `aiwriter.aixoai.com`。后端源码位于 `/opt/aiwriter/releases/20261215/source`，使用该目录的 `docker-compose.server.yml` 和 `.env.prod`，项目名为 `source`。已有 Caddy 负责 HTTPS，后端绑定 `127.0.0.1:18081`。新版后台源码位于 `/opt/aiwriter/releases/20261216-console/source/admin-console`，前端位于 `caddy_data` 卷的 `/data/aiwriter/releases/20261216-console`。支付保持关闭，SMTP 尚未配置。所有者管理员登录账号为 `admin@aixoai.com`，已验证登录和管理权限。初次配置见 [域名部署记录](../ops/caddy/writer-domain-fix.md)，当前后台的备份、缓存配置及验收见 [后台重构发布记录](../ops/caddy/console-redesign-20261216.md)。下文提供通用部署示例。

本手册专门面向海外云主机（如 AWS EC2、DigitalOcean Droplet、Hetzner、阿里云国际站等）提供标准化部署流程。

---

## 1. 服务器配置推荐

- **操作系统**：Ubuntu 22.04 LTS / Debian 12
- **最低配置**：2 vCPU / 4GB 内存 / 40GB SSD
- **推荐配置**：4 vCPU / 8GB 内存 / 100GB SSD（支撑更高并发长篇同步与后台任务）
- **预装环境**：Docker 24+ & Docker Compose v2+

---

## 2. 域名与 DNS 解析配置

请在您的域名服务商（如 Cloudflare、Namecheap、GoDaddy）添加两条 A 记录：
- `api.yourdomain.com` -> 指向海外服务器公网 IP
- `admin.yourdomain.com` -> 指向海外服务器公网 IP

> [!TIP]
> 强烈推荐在域名服务商处将 Nameserver 接入 **Cloudflare** 并开启 CDN 代理（橙色小云朵），可自动获得免费 SSL 证书、DDoS 防护及全球 Anycast 边缘加速。

---

## 3. 部署步骤

### 步骤 1：克隆/上传工程代码到服务器
```bash
# 登录服务器后进入工作目录
mkdir -p /opt/writerx && cd /opt/writerx

# 上传源码包或通过 Git 检出
git clone <your-private-repo-url> .
```

### 步骤 2 准备配置和前端产物

新环境可执行 `node ops/generate-secrets.mjs` 生成 `.env.prod`。已有部署请沿用原有密钥，另行备份 `AIWRITER_ENCRYPTION_KEY`、数据库和技能文件。默认开启邮箱验证，需要配置可投递的 SMTP 和发件地址。SMTP 拒收验证邮件时，注册事务回滚并返回 `VERIFICATION_DELIVERY_FAILED`，恢复投递后可用同一邮箱重新注册。启动后注册并验证首位管理员的邮箱，再设置 `AIWRITER_BOOTSTRAP_ADMIN_EMAIL` 并重启后端。确认授权后清空该变量。已有管理员时初始化会跳过。

```bash
cd admin-console
pnpm install --frozen-lockfile
pnpm run build
cd ..
docker compose --env-file .env.prod -f docker-compose.prod.yml config --quiet
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

基础网关监听 80，适合接在已终止 TLS 的代理后。需要网关自身处理 HTTPS 时，在 `.env.prod` 中配置 `AIWRITER_TLS_CERT` 和 `AIWRITER_TLS_KEY`，分别指向宿主机上的证书链与私钥文件。部署时同时加载 TLS 覆盖文件。

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.tls.yml up -d --build
```

检查 `/healthz`、`/actuator/health`、`/admin/ops` 和 `/assets/` 下的入口资源。`admin-console/dist` 挂载为站点根目录。`docker-compose.server.yml` 仅在本机 18081 上发布后端，适合已有反向代理的服务器。

## 4. 升级存量数据库

更新前暂停写入，保存数据库全量备份，在副本上执行迁移并核对订单及书稿。对尚未执行 V27 的历史库，`beforeMigrate.sql` 会在 V27 删除旧表前归档订单、支付事件、会员和相关账本。默认数据库使用 `aiwriter_pre_v27` schema，其他 schema 使用自身名称追加 `_pre_v27`。迁移账号需要创建 schema 的权限。归档仅供核对，历史账单不会自动重新结算。已经执行 V27 且旧表已删除的数据库需要从迁移前备份找回历史订单。

V41 重建可选订单接口依赖的表和价格字段。V42 将旧同步日志中的文件写入项目文件树，保留较新的文件编辑。建议核对嵌套章节、删除记录、导出文本和同步游标。

## 5. 可选支付

默认 `AIWRITER_BILLING_ENABLED=false`，支付和订阅菜单关闭，订单及回调服务返回 `BILLING_DISABLED`。本地免费写作版独立关闭平台支付。

开启前先为可售套餐设置经确认的 `price_minor` 和 `currency`。价格为零时服务拒绝建单。配置 `AIWRITER_BILLING_CHECKOUT_URL` 为已接入商户的 HTTPS 收银台，并提供 `AIWRITER_BILLING_WEBHOOK_SECRET`。收银台收到 `order_id` 和 `provider` 参数后需从可信订单记录取价并完成真实支付。后端接收商户网关转换后的事件，`/api/v1/billing/webhooks/{provider}` 使用 `X-Provider-Signature` 对原始请求体做 HMAC-SHA256 校验。事件字段包括 `eventId`、`orderId` 和 `status`。爱发电另需 `AIWRITER_AFDIAN_TOKEN`，通过 `X-Afdian-Token` 校验。请在隔离环境验证支付回调、重试和账单后再开启正式渠道。

## 6. 日常运维与数据备份

### 自动数据库备份
在服务器 crontab 中配置每天凌晨 3 点自动全量冷备：
```bash
0 3 * * * docker exec aiwriter-prod-postgres pg_dump -U aiwriter aiwriter | gzip > /opt/writerx/backups/aiwriter_$(date +\%Y\%m\%d_\%H\%M\%S).sql.gz
```
建议使用脚本将压缩备份自动同步到 Amazon S3、Cloudflare R2 或 Backblaze B2 等离线对象存储。
