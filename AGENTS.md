# AGENTS.md — AiWriter 项目协作与运维指南

本文件为 AI Agent 与开发者提供 AiWriter 项目的核心背景、目录结构、常用命令、部署流程与踩坑规范。

---

## 一、项目介绍

**AiWriter** 是一套以 **Local-First（本地优先）** 为核心的长篇小说 AI 写作工作台，由三端组成：

1. **桌面客户端（`client/`）**：基于 Tauri 2 + Rust + TypeScript + React，正文以明文 Markdown / TXT 保存在本机磁盘书库，支持浏览器预览（IndexedDB）、分屏编辑、会话独立模型参数（样式 #5 macOS Grouped Sheet）、技能广场、角色广场与 ZIP 备份（SHA-256 校验）。
2. **后端控制面（`backend/`）**：Java 21 + Spring Boot 3.3 + MyBatis-Plus + Flyway + PostgreSQL 16 + Redis 7，负责 JWT 鉴权、VFS 同步、技能分发、角色（提示词）分发、配额管理、版本控制、审计与管理端 API。
3. **管理后台与官网（`console/`）**：Vue 3 + Vite + TypeScript + Tailwind CSS，承载官网展示、用户与权限管理、**技能分发**、**角色分发**、任务运维与支付入口。

---

## 二、项目结构

```text
E:\AiWriter\                        # 唯一主工作目录
├── AGENTS.md                       # 本文件
├── index.html                      # 写作端前端入口模板（经 client/scripts/local-web.mjs 组装）
├── frontend-bridge.js              # 前端与 Tauri / 云端后端通信桥接（DEFAULT_API = https://aiwriter.aixoai.com）
├── parameter-controls.{js,css}     # 模型参数选择面板（macOS Grouped Sheet 样式）
├── mode-controls.{js,css}          # 对话模式控制组件
├── prompt-plaza.{js,css}           # 角色广场（原提示词广场）浮层组件
├── assets/                         # 写作端静态资源与核心 bundle（index-CQbDFu4o.js 等）
├── logos/                          # 模型服务商图标
├── backend/                        # Spring Boot 后端源码（pom.xml, src/, data/, docker-compose.yml）
├── console/                  # Vue 3 管理后台与官网（package.json, src/）
├── client/                         # Tauri 2 桌面客户端
│   ├── src/                        # TS/TSX 源码（floating-dock-entry.tsx, editor-workspace.ts, agent-runtime.ts 等）
│   ├── scripts/                    # 构建与补丁脚本（local-web.mjs, patch-auth-modal.mjs 等）
│   ├── src-tauri/                  # Rust 原生外壳、capabilities/、icons/、tauri.conf.json
│   ├── web-dist/                   # 本地版打包产物（由 npm run stage:web 生成）
│   └── web-connected/              # 联网版打包产物（由 npm run stage:connected 生成）
├── ops/                            # 部署配置与脚本（caddy/, nginx/）
└── docs/                           # 项目架构与运维文档
```

---

## 三、常用命令

### 1. 前端与桌面端（日常开发推荐 `tauri dev`，避免反复编 1.5 分钟 Release EXE）

```powershell
# 仅构建并发布写作端静态资源（约 1~2 秒）
cd E:\AiWriter\client
npm run stage:web          # 生成 client/web-dist/
npm run stage:connected    # 生成 client/web-connected/

# 方式 A：纯浏览器预览
npm run dev                # 本地版 http://127.0.0.1:4173/
npm run dev:connected      # 联网版 http://127.0.0.1:4174/

# 方式 B：原生 Tauri 窗口开发模式（两个终端并行）
npm run dev                # 终端 1：启动 4173 静态服务
npx tauri dev              # 终端 2：启动 debug 桌面壳（加载 http://127.0.0.1:4173/）
# 改完前端后重跑 stage:web + 窗口内 Ctrl+R / F5 刷新即可生效

# 仅在发版或改了 Rust / capabilities / icons / tauri.conf.json 时打包 Release EXE
npm run build:exe          # 或 npx tauri build --no-bundle
```

### 2. 后端（`backend/`）

```powershell
cd E:\AiWriter\backend
# 本机启动（注意：本机 5432/6379 可能被 writerx-* 占用，aiwriter 容器默认映射在 15432/16379）
$env:AIWRITER_DB_URL = 'jdbc:postgresql://127.0.0.1:15432/aiwriter'
$env:AIWRITER_REDIS_URL = 'redis://127.0.0.1:16379'
mvn spring-boot:run

# 打包可执行 JAR
mvn package -DskipTests
```

- 健康检查：`http://127.0.0.1:8081/actuator/health`
- Swagger 文档：`http://127.0.0.1:8081/swagger-ui.html`

### 3. 管理后台（`console/`）

```powershell
cd E:\AiWriter\console
pnpm install
pnpm run dev               # 本地开发 http://127.0.0.1:5174/
pnpm run build             # 含 check:i18n + vue-tsc + vite build
```

---

## 四、服务器选择与线上布局

| 项目 | 当前生产环境（唯一推荐） |
| :--- | :--- |
| **MCP cloudssh 服务器** | **ID `9`（帷云-美国，Debian，`50.2.59.47`）** |
| **正式域名** | `https://aiwriter.aixoai.com`（管理端：`/admin/`，API：`/api/v1/*`） |
| **网关** | Caddy（配置：`/opt/caddy/Caddyfile`），反代后端 `127.0.0.1:18081` |
| **后端 Compose 目录** | `/opt/aiwriter/releases/20261215/source`（文件：`docker-compose.server.yml`，环境：`.env.prod`，项目名：`source`） |
| **最新镜像覆盖文件** | `/opt/aiwriter/releases/20261224-update/deployment.override.yml`（镜像：`aiwriter-backend:20261224-update`） |
| **前端静态资源卷路径** | `/var/lib/docker/volumes/caddy_data/_data/aiwriter/releases/20261224-sites`（Caddy 内挂载为 `/data/aiwriter/releases/20261224-sites`） |
| **磁盘注意** | 根分区仅 **9.7 GB**！构建完成后必须清理临时 `maven`/`node` 镜像、`target/` 与 `node_modules/`，保持至少数百 MB 空闲（否则 Spring Boot `DiskSpaceHealthIndicator` 会报 `503 DOWN`） |

> 历史服务器 `199.7.140.15` / `aixora.store` 已废弃，**不要**再向旧域名或旧服务器部署或硬编码请求地址。

---

## 五、代码提交与云端上传/部署方式

### 1. GitHub 提交（先推送，再由服务器拉取）

```powershell
cd E:\AiWriter
git status --short
git add -A
git commit -m "<type>: <简要说明>"
git push origin main
```

- 仓库地址：`https://github.com/dengruixin888/AiWriter`（分支：`main`）

### 2. 云端后端部署（推荐在服务器 9 上直接从 GitHub 拉取并容器构建，无需上传 58MB JAR）

1. 拉取最新代码到 `/opt/aiwriter/releases/<release-tag>/repo`：
   ```bash
   git clone --depth 1 --branch main https://github.com/dengruixin888/AiWriter.git /opt/aiwriter/releases/<release-tag>/repo
   ```
2. 使用临时 Maven 容器编译 JAR 并构建后端镜像：
   ```bash
   docker run --rm -v /opt/aiwriter/releases/<release-tag>/repo/backend:/src -w /src maven:3.9-eclipse-temurin-21 mvn -q -B package -DskipTests
   docker build -t aiwriter-backend:<release-tag> /opt/aiwriter/releases/<release-tag>/runtime
   ```
3. 使用原 Compose + `.env.prod` + `deployment.override.yml` 平滑重启 `backend`（保留数据库卷与密钥）：
   ```bash
   cd /opt/aiwriter/releases/20261215/source
   docker compose -p source --env-file .env.prod -f docker-compose.server.yml -f /opt/aiwriter/releases/<release-tag>/deployment.override.yml up -d backend
   ```
4. 验证健康检查与公开目录接口：
   ```bash
   curl -s https://aiwriter.aixoai.com/actuator/health
   curl -s -o /dev/null -w '%{http_code}\n' https://aiwriter.aixoai.com/api/v1/skill-plaza/home
   curl -s -o /dev/null -w '%{http_code}\n' https://aiwriter.aixoai.com/api/v1/prompts
   ```

### 3. 云端管理端/官网部署

```bash
docker run -d --name aiwriter-admin-build \
  -v /opt/aiwriter/releases/<release-tag>/repo/console:/src -w /src node:22-alpine \
  sh -c "corepack enable && corepack prepare pnpm@9.15.4 --activate && pnpm install --frozen-lockfile && pnpm run build"
# 等待完成后复制 dist/* 至 Caddy 卷目录，保留 /download/*
cp -rf /opt/aiwriter/releases/<release-tag>/repo/console/dist/* /var/lib/docker/volumes/caddy_data/_data/aiwriter/releases/20261224-sites/
```

### 4. 部署后必做清理（防磁盘打满）

```bash
docker rm -f aiwriter-admin-build 2>/dev/null || true
docker rmi maven:3.9-eclipse-temurin-21 node:22-alpine 2>/dev/null || true
rm -rf /opt/aiwriter/releases/<release-tag>/repo/backend/target /opt/aiwriter/releases/<release-tag>/repo/console/node_modules
df -h /
```

---

## 六、关键约定与踩坑记录

1. **Windows PowerShell 5.1**：不要用 `&&` / `||`；多行 Python 脚本文本请用 `@' ... '@ | python -`，避免 `python -c "..."` 转义问题。
2. **Tauri 窗口关闭**：`editor-workspace.ts` 使用 `onCloseRequested` 做保存确认，[capabilities/default.json](client/src-tauri/capabilities/default.json) 必须保留 `"core:window:allow-destroy"`。
3. **Windows 图标**：[icon.ico](client/src-tauri/icons/icon.ico) 需保持标准 `planes=1`、`32bpp` 多尺寸（16/24/32/48/64/128 BGRA DIB + 256 PNG），且 `lib.rs` 的 `.setup(...)` 显式调用 `window.set_icon(...)`。
4. **不要在 `floating-dock-entry.tsx` 中修改 React 拥有的 DOM**：禁止对 React 节点调用 `.remove()` 或往 `.librail`/`.srail` 内插入自定义子节点（改用 `display: none` 或挂在 `document.body` + `ResizeObserver` 同步位置），否则会引发 React 卸载报错。
5. **顶部 Dock 互斥切换**：`首页`、`技能广场`、`角色广场`、`设置` 切换时统一调用 `window.AiWriterPromptPlaza.close()` 隐藏浮层（**不要** `.remove()` `.plaza-overlay`），并使用 `window.__AIWRITER_GO_HOME__()` 返回主会话。
6. **公开目录接口免登录**：`SecurityConfig.java` 仅对 `HttpMethod.GET` 的 `/api/v1/skill-plaza/**` 与 `/api/v1/prompts/**` 放行 `permitAll()`，写操作（安装/提交）仍要求鉴权。
7. **默认书库路径**：桌面端 `data_dir()` 默认指向 `exe` 所在根目录，`configured_library_root()` 默认指向其下的 `books/`；「加载小说」会将所选目录**追加拷贝**到存储位置，不覆盖、不删除已有作品。
8. **已移除功能（勿再引入）**：`Agent 伴写与安全`、设置中的`反馈与支持` / `关于` / `已归档会话`、分类筛选下拉框，以及 `rag-worldview.ts` / `multi-agent-crew.ts`（混合检索与四态记忆治理、Writer → Critic → Editor、多智能体审校、RAG 世界观记忆）。
