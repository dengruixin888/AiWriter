(function () {
  var I18N = {
    zh: {
      title: '邓瑞鑫 · AI 应用开发 / AI Agent / 全栈工程师',
      toggleLabel: 'EN',
      brandName: '邓瑞鑫',
      'nav.project': '代表项目',
      'nav.workflow': 'AI 工程流',
      'nav.experience': '实习经历',
      'nav.skills': '技术栈',
      'nav.contact': '联系我',
      'nav.aiwriter': 'AiWriter 官网 ↗',
      'hero.status': '2027 届校招 · 可稳定投入实习 · 全国 / 支持远程',
      'hero.name': '邓瑞鑫',
      'hero.role': 'AI 应用开发 · AI Agent · 全栈工程师',
      'hero.summary':
        '独立从 0 到 1 交付并上线开源 Local-First AI Agent 写作工作台 AiWriter。重度使用 Claude Code、Codex、Cursor 进行契约驱动的 AI 协同研发，坚持以类型检查、集成测试、离线评测与人工 Code Review 把关上线质量。',
      'hero.ctaProject': '体验 AiWriter 官网 ↗',
      'hero.ctaResume': '下载 PDF 简历',
      'metrics.m1': '独立交付桌面端 / 后端 / 管理后台',
      'metrics.m2': 'Agent 自动化与离线评测集',
      'metrics.m3': '计算机科学与技术（4.0 制）',
      'metrics.m4': '分布式锁 Redis 真实并发测试',
      'project.eyebrow': 'FLAGSHIP PROJECT',
      'project.title': 'AiWriter — AI Agent 写作工作台',
      'project.meta': '独立开发者 · 已开源 · 已上线生产环境',
      'project.desc':
        '面向长篇内容创作的本地优先（Local-First）AI Agent 工作台，涵盖桌面写作端、云端控制面后端与独立运营管理后台三端系统，支持本地免费版（IndexedDB / 磁盘书库）与联网版（云同步 + 跨端续写 + 运营治理）双模式运行。',
      'project.c1Title': 'Agent 引擎与多智能体闭环',
      'project.c1Desc':
        '本地 12 轮 ReAct 循环（80K Token 预算、4,096 输出上限、最多 8 次工具调用、写入/删除人工确认）；串联 Writer → Critic → Editor 有界 2 轮修订与 SteeringController 实时干预。',
      'project.c2Title': 'MCP 协议与 RAG 四态记忆',
      'project.c2Desc':
        '实现标准 Stdio MCP（JSON-RPC 2.0 流式通信）与生命周期恢复；本地分块 + 词法 + 向量重排，云端 PostgreSQL 持久化实体、时间线冲突检测与分形摘要动态装配。',
      'project.c3Title': '生产级容错与异步队列',
      'project.c3Desc':
        '自研 ResilientLlmRouter（429/5xx 退避重试、三态熔断、主备切换）、Saga 事务回滚、AES-256-GCM 凭据加密与 PostgreSQL FOR UPDATE SKIP LOCKED 持久任务队列。',
      'project.c4Title': '可观测性与自动化评测',
      'project.c4Desc':
        '接入 OpenTelemetry / Langfuse V2 微链路追踪（脱敏正文仅留元数据与成本）；构建 13+ 套自动化测试与离线评测集，支持 PII 脱敏 Bad-Case 回流脚本。',
      'project.visitSite': '访问 AiWriter 官网 ↗',
      'project.visitRepo': '查看 GitHub 源码 ↗',
      'workflow.eyebrow': 'ENGINEERING WORKFLOW',
      'workflow.title': 'AI 编程工作流与工程实践',
      'workflow.desc':
        '重度使用 Claude Code、Codex、Cursor 等 CLI / Agent 工具，把模糊需求转化为可验收、可回滚的线上系统。',
      'workflow.s1Title': '需求拆解',
      'workflow.s1Desc': '把开放式目标拆为最小可交付 MVP，明确边界条件与非目标。',
      'workflow.s2Title': '架构与接口契约',
      'workflow.s2Desc': '先锁定表结构、API DTO 与安全约束，再进入代码生成。',
      'workflow.s3Title': 'AI 协同重构',
      'workflow.s3Desc': '用 Claude Code / Codex / Cursor 完成跨文件实现与上下文管理。',
      'workflow.s4Title': '人工 Review',
      'workflow.s4Desc': '逐项核查事务、并发一致性、权限越权与 SQL / XSS 安全边界。',
      'workflow.s5Title': '自动化验收',
      'workflow.s5Desc': '跑通类型检查、单测/集成测试与离线评测回归门禁。',
      'workflow.s6Title': '容器化上线',
      'workflow.s6Desc': 'Docker Compose + Caddy 发布，保留回滚点与可观测日志。',
      'exp.eyebrow': 'EXPERIENCE & EDUCATION',
      'exp.title': '实习经历与教育背景',
      'exp.company': '北京合力金智科技发展有限公司',
      'exp.role': 'Java 后端开发实习生 · 北京',
      'exp.b1': '系统管理模块：参与企业级服务平台后端开发，负责用户、角色、部门、菜单、字典等基础模块接口维护与迭代。',
      'exp.b2': '权限与安全：参与认证鉴权、RBAC 权限、Token 会话管理及数据权限方案维护，按角色与部门控制数据访问范围。',
      'exp.b3': '分布式锁组件：参与注解式分布式锁 Starter 封装（可重入锁、读写锁、多 Key 锁），补充真实 Redis 集成测试，7 项测试全部通过（16 线程竞争同一 Key 最大临界区并发数为 1，锁等待 p95 为 469.22 ms）。',
      'exp.b4': '网关链路：参与 Spring Cloud Gateway 维护，含统一鉴权、Token 校验、XSS 过滤、CORS、请求体大小限制与 Nacos 动态路由解析。',
      'edu.school': '黄河科技学院',
      'edu.degree': '计算机科学与技术 · 本科 · GPA 3.8 / 4.0',
      'edu.courses': '主修课程：Java 程序设计、数据结构与算法、数据库原理、计算机网络、操作系统、软件工程',
      'skills.eyebrow': 'TECHNICAL MATRIX',
      'skills.title': '专业技能',
      'skills.g1Title': 'AI 编程与上下文工程',
      'skills.g1Desc': 'Claude Code、Codex、Cursor 端到端交付；擅长需求拆解、规则约束、上下文管理、AI 生成代码审查与自动化验收。',
      'skills.g2Title': 'AI Agent 与大模型应用',
      'skills.g2Desc': 'ReAct / Multi-Agent 编排、Tool / Function Calling、Stdio MCP、Skill 与 Prompt 工程、RAG 混合检索、LangChain4j、四态记忆治理与熔断容错。',
      'skills.g3Title': '后端与微服务',
      'skills.g3Desc': 'Java 21 / 17、Spring Boot 3.3、Spring Cloud 2023、Nacos、Gateway、OpenFeign、MyBatis-Plus、Shiro、JWT、RBAC 与多租户隔离。',
      'skills.g4Title': '数据、中间件与全栈',
      'skills.g4Desc': 'PostgreSQL、MySQL、Redis、Redisson、RabbitMQ、SSE；TypeScript、React 19、Vue 3、Vite、Tailwind CSS、Tauri 2 + Rust、IndexedDB。',
      'skills.g5Title': '工程化与云端部署',
      'skills.g5Desc': 'Docker / Compose、Caddy、Nginx、Linux、Git、Maven、JUnit、Vitest、Testcontainers、OpenTelemetry / Langfuse V2。',
      'contact.eyebrow': 'CONTACT',
      'contact.title': '期待交流与合作',
      'contact.desc': '欢迎联系实习 / 2027 届校招机会，或交流 AI Agent 工程化与开源项目。支持现场演示 AiWriter 与 AI 编程工作流。',
      'contact.phoneLabel': '电话',
      'contact.copy': '复制',
      copiedMsg: '已复制到剪贴板：',
      resumeMsg: '正在打开打印视图，可另存为 PDF 简历（也可后续上传 resume.pdf 直链）。',
    },
    en: {
      title: 'Deng Ruixin · AI Application / Agent / Full-Stack Engineer',
      toggleLabel: '中文',
      brandName: 'Deng Ruixin',
      'nav.project': 'Project',
      'nav.workflow': 'AI Workflow',
      'nav.experience': 'Experience',
      'nav.skills': 'Skills',
      'nav.contact': 'Contact',
      'nav.aiwriter': 'AiWriter ↗',
      'hero.status': 'Class of 2027 · Open for Internship · Nationwide / Remote',
      'hero.name': 'Deng Ruixin',
      'hero.role': 'AI Application · AI Agent · Full-Stack Engineer',
      'hero.summary':
        'Independently built, open-sourced, and deployed AiWriter — a Local-First AI Agent workbench for long-form writing. Heavy daily user of Claude Code, Codex, and Cursor with contract-first AI coding verified by type checks, integration tests, offline evals, and human code review.',
      'hero.ctaProject': 'Visit AiWriter Site ↗',
      'hero.ctaResume': 'Download PDF Resume',
      'metrics.m1': 'Desktop / Backend / Admin tiers shipped',
      'metrics.m2': 'Automated Agent & eval regression suites',
      'metrics.m3': 'B.S. Computer Science (4.0 scale)',
      'metrics.m4': 'Real Redis distributed lock tests',
      'project.eyebrow': 'FLAGSHIP PROJECT',
      'project.title': 'AiWriter — AI Agent Writing Workbench',
      'project.meta': 'Solo Developer · Open Source · Live in Production',
      'project.desc':
        'A local-first AI Agent workbench for long-form fiction spanning a desktop app, cloud control plane, and operations console. Runs in both offline local mode (IndexedDB / disk library) and connected cloud mode (sync + cross-device writing + ops).',
      'project.c1Title': 'Agent Loop & Multi-Agent Pipeline',
      'project.c1Desc':
        '12-round local ReAct loop (80K token budget, 4,096 output cap, up to 8 tool calls, human gate on writes/deletes) paired with a bounded 2-round Writer → Critic → Editor pipeline and live SteeringController.',
      'project.c2Title': 'Stdio MCP & 4-State RAG Memory',
      'project.c2Desc':
        'JSON-RPC 2.0 Stdio MCP transport with lifecycle recovery; local chunking + lexical + optional vector rerank, cloud PostgreSQL entity/timeline conflict checks, and fractal summary assembly.',
      'project.c3Title': 'Resilience & Durable Task Queue',
      'project.c3Desc':
        'ResilientLlmRouter (429/5xx backoff, 3-state circuit breaker, failover), Saga rollback snapshots, AES-256-GCM credentials, and PostgreSQL FOR UPDATE SKIP LOCKED durable worker queue.',
      'project.c4Title': 'Observability & Offline Evals',
      'project.c4Desc':
        'OpenTelemetry / Langfuse V2 trace spans (metadata & cost only, text scrubbed), plus 13+ automated test suites and PII-redacted bad-case export scripts.',
      'project.visitSite': 'Visit AiWriter Site ↗',
      'project.visitRepo': 'View GitHub Source ↗',
      'workflow.eyebrow': 'ENGINEERING WORKFLOW',
      'workflow.title': 'AI Coding Workflow & Practices',
      'workflow.desc':
        'Turning ambiguous goals into verifiable, rollback-safe production systems with Claude Code, Codex, and Cursor.',
      'workflow.s1Title': 'Decompose',
      'workflow.s1Desc': 'Break open-ended goals into a shippable MVP with clear scope boundaries.',
      'workflow.s2Title': 'Contract First',
      'workflow.s2Desc': 'Lock database schema, API DTOs, and security rules before generating code.',
      'workflow.s3Title': 'AI Refactoring',
      'workflow.s3Desc': 'Use Claude Code / Codex / Cursor for cross-file delivery and context hygiene.',
      'workflow.s4Title': 'Human Review',
      'workflow.s4Desc': 'Audit transactions, concurrency, RBAC boundaries, and SQL/XSS safety.',
      'workflow.s5Title': 'Automated QA',
      'workflow.s5Desc': 'Run typecheck, unit/integration suites, and offline evaluation gates.',
      'workflow.s6Title': 'Container Ship',
      'workflow.s6Desc': 'Deploy via Docker Compose + Caddy with rollback paths and observability.',
      'exp.eyebrow': 'EXPERIENCE & EDUCATION',
      'exp.title': 'Internship & Education',
      'exp.company': 'Beijing Heli Jinzhi Technology Development Co., Ltd.',
      'exp.role': 'Java Backend Engineering Intern · Beijing',
      'exp.b1': 'Core platform modules: built and maintained APIs for users, roles, departments, menus, and dictionaries.',
      'exp.b2': 'Security & RBAC: maintained authentication, RBAC permissions, token sessions, and department-scoped data access.',
      'exp.b3': 'Distributed Lock Starter: contributed annotation-driven reentrant, read/write, and multi-key locks with 7 passing real Redis tests (max concurrency = 1 under 16 threads, p95 wait = 469.22 ms).',
      'exp.b4': 'API Gateway: maintained Spring Cloud Gateway auth, token checks, XSS filters, CORS, payload limits, and Nacos dynamic routing.',
      'edu.school': 'Huanghe Science & Technology University',
      'edu.degree': 'B.S. in Computer Science & Technology · GPA 3.8 / 4.0',
      'edu.courses': 'Core Coursework: Java Programming, Data Structures & Algorithms, Database Systems, Computer Networks, Operating Systems, Software Engineering',
      'skills.eyebrow': 'TECHNICAL MATRIX',
      'skills.title': 'Skills',
      'skills.g1Title': 'AI Coding & Context Engineering',
      'skills.g1Desc': 'End-to-end delivery with Claude Code, Codex, and Cursor; decomposition, rules, context management, AI code review, and automated verification.',
      'skills.g2Title': 'AI Agent & LLM Systems',
      'skills.g2Desc': 'ReAct / Multi-Agent orchestration, Tool Calling, Stdio MCP, Skill & Prompt engineering, Hybrid RAG, LangChain4j, 4-state memory, and failover.',
      'skills.g3Title': 'Backend & Microservices',
      'skills.g3Desc': 'Java 21 / 17, Spring Boot 3.3, Spring Cloud 2023, Nacos, Gateway, OpenFeign, MyBatis-Plus, Shiro, JWT, RBAC, and multi-tenancy.',
      'skills.g4Title': 'Data, Middleware & Full-Stack',
      'skills.g4Desc': 'PostgreSQL, MySQL, Redis, Redisson, RabbitMQ, SSE; TypeScript, React 19, Vue 3, Vite, Tailwind CSS, Tauri 2 + Rust, IndexedDB.',
      'skills.g5Title': 'DevOps & Deployment',
      'skills.g5Desc': 'Docker / Compose, Caddy, Nginx, Linux, Git, Maven, JUnit, Vitest, Testcontainers, OpenTelemetry / Langfuse V2.',
      'contact.eyebrow': 'CONTACT',
      'contact.title': "Let's Connect",
      'contact.desc': 'Open to internship & 2027 graduate roles, or chats on AI Agent engineering and open source. Happy to demo AiWriter live.',
      'contact.phoneLabel': 'Phone',
      'contact.copy': 'Copy',
      copiedMsg: 'Copied to clipboard: ',
      resumeMsg: 'Opening print view so you can save as PDF resume.',
    },
  };

  var locale = localStorage.getItem('profile_site_locale') === 'en' ? 'en' : 'zh';
  var toastTimer = null;

  function showToast(msg) {
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 2200);
  }

  function applyLocale(lang) {
    locale = lang === 'en' ? 'en' : 'zh';
    localStorage.setItem('profile_site_locale', locale);
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    var dict = I18N[locale];
    document.title = dict.title;
    var toggle = document.getElementById('langToggle');
    if (toggle) toggle.textContent = dict.toggleLabel;

    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (dict[key]) {
        nodes[i].textContent = dict[key];
      }
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyLocale(locale);

    var toggle = document.getElementById('langToggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        applyLocale(locale === 'zh' ? 'en' : 'zh');
      });
    }

    var copyButtons = document.querySelectorAll('[data-copy]');
    for (var i = 0; i < copyButtons.length; i++) {
      copyButtons[i].addEventListener('click', function () {
        var value = this.getAttribute('data-copy');
        if (!value) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(value).then(function () {
            showToast(I18N[locale].copiedMsg + value);
          }).catch(function () {
            showToast(value);
          });
        } else {
          showToast(value);
        }
      });
    }

    var resumeBtn = document.getElementById('resumeBtn');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', function () {
        fetch('./resume.pdf', { method: 'HEAD' })
          .then(function (res) {
            if (res.ok && (res.headers.get('content-type') || '').includes('pdf')) {
              window.open('./resume.pdf', '_blank', 'noopener,noreferrer');
            } else {
              showToast(I18N[locale].resumeMsg);
              setTimeout(function () {
                window.print();
              }, 350);
            }
          })
          .catch(function () {
            showToast(I18N[locale].resumeMsg);
            setTimeout(function () {
              window.print();
            }, 350);
          });
      });
    }
  });
})();
