# WriterX (AiWriter) 海外生产环境部署与运维手册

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

### 步骤 2：生成生产安全密钥
在服务器上执行密钥生成工具（需要 Node.js 18+ 或在本地生成后上传 `.env.prod`）：
```bash
node ops/generate-secrets.mjs
```
该脚本会自动生成高强度且格式规范的 `.env.prod`，内容包含：
- RSA 2048 JWT 密钥对（Base64 PKCS#8 & X.509）；
- 64 位 AES 存储加密密钥；
- 强随机数据库、Redis 密码及 Webhook 密钥。

> [!CAUTION]
> 请妥善物理备份 `.env.prod` 中的 `AIWRITER_ENCRYPTION_KEY`。一旦遗失，数据库中所有加密存储的用户凭据均无法解密。

### 步骤 3：构建并启动生产服务栈
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

查看各服务健康状态：
```bash
docker compose -f docker-compose.prod.yml ps
```
正常输出应显示：
- `aiwriter-prod-postgres` (healthy)
- `aiwriter-prod-redis` (healthy)
- `aiwriter-prod-backend` (running / healthy)
- `aiwriter-prod-gateway` (running)

---

## 4. 服务健康检查与验证

在公网或服务器本地执行拨测：

```bash
# 1. 验证后端健康探针
curl -i http://localhost/actuator/health
# 应返回: HTTP/1.1 200 OK, {"status":"UP"}

# 2. 验证敏感端点是否已被网关屏蔽
curl -i http://localhost/actuator/metrics
# 应返回: HTTP/1.1 403 Forbidden

# 3. 验证管理后台静态托管
curl -i http://localhost/admin/
# 应返回: HTTP/1.1 200 OK (HTML 内容)
```

---

## 5. 爱发电 (Afdian) 创作者自动充值 Webhook 对接

当您的爱发电创作者认证通过（获得开发者权限）后，只需简单两步即可全自动打通：

1. **设置爱发电赞助方案的必填信息**：
   - 在赞助方案的【高级选项】中，勾选【需要赞助者提供的信息】，新增表单项：`AiWriter 注册邮箱`（设置为必填）。
   - 用户付款时填写他们的 AiWriter 账号邮箱，该信息会自动随订单通过 `remark` 字段同步给后端。

2. **在爱发电开发者平台配置 Webhook**：
   - 访问 [爱发电开发者后台](https://afdian.com/dashboard/dev)；
   - 复制开发者 `token`，填入服务器 `.env.prod` 的 `AIWRITER_AFDIAN_TOKEN=<your-token>`；
   - 在爱发电 Webhook URL 处填写：
     `https://api.yourdomain.com/api/v1/billing/webhooks/afdian`
   - 点击测试推送，后端将自动解析订单，匹配到对应邮箱账号，瞬间完成 30 天 SVIP 充值与时长自动顺延。

---

## 6. 原生微信支付 / 支付宝 Webhook 回调对接（企业/个体户商户可选）

1. 登录微信商户平台或支付宝商家平台，将异步支付通知回调地址配置为：
   - 微信支付回调：`https://api.yourdomain.com/api/v1/billing/webhooks/wechat`
   - 支付宝回调：`https://api.yourdomain.com/api/v1/billing/webhooks/alipay`
2. 配置签名头：
   - 请求头携带 `X-Provider-Signature: sha256=<HMAC-SHA256>`，密钥对应 `.env.prod` 中的 `AIWRITER_BILLING_WEBHOOK_SECRET`。
3. Webhook 接口内置防重放与幂等落库机制，重复推送会被自动静默接收，保障账单与会员权益发放准确无误。

---

## 6. 日常运维与数据备份

### 自动数据库备份
在服务器 crontab 中配置每天凌晨 3 点自动全量冷备：
```bash
0 3 * * * docker exec aiwriter-prod-postgres pg_dump -U aiwriter aiwriter | gzip > /opt/writerx/backups/aiwriter_$(date +\%Y\%m\%d_\%H\%M\%S).sql.gz
```
建议使用脚本将压缩备份自动同步到 Amazon S3、Cloudflare R2 或 Backblaze B2 等离线对象存储。
