---
name: aiwriter-cloud-ops
description: >-
  Use this skill whenever the user asks to inspect, update, deploy, debug, or manage the AiWriter cloud server,
  including backend jar hot-reload, admin console deployment, docker containers (backend, postgres, redis), database inspection,
  billing configuration, client release builds, download station hosting, and app version control.
---

# AiWriter 云端服务器运维与管理指南

2026 年 12 月 16 日更新。当前生产部署使用用户指定的 MCP cloudssh 服务器 9（帷云-美国，50.2.59.47），正式域名为 `writer.aixoai.com`。当日 11 时 50 分 27 秒 UTC 已切换至 `20261216-payment-entry`。生产 Compose 仍位于 `/opt/aiwriter/releases/20261215/source`，文件为 `docker-compose.server.yml`，环境文件为 `.env.prod`，项目名为 `source`。镜像 `aiwriter-backend:20261216-payment-entry` 通过 `/opt/aiwriter/releases/20261216-payment-entry/deployment.override.yml` 指定，后续重建或更新必须同时用 `-f` 传入原 Compose 和此覆盖文件。后端绑定 `127.0.0.1:18081`，已有 Caddy 负责 HTTPS。当前后端与后台源码分别位于新 release 的 `source/backend` 和 `source/admin-console`，前端资源位于 `caddy_data` 卷的 `/data/aiwriter/releases/20261216-payment-entry`。HTML 响应使用 `Cache-Control: no-cache`，带哈希资源在源站使用长期缓存。隔离生产数据库副本升级 V45 及正式 V45 迁移均通过，后端健康，原数据、密钥和数据卷保留。环境与数据库支付开关均关闭，SMTP 尚未配置。所有者管理员账号为 `admin@aixoai.com`，已有管理员会话完成线上支付管理、会员与订单页面验收，公网 120 个资源哈希及关闭下单检查通过。临时验证环境已清理。账号网站提供“会员与积分” `/purchase`、“我的订单” `/orders`，后台入口为“成员与权益 → 支付管理” `/admin/payment`。写作端本地联网构建已做浏览器视觉检查，未发布新 EXE。域名配置见 `E:/AiWriter/ops/caddy/writer-domain-fix.md`，支付入口部署与回退记录见 `E:/AiWriter/ops/caddy/payment-entry-20261216.md`，上一版后台记录见 `E:/AiWriter/ops/caddy/console-redesign-20261216.md`。

下文的 `199.7.140.15`、`aixora.store`、Paramiko、Nginx 和旧目录布局描述历史部署。当前连接、更新与核验以本段信息及部署记录为准。保留现有项目名、数据卷和密钥，读取最新配置后再操作，避免覆盖同机其他服务。

本技能规定了对 AiWriter 线上海外服务器（199.7.140.15）进行自动化运维、远程连接、服务热更、客户端打包发布与数据库管理的标准操作规范。

## 零、本地工作目录规范（严格遵循）

- **唯一主工作目录**：`E:\AiWriter`。
- 本地所有代码开发、编译打包、测试检查以及同步上线操作，必须统一以 `E:\AiWriter` 目录为基准执行，严禁向已弃用的老目录（`recovered_src`）读写。

---

## 一、服务器连接凭据与访问方式

- **主机 IP**：`199.7.140.15`
- **正式主域名**：`https://aixora.store`、`https://www.aixora.store`（已配置 Let's Encrypt 官方 SSL 证书并支持 HTTP->HTTPS 强制跳转）
- **SSL 证书路径**：
  - 证书链：`/etc/letsencrypt/live/aixora.store/fullchain.pem`
  - 私钥：`/etc/letsencrypt/live/aixora.store/privkey.pem`
  - 续期命令：`certbot renew`（系统已配置后台定时自动续期）
- **SSH 端口**：`22`
- **管理员账号**：`root`
- **SSH 密钥**：本地 `C:\Users\Furina\.ssh\id_ed25519` 已加入云端 `/root/.ssh/authorized_keys`，支持免密直连。
- **自动化执行规范**：
  优先使用本地 Python + `paramiko` 执行命令与 SFTP 文件传输（设置 `timeout=15`, `AutoAddPolicy()`），避免 Windows 控制台交互阻塞。

```python
import paramiko

def get_ssh_client():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect("199.7.140.15", port=22, username="root", timeout=15)
    return client
```

---

## 二、云端项目架构与目录规范

| 路径 / 资源 | 说明 |
| :--- | :--- |
| `/opt/aiwriter/` | 生产部署根目录 |
| `/opt/aiwriter/docker-compose.yml` | 容器编排定义（PostgreSQL 16, Redis 7, Backend） |
| `/opt/aiwriter/.env` | 生产环境变量（数据库密码、JWT 密钥、爱发电 Token 等） |
| `/opt/aiwriter/backend/app.jar` | 后端 Spring Boot 可执行 JAR 包 |
| `/opt/aiwriter/backend/Dockerfile` | Eclipse Temurin 21 JRE 容器镜像定义 |
| `/opt/aiwriter/admin/` | 管理后台静态网页资源目录（由 Nginx 托管） |
| `/opt/aiwriter/downloads/` | 客户端发布文件下载目录（由 Nginx `/download/` 托管） |
| `/www/server/panel/vhost/nginx/aiwriter.conf` | 宿主机 Nginx 网关配置（端口 80，反代后端与托管前端及下载站） |

---

## 三、常用运维场景工作流

### 1. 后端代码更新与容器热发布
1. 本地在 `E:\AiWriter\backend` 执行编译打包：
   ```powershell
   mvn package -DskipTests -f E:\AiWriter\backend\pom.xml
   ```
2. SFTP 上传生成的 `backend/target/aiwriter-backend-0.1.0-SNAPSHOT.jar` 至 `/opt/aiwriter/backend/app.jar`
3. 重建镜像并重启后端容器：
   ```bash
   cd /opt/aiwriter && docker compose build backend && docker compose up -d backend
   ```
4. 验证健康检查状态：`curl -s http://127.0.0.1:8081/actuator/health`

### 2. 管理后台静态资源更新
1. 本地在 `E:\AiWriter\admin-console` 执行前端打包：
   ```powershell
   cd E:\AiWriter\admin-console && npm run build
   ```
2. SFTP 递归同步覆盖 `admin-console/dist/*` 至云端 `/opt/aiwriter/admin/`
3. 验证页面响应：`curl -s -I http://199.7.140.15/admin/`（Nginx 直接生效，无需重启容器）

### 3. 客户端（EXE）流水线打包与云端发布
1. 本地在 `E:\AiWriter\client` 执行标准构建流水线（自动执行 Bridge 契约测试、注入网络补丁并调用 Rust 编译器）：
   ```powershell
   cd E:\AiWriter\client && npm run build:release
   ```
2. 产物路径：
   - 安装程序：`E:\AiWriter\client\release\AiWriter_2.2.0_x64-setup.exe`
   - 绿色单文件：`E:\AiWriter\client\AiWriter.exe`
3. SFTP 上传发布至云端下载目录 `/opt/aiwriter/downloads/`：
   - 将安装包上传为 `/opt/aiwriter/downloads/AiWriter_latest_setup.exe`；
   - 将绿色版上传为 `/opt/aiwriter/downloads/AiWriter_latest.exe`；
   - 外部下载直链：`http://199.7.140.15/download/AiWriter_latest_setup.exe`。

### 4. 客户端版本升级控制（App Version API）
- **接口地址**：`GET /api/v1/app/version`（由 `AppVersionController.java` 提供，公开免密访问）。
- **客户端行为**：
  - 启动后自动检测最新版本，发现新版本时在右下角弹出升级通知（含更新日志与下载按钮）。
  - 用户在“设置”页面中点击【检查更新】也会触发该接口核对。
- **发布新版本时**：更新后端 `latestVersion` 与更新日志并重新部署后端，客户端即可全网自动感知升级。

### 5. 客户端网络鉴权通道规范
- **WebView2 CSP 策略**：`client/src-tauri/tauri.conf.json` 中必须显式配置允许 `connect-src` 访问 `http://199.7.140.15:*`、`http:`、`https:`。
- **双通道网络代理**：客户端优先通过 Tauri 原生 `provider_http_request`（Rust reqwest 底层穿透）直连海外服务器，彻底规避浏览器沙盒跨域及 CSP 阻断限制。

### 6. 爱发电（Afdian）支付密钥配置
1. 编辑 `/opt/aiwriter/.env`，写入或更新：
   ```env
   AIWRITER_AFDIAN_TOKEN=获取的token
   ```
2. 重启后端加载环境变量：`cd /opt/aiwriter && docker compose up -d backend`

### 7. 数据库运维与管理
- 进入 PostgreSQL 终端：
  ```bash
  docker exec -it aiwriter-postgres psql -U aiwriter -d aiwriter
  ```
- 查看所有注册用户与角色：
  ```sql
  SELECT id, email, display_name, role, created_at FROM app_user ORDER BY created_at DESC;
  ```
- 提升用户为管理员：
  ```sql
  UPDATE app_user SET role = 'ADMIN', email_verified_at = NOW() WHERE email = '目标邮箱';
  ```
- 备份数据库全量数据：
  ```bash
  docker exec aiwriter-postgres pg_dump -U aiwriter -d aiwriter > /opt/aiwriter/backup_$(date +%Y%m%d).sql
  ```

### 8. 查看实时日志与状态排查
- 查看后端最近日志：`docker logs --tail 100 -f aiwriter-backend`
- 查看容器健康状态：`docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'`
- 测试网关链路：`curl -s -i http://199.7.140.15/actuator/health`
