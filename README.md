# AiWriter (WriterX) 全栈写作工作台源码

本项目是一套以 Local-First（本地优先）为核心理念的 AI 长篇小说创作工作台，集成了桌面写作客户端、云端/私有化控制面后端及独立运营管理后台。

---

## 1. 核心架构与模块划分

```text
WriterX / recovered_src
├── backend/            # [后端控制面] Java 21 + Spring Boot 3.3 + MyBatis-Plus + PostgreSQL + LangChain4j
├── client/             # [桌面客户端] Tauri 2 + Rust 原生宿主壳 + TypeScript + React
├── admin-console/      # [管理后台] Vue 3 + Vite + TypeScript + Tailwind CSS
├── assets/             # [写作前端基线] 核心 UI 资源、组件 Bundle、样式与静态图片
├── logos/              # [模型服务商资源] 各主流模型厂商与渠道图标
├── reference/          # [设计规范参考] 样式 Token 与界面数据模型契约
├── docs/               # [项目文档] 架构与核心能力说明
├── index.html          # 写作界面主入口（供本地轻量预览与 Tauri 桌面打包）
├── frontend-bridge.js  # 前端与 Tauri / 后端服务桥接适配器
├── mode-controls.*     # 创作模式控制组件
└── prompt-plaza.*      # 提示词广场前端组件
```

### 各模块职责

1. **`backend/`（业务与控制面服务）**
   - 负责用户鉴权（JWT/2FA/OAuth）、虚拟文件系统（VFS）、版本快照、技能目录（Skill Plaza）、提示词库（Prompt Plaza）、配额管理、审计追踪及数据同步。
   - 默认端口：`8081`。
2. **`client/`（写作桌面端系统）**
   - 采用 Tauri 2 + Rust 构建桌面原生外壳，集成系统托盘、Windows 凭据安全管理器、本地 ReAct Agent 循环。
   - 包含前端编译流水线（`scripts/stage-web-dist.ps1`），将根目录写作基线与 TypeScript 桥接层打包生成 `client/web-dist/`。
3. **`admin-console/`（管理控制台）**
   - 独立的运营管理平台，负责模型服务商接入、用量监控、用户权限、订单套餐、任务监控（`/admin/ops`）。
   - 默认端口：`5174`。
4. **根目录写作前端基线**
   - 为整个写作界面的 Single Source of Truth，支持直接以静态方式在本地启动轻量预览，并作为桌面构建的上游输入源。

---

## 2. 环境要求

- **Java**: OpenJDK 21 或更高版本
- **Maven**: 3.9+
- **Node.js**: 20+（推荐 Node 20 或 22）
- **pnpm**: 9+ 或 npm
- **Rust**: 1.80+ / 1.94+（配有 `x86_64-pc-windows-msvc` 工具链）
- **PostgreSQL**: 15+（可通过 Docker Compose 快速启动）

---

## 3. 本地快速启动与开发

### 3.1 启动后端服务 (Backend)

```powershell
cd backend
# 启动 PostgreSQL 数据库
docker compose up -d postgres

# 运行 Spring Boot
mvn spring-boot:run
```
- 健康检查：`http://localhost:8081/actuator/health`
- Swagger 文档：`http://localhost:8081/swagger-ui.html`

### 3.2 启动管理后台 (Admin Console)

```powershell
cd admin-console
pnpm install # 或 npm install
pnpm dev     # 或 npm run dev
```
- 控制台地址：`http://127.0.0.1:5174`
- 默认指向后端 API：`http://127.0.0.1:8081/api/v1`

### 3.3 运行写作前端预览与客户端开发

**静态前端即时预览：**
```powershell
# 在项目根目录下执行
python -m http.server 4173 --directory .
```
- 访问：`http://127.0.0.1:4173/`
- 连接后端模式：`http://127.0.0.1:4173/?backend=1`

**桌面客户端编译与测试 (Client)：**
```powershell
cd client
# 组装 web-dist 前端资源并打入桥接
npm run stage:web

# 执行 TypeScript 契约与前端检查
npm run typecheck
npm run test:bridge
npm run check:user-frontend

# 检查 Tauri Rust 桌面壳
cd src-tauri
cargo check
```

---

## 4. 构建与测试说明

- **后端自动化测试**：
  ```powershell
  cd backend
  mvn test
  ```
- **管理后台构建与测试**：
  ```powershell
  cd admin-console
  npm run build
  npm run test:run
  ```
- **桌面客户端打包**：
  ```powershell
  cd client
  npm run tauri:build
  ```
