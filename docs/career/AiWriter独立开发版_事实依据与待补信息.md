# AiWriter 独立开发版简历：事实依据与待补信息

本说明供本人修改简历和准备面试使用，不作为投递简历正文。对应文件为 [简历 Markdown](AI应用开发实习简历_AiWriter独立开发版.md) 和同名 Word 文件。

## 本版定位与经历归属

面向 AI 应用开发 / AI Coding / Agent 应用实习岗位，重点展示独立借助 Codex 构建应用的真实经历。独立开发经历依据用户自述；当前代码用于核对功能实现，不能单独证明每段代码的作者、历史设计动机或个人掌握程度。

保留“独立开发者（Codex 辅助）”的表述。项目使用现有界面资源、依赖和参考实现：写作界面基线见 `client/README.md:3` 与 `RECOVERY_REPORT.md:10`；管理台复用 Sub2API 界面和样式，见 `admin-console/README.md:3`；部分支付代码来源见 `THIRD_PARTY_NOTICES.md:3`。这些事实不改变独立构建和集成项目的经历，也不能写成全部代码从零原创。

技术栈放在项目经历中，不将项目出现的每项技术自动写成个人“熟练”或“精通”。本版不虚构用户量、性能、效率提升比例、收入、团队经历或本人独立完成测试验收的记录。

## 逐项表述依据

以下路径均相对于工作区 `E:/AiWriter`，行号以本次阅读版本为准。

| 简历内容 | 关键实现与入口 | 表述边界 / 面试准备 |
| --- | --- | --- |
| 产品与运行模式 | `README.md:9`、`ARCHITECTURE.md:5`、`client/scripts/local-web.mjs:7`、`client/scripts/local-web.mjs:25` | 区分源码、网页构建产物、本地版、联网版与 Windows 客户端。本地版不提供书稿云同步或平台推理。 |
| 改写、续写、扩写与润色 | `frontend-bridge.js:973` 定义编辑模式；`:1009` 组织指令、选区与前后文；`:1148` 发起 inlineChat 请求 | 编辑辅助通过专门的请求路径执行。能说清“输入→请求→结果展示→采用和保存”；不要把规则性“去 AI 味”描述为已证明的文学质量提升。 |
| 自配模型与请求接口 | `frontend-bridge.js:1058` 选择渠道；`:1163` 使用 chat/completions；`:1334` 执行非流式模型与工具请求 | 对兼容协议的接入不等于亲自验证过所有服务商与模型。普通对话、选区编辑和 Agent 的请求路径有差异。 |
| 对话摘要与上下文 | `frontend-bridge.js:1994` 调用摘要；`:2008` 组装历史；`client/src/conversation-memory.ts:68` 生成与缓存；`:96` 提取式回退；`frontend-bridge.js:1566` 过滤已确认记忆 | 摘要缓存按对话内容指纹失效；失败后以提取式摘要回退。设定检索默认关键词排序，可选 embedding 重排，不能笼统称为生产级向量 RAG。 |
| Agent 工具调用循环 | `frontend-bridge.js:2089` 当前入口；`:2186` 预算与状态；`:2190` 最多 12 轮；`:2215` 模型请求；`:1240` 文件/设定/Skill 工具；`:1795` 执行前权限与确认 | 主界面实际执行桥接层循环，不能只根据 `AgentOrchestrator` 或 `LocalAgent` 的类名解释。子任务是有边界的单次模型调用，不据此写成生产级多智能体协同。Token 预算存在估算。 |
| 保存与冲突处理 | `client/src/editor-workspace.ts:267` 保存队列；`:297` 带修订写入；`:309` 失败状态与重试；`client/src/preview-library.ts:128` 版本检查；`client/src-tauri/src/commands.rs:1135` 原生写入 | 保留失败草稿与版本冲突检测，不等于自动合并或实时多人协同。浏览器 IndexedDB 与桌面磁盘书库是不同存储。 |
| ZIP 备份恢复 | `client/src/book-archive.ts:103` 导出；`:131` 导入；`:143` 清单校验；`:155` 文件 SHA-256；`client/src/preview-library.ts:42` 导入为新作品 | SHA-256 用于完整性核对，不是加密或来源真实性认证；备份包含正文、目录和对话，不含账号凭据、全部偏好等。 |
| 后端鉴权与文件服务 | `backend/pom.xml:21`；`backend/src/main/java/com/aiwriter/backend/config/SecurityConfig.java:22`；`auth/service/JwtService.java:63`；`vfs/service/JdbcNovelFileService.java:69`、`:122`、`:170`、`:194` | 后三类简称路径的共同前缀为 `backend/src/main/java/com/aiwriter/backend/`。写“鉴权、版本冲突检测、历史与回滚”即可。调用方 expectedRevision 可为空，不写所有写操作均强制客户端版本校验。 |
| 技能与提示词管理 | `admin-console/src/router/index.ts:435`、`:447`；`admin-console/src/api/admin/skills.ts:131`、`prompts.ts:31`；`backend/src/main/java/com/aiwriter/backend/admin/SkillAdminController.java:190`、`PromptAdminController.java:103` | 当前专用页面连接后端，支持版本与发布状态管理。后台有遗留不可用入口，不写整套管理功能全部实现或灰度/A/B 发布。 |
| 测试与部署配套 | `client/package.json:6`；`client/scripts/test-editor-workspace.mjs:152`；`test-local-edition.mjs:36`；`test-writing-eval.mjs:63`；`docker-compose.server.yml:31`；`ops/nginx/nginx.conf:70` | 测试简述具体覆盖点；部署写提供配置和文档。本轮未远程检查线上环境，没有验证真实支付、真实模型或完整产品端到端效果。 |

## 本轮实际验证

本轮重新执行并通过：

- 客户端 TypeScript 类型检查：`node client/node_modules/typescript/bin/tsc --project client/tsconfig.json --noEmit`。
- 编辑工作区测试：`node --experimental-strip-types client/scripts/test-editor-workspace.mjs`。覆盖保存失败保留草稿、修订冲突、文档切换、保存中的新编辑与双栏状态。
- 本地版测试：`node --experimental-strip-types client/scripts/test-local-edition.mjs`。覆盖 IndexedDB 迁移、并发写入、归档校验与副本恢复，并用模拟 Provider 检查对话和 Agent 的本地上下文路径。
- 写作采集工具测试：`node client/scripts/test-writing-eval.mjs`。使用本机模拟 HTTP 服务检查采集、断点续跑、受限并发、报告生成及无效输出判定。

未重新执行全量后端和管理台测试，未重新构建 Windows 安装包，未调用真实模型或连接生产服务器。`DatabaseMigrationIntegrationTest` 在缺少测试数据库和 Docker 时会跳过，不能依据历史测试文件或数量声称整体验收通过。

此前一次运行写作采集测试时使用了错误的相对入口，Node 报 `MODULE_NOT_FOUND`；更正为 `client/scripts/test-writing-eval.mjs` 的绝对路径后通过，属于命令路径错误。

写作评分器默认运行固定样例，按要素、措辞、句长和长度等规则打分。它不能替代人工文学判断，也不能用于声称真实模型的写作质量或提升比例。测试通过属于本轮工具结果，不自动等于本人已经能独立解释或操作每个环节。

## 投递前需要补齐

- 姓名、手机、邮箱、所在城市。
- 学校、学历、专业及入学 / 毕业年月；课程、竞赛、成绩只补真实内容。
- 项目开始年月；不要用最早文件日期或 Git 日期自动代填。
- 意向城市、每周到岗天数、到岗日期、可持续实习月数。旧稿记载“全国可考虑、每周 5 天”，但本轮没有收到用户再次提供的可用时间，新稿暂留待填。
- 可公开展示的代码、演示视频、安装包或作品链接。没有确认公开权限前，不写已开源或向招聘方提供含敏感配置的仓库。
- 一次本人实际发现并推动修复的问题：现象、判断依据、修复过程、复测结果。
- 一次真实的方案取舍：当时的约束、本人如何决策、实际影响。无法回忆的设计动机不要根据当前源码补写。

## 推荐先准备的口述主线

先演示“打开作品→选区改写→查看生成结果→采用→保存→重开”。再解释模型请求包含什么、取消或保存失败会怎样、数据存在哪里。第二条主线是 Agent 如何选择工具、检查权限并在修改文件前确认。能够用自己的话讲清和现场验证后，再补充更强的个人技能表述。
