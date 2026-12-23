# AiWriter (WriterX) 全栈写作工作台源码

本项目是一套以 Local-First（本地优先）为核心理念的 AI 长篇小说创作工作台，集成了桌面写作客户端、云端/私有化控制面后端及独立运营管理后台。

---

## 1. 核心架构与模块划分

```text
AiWriter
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
   - 负责用户鉴权（JWT、邮箱验证和刷新令牌轮换）、虚拟文件系统（VFS）、版本快照、技能目录（Skill Plaza）、提示词库（Prompt Plaza）、配额管理、审计追踪及数据同步。
   - 默认端口：`8081`。
2. **`client/`（写作桌面端系统）**
   - 采用 Tauri 2 + Rust 构建桌面原生外壳，集成 Windows 凭据管理器、本地 ReAct Agent 循环。
   - 包含前端编译流水线（`scripts/local-web.mjs`），将根目录写作基线与 TypeScript 桥接层打包生成 `client/web-dist/`。
3. **`admin-console/`（管理控制台）**
   - 独立的运营管理平台，负责用户权限、技能、提示词、可选会员管理和任务监控（`/admin/ops`）。
   - 默认端口：`5174`。
4. **根目录写作前端基线**
   - 提供写作界面的基础资源。浏览器预览和桌面客户端都加载 `client/scripts/local-web.mjs` 组装后的产物。

---

## 2. 环境要求

- **Java**: OpenJDK 21 或更高版本
- **Maven**: 3.9+
- **Node.js**: 22.6+（本地验证使用 Node 24）
- **pnpm**: 9+ 或 npm
- **Rust**: 1.99.1（配有 `x86_64-pc-windows-msvc` 工具链）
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

**本地免费版预览（无需 EXE）：**
```powershell
cd client
npm run dev
```
- 打开终端打印的本机地址。默认端口 `4173`，占用时顺延。首次启动从锁文件安装所需依赖。
- `npm run stage:web` 在隔离目录构建后发布到 `client/web-dist`。不要直接托管仓库根目录或只复制入口 HTML。
- 浏览器预览按来源（含端口）使用 IndexedDB，不能替代 Windows 的磁盘书库。桌面端保留 Markdown / TXT 正文，在书库 `.aiwriter` 下存储清单、会话、回收站及本机备份。请另行保留异盘备份。
- 本地版不提供支付、平台推理或书稿云同步。正文仍可本地编辑。
- 验证：`npm run typecheck`、`npm run check:user-frontend`、`npm run test:editor-workspace`、`npm run test:local-edition`、`npm run test:all-agent-suites`。先完成一次网页构建。

**联网版作者端预览**

先启动本地后端，然后在项目根目录执行：

```powershell
cd client
npm run dev:connected
```

默认预览地址为 `http://127.0.0.1:4174/`，端口已占用时以终端输出为准。默认后端为 `http://127.0.0.1:8081`。在账号页登录并完成设备登记后，可从「社区与客服」查看推荐、发布内容、举报指定版本或提交工单。退出登录会关闭窗口并隐藏入口。

`npm run stage:connected` 只生成联网版资源，输出到 `client/web-connected`。本地免费版和桌面端继续使用 `client/web-dist`。要验证两种模式的入口和交互，先安装管理端的开发依赖以提供 jsdom，再在 `client` 下依次执行 `npm run stage:web`、`npm run stage:connected` 和 `npm run test:author-hub`。该测试使用模拟接口。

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

## 5. 书稿备份和恢复

在资料库的「导出 / 备份」菜单中选择「备份本书（zip）」。要备份整个书库，打开「设置 → 存储与备份 → 导出书库备份」。在另一台设备或空白书库中选择「导入书籍备份」，选取同一 ZIP。恢复会创建新书，同名时自动加上序号。

- ZIP 保存 Markdown、TXT、目录结构和对话。清单记录文件 SHA-256，导入前校验。备份以明文保存，请妥善保管。回收站、账号凭据、模型配置和界面偏好不在 ZIP 范围内。
- 删除最后一个正文或资料文件后，已识别的作品仍会保留在书库中。此时可导出 ZIP 保存空目录和对话，本机自动备份会保留上次含文件的版本。新选择的书库中，从未识别为作品的空目录仍会跳过。
- 单包上限 128 MiB，最多 20,000 个条目，含两项清单信息。超过时请逐书导出。浏览器书库按来源隔离，换端口或清理浏览器前先导出。
- 桌面密钥保存在 Windows 凭据管理器，凭据库写入失败时会直接提示。浏览器预览使用当前标签页的会话存储。第一次读取旧版凭据时会迁移到新位置，成功后清除旧副本。
- `npm run eval:writing-quality` 运行固定文本回归。实际作品可按 `client/evals/writing-quality-dataset.json` 中的 ID 提供 JSON 字典，执行 `npm run eval:writing-quality -- --responses path/to/answers.json`。评分按要素、措辞、节奏和长度计算。

部署配置与存量数据库升级见 [部署说明](docs/OVERSEAS_DEPLOYMENT.md)。

## 6. 从本机模型采集写作评测样本

普通对话会参考本轮请求区分正文、点评、提纲和写作咨询。用户给出情境并要求通过细节或对白揭示信息时，也会按场景创作处理。重新生成沿用原始用户消息。意图判断使用本地规则，不增加模型请求次数。遇到复杂要求时，建议在消息中写明希望得到的文体、篇幅和格式。

在 `client` 目录下运行以下命令。将地址和模型名替换成本机服务提供的值。服务需要支持 OpenAI 兼容的流式 `chat/completions`。如需本机访问密钥，可通过 `AIWRITER_EVAL_API_KEY` 传入。

```powershell
npm run stage:web
$env:AIWRITER_EVAL_BASE_URL = 'http://127.0.0.1:11434/v1'
$env:AIWRITER_EVAL_MODEL = 'your-local-model'
npm run eval:generate -- answers.json
npm run eval:writing-quality -- --responses answers.json --report scores.json
```

采集器逐题创建空白书库，加载构建后的桥接脚本，通过普通对话发送题库原文。它仅连接回环地址，并拒绝 HTTP 重定向。每题完成后都会保存原始输出。模型连续 5 分钟没有输出时，本次采集会退出。使用相同模型和题库执行 `npm run eval:generate -- answers.json --resume` 可继续剩余题目。请为每次全新运行使用新文件名。评分脚本先保存逐题结果，再检查平均分和每题通过条件。任意一题低于 4 分或命中套话规则都会返回非零退出码。

默认每次发出一个请求。若本机模型服务支持多路并发，可用 `npm run eval:generate -- answers.json --jobs 3`，并发数可设为 1 至 5。每题单独存档，按题库顺序写入同一文件。单题失败时停止派发新题，等待正在运行的其他题目保存后退出。续跑时请保持同一版本、模型和生成参数，以免混合不同批次。

报告用 `source` 区分固定样例 `fixtures` 和导入作品 `responses`。`average` 保留原评分公式对全部样本计算的均分。`invalid` 统计没有可读文字、逐字复述原题、主要由连续重复标点或符号组成的无效输出。出现无效样本时整组评测失败，即使原始分数很高也不会计入通过数 `passed`。请先核对原文及本机推理服务是否支持并发，必要时回到默认单路模式重测。

`flagged` 统计建议复核的篇数，每题的 `review` 会列出短语或段落重复、长句反复出现、正文变成列表、疑似复述工作说明等迹象。这些提示独立于分数。即便得分很高，也请对照原文检查人物关系、情节因果和叙事是否符合要求。`npm run test:writing-eval` 使用本机模拟服务检查采集、失败续跑和报告生成，无需下载模型。
