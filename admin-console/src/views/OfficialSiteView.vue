<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

type Locale = 'zh' | 'en'
type PreviewTab = 'write' | 'review' | 'memory'

interface AppVersionPayload {
  latestVersion?: string
  minSupportedVersion?: string
  releaseDate?: string
  title?: string
  changelog?: string[]
  downloadUrl?: string
  portableUrl?: string
  forceUpdate?: boolean
}

const GITHUB_URL = 'https://github.com/dengruixin888/AiWriter'
const RELEASES_URL = 'https://github.com/dengruixin888/AiWriter/releases'
const PROFILE_URL = 'https://profile.aixoai.com'

const authStore = useAuthStore()

const savedLocale = typeof window !== 'undefined' ? window.localStorage.getItem('aiwriter_site_locale') : null
const locale = ref<Locale>(savedLocale === 'en' ? 'en' : 'zh')
const activeTab = ref<PreviewTab>('write')
const copiedCmd = ref(false)
const mobileMenuOpen = ref(false)

const versionInfo = ref<Required<Pick<AppVersionPayload, 'latestVersion' | 'releaseDate' | 'changelog' | 'downloadUrl' | 'portableUrl'>> & { loadedFromApi: boolean; hasCloudBinary: boolean }>({
  latestVersion: '2.2.0',
  releaseDate: '2026-11-04',
  changelog: [
    '海外云端多端同步与账号登录服务',
    '支持会员管理、积分策略与后台统一运营',
    '长篇小说本地离线写作与 SHA-256 ZIP 备份',
    '支持客户端自动检测版本与一键升级',
  ],
  downloadUrl: 'https://writer.aixoai.com/download/AiWriter_latest_setup.exe',
  portableUrl: 'https://writer.aixoai.com/download/AiWriter_latest.exe',
  loadedFromApi: false,
  hasCloudBinary: false,
})

const isZh = computed(() => locale.value === 'zh')

const consoleTarget = computed(() => {
  if (!authStore.isAuthenticated) return '/login'
  return authStore.isAdmin ? '/admin/ops' : '/dashboard'
})

const copyBuildCommand = async () => {
  const cmd = 'git clone https://github.com/dengruixin888/AiWriter.git && cd AiWriter/client && npm install && npm run tauri:build'
  try {
    await navigator.clipboard.writeText(cmd)
    copiedCmd.value = true
    window.setTimeout(() => {
      copiedCmd.value = false
    }, 2200)
  } catch {
    copiedCmd.value = false
  }
}

const toggleLocale = () => {
  locale.value = locale.value === 'zh' ? 'en' : 'zh'
  try {
    window.localStorage.setItem('aiwriter_site_locale', locale.value)
  } catch {
    // ignore storage errors
  }
}

const content = computed(() => {
  if (locale.value === 'en') {
    return {
      nav: {
        features: 'Capabilities',
        workbench: 'Workbench',
        architecture: 'Architecture',
        download: 'Download',
        author: 'Author',
        login: 'Sign In',
        console: 'Console',
        register: 'Sign Up',
      },
      hero: {
        badge: `Local-First · Open Source · v${versionInfo.value.latestVersion}`,
        titleLine1: 'AI Agent Workbench',
        titleLine2: 'Built for Long-Form Fiction',
        subtitle:
          'Write offline in your local disk library with Markdown/TXT sovereignty, orchestrate Writer → Critic → Editor multi-agent pipelines, and optionally sync across devices via a production-grade Spring Boot control plane.',
        ctaDownload: 'Download Desktop',
        ctaConsole: authStore.isAuthenticated ? 'Open Console' : 'Sign In / Cloud',
        ctaGithub: 'Star on GitHub',
      },
      metrics: [
        { value: '12 Rounds', label: 'Bounded ReAct Loop (80K tokens)' },
        { value: '13+ Suites', label: 'Automated Agent & Eval Tests' },
        { value: 'Flyway V45', label: 'Versioned DB Schema Evolution' },
        { value: '128 MiB', label: 'SHA-256 Verified ZIP Backup' },
      ],
      workbench: {
        eyebrow: 'Interactive Preview',
        title: 'A Studio Designed for Flow & Control',
        desc: 'Switch between core workflows to see how AiWriter pairs distraction-free long-form editing with transparent agent orchestration.',
        tabs: [
          { id: 'write' as PreviewTab, label: 'Chapter Drafting' },
          { id: 'review' as PreviewTab, label: 'Multi-Agent Review' },
          { id: 'memory' as PreviewTab, label: 'RAG World Graph' },
        ],
      },
      features: {
        eyebrow: 'Core Capabilities',
        title: 'Craftsmanship for Writers. Rigor for Engineers.',
        desc: 'Six pillars uniting creative privacy with production-grade distributed engineering.',
        items: [
          {
            tag: 'LOCAL-FIRST',
            title: 'Disk Sovereignty & ZIP Backup',
            desc: 'Chapters stay in plain Markdown/TXT on disk with IndexedDB browser preview. Export full-library ZIP backups verified by SHA-256 (up to 128 MiB / 20,000 entries).',
          },
          {
            tag: 'AGENT LOOP',
            title: '12-Round ReAct & Steering',
            desc: '80,000 token budget, 4,096 output cap, up to 8 tool calls per round, human-in-the-loop confirmation on writes/deletes, plus live SteeringController & replanPlan.',
          },
          {
            tag: 'PIPELINE',
            title: 'Writer → Critic → Editor',
            desc: 'Bounded 2-round multi-agent revision pipeline focused on plot continuity, pacing, and de-AI-slop polishing before changes touch your manuscript.',
          },
          {
            tag: 'MEMORY & RAG',
            title: 'Hybrid Retrieval & World Graph',
            desc: 'Local chunking + lexical + optional vector reranking with cloud PostgreSQL persistence for entities, facts, timeline conflict checks, and 4-state memory governance.',
          },
          {
            tag: 'EXTENSIBLE',
            title: 'Stdio MCP & Skill Plaza',
            desc: 'Standard JSON-RPC 2.0 Stdio MCP transport with lifecycle recovery, paired with dynamic Skill & Prompt Plaza assembly respecting strict system prompt boundaries.',
          },
          {
            tag: 'RESILIENCE',
            title: 'Fault-Tolerant Control Plane',
            desc: 'ResilientLlmRouter (429/5xx backoff, 3-state circuit breaker, failover), Saga rollback snapshots, AES-256-GCM credentials, and PostgreSQL SKIP LOCKED task queue.',
          },
        ],
      },
      architecture: {
        eyebrow: 'System Architecture',
        title: 'Three-Tier Delivery, Cleanly Separated',
        desc: 'Every tier is independently verifiable, observable via OpenTelemetry/Langfuse V2, and deployable via Docker Compose + Caddy.',
        nodes: [
          {
            layer: 'CLIENT TIER',
            title: 'Tauri 2 + Rust + React 19',
            items: ['Windows Credential Manager', 'Local ReAct Engine & IndexedDB', 'Provider HTTP Bypass (reqwest)'],
          },
          {
            layer: 'CONTROL PLANE',
            title: 'Spring Boot 3.3 + Java 21',
            items: ['JWT Rotation & VFS Sync', 'ResilientLlmRouter & Saga', 'PostgreSQL 16 + Redis 7'],
          },
          {
            layer: 'OPERATIONS CONSOLE',
            title: 'Vue 3 + TypeScript + Tailwind',
            items: ['User & Quota Governance', 'Skills & Prompt Plaza', 'Task Ops & Optional Billing'],
          },
        ],
      },
      download: {
        eyebrow: 'Download Center',
        title: `Get AiWriter v${versionInfo.value.latestVersion}`,
        desc: 'Version metadata is synced from /api/v1/app/version in real time.',
        statusPending:
          'Cloud Windows EXE binaries are not published yet for this deployment. Use GitHub Releases for tagged builds, or build locally from source.',
        statusReady: 'Signed release packages are available for download below.',
        setupBtn: 'Windows Installer (.exe)',
        portableBtn: 'Portable Single File (.exe)',
        githubBtn: 'View GitHub Releases',
        pendingBadge: 'Coming Soon / GitHub',
        releaseDateLabel: 'Release Date',
        requirements: 'Windows 10 / 11 (x64) · Local-first, no account required for offline writing',
        changelogTitle: 'Highlights in this version',
        buildTitle: 'Build from source',
        copy: 'Copy',
        copied: 'Copied',
      },
      footer: {
        tagline: 'Open-source, local-first AI Agent workbench for long-form writers and curious engineers.',
        colProduct: 'Product',
        colEcosystem: 'Ecosystem',
        authorLine: 'Independently built & maintained by Deng Ruixin',
        visitProfile: 'Visit Personal Site',
        adminLink: 'Admin Console',
        purchaseLink: 'Membership & Credits',
      },
    }
  }

  return {
    nav: {
      features: '核心能力',
      workbench: '工作台预览',
      architecture: '系统架构',
      download: '下载',
      author: '作者主页',
      login: '登录',
      console: '进入控制台',
      register: '注册',
    },
    hero: {
      badge: `Local-First · 已开源 · v${versionInfo.value.latestVersion}`,
      titleLine1: '为长篇创作而生的',
      titleLine2: 'AI Agent 写作工作台',
      subtitle:
        '正文以 Markdown/TXT 形式稳稳掌握在本地磁盘书库；内置 Writer → Critic → Editor 多智能体审校管线与 RAG 世界观记忆，并支持通过云端 Spring Boot 控制面按需多端同步与团队运营。',
      ctaDownload: '下载桌面端',
      ctaConsole: authStore.isAuthenticated ? '进入控制台' : '登录 / 云端账号',
      ctaGithub: 'GitHub 开源',
    },
    metrics: [
      { value: '12 轮', label: 'ReAct 循环预算（80K Token）' },
      { value: '13+ 套件', label: 'Agent 自动化与评测回归' },
      { value: 'Flyway V45', label: '数据库版本化平滑演进' },
      { value: '128 MiB', label: 'SHA-256 校验 ZIP 备份' },
    ],
    workbench: {
      eyebrow: '交互式工作台示意',
      title: '既专注沉浸写作，又透明掌控 Agent',
      desc: '点击下方标签，直观感受 AiWriter 在正文续写、多智能体审校与世界观记忆中的三栏协作流。',
      tabs: [
        { id: 'write' as PreviewTab, label: '正文续写' },
        { id: 'review' as PreviewTab, label: '多智能体审校' },
        { id: 'memory' as PreviewTab, label: 'RAG 世界观记忆' },
      ],
    },
    features: {
      eyebrow: '核心能力',
      title: '兼顾创作者体感与工程级可靠性',
      desc: '面向长篇连载与真实生产环境，从本地书库到云端控制面全链路闭环。',
      items: [
        {
          tag: 'LOCAL-FIRST',
          title: '离线书库与 SHA-256 备份',
          desc: '桌面端保留明文 Markdown/TXT 正文，浏览器预览支持 IndexedDB；导出整库 ZIP 备份经 SHA-256 清单校验（单包上限 128 MiB / 20,000 条目）。',
        },
        {
          tag: 'AGENT LOOP',
          title: '12 轮 ReAct 与运行中干预',
          desc: '80,000 Token 预算、单步 4,096 输出上限、最多 8 次工具调用；写入与删除触发人工确认，支持 SteeringController 实时干预与 replanPlan 重规划。',
        },
        {
          tag: 'PIPELINE',
          title: 'Writer → Critic → Editor',
          desc: '有界 2 轮多智能体修订管线，先检查剧情连贯性与节奏，再执行去 AI 套话润色，把关后再落盘正文。',
        },
        {
          tag: 'MEMORY & RAG',
          title: '混合检索与四态记忆治理',
          desc: '本地分块 + 词法排序 + 可选 Embeddings 重排，云端 PostgreSQL 持久化实体、事实与时间线冲突检测，按分形摘要动态装配上下文。',
        },
        {
          tag: 'EXTENSIBLE',
          title: 'Stdio MCP 与 Skill 广场',
          desc: '标准 JSON-RPC 2.0 Stdio MCP 传输层覆盖进程生命周期与异常恢复；Skill / Prompt Plaza 严格区分不可变系统约束与用户级检索边界。',
        },
        {
          tag: 'RESILIENCE',
          title: '生产级容错与任务调度',
          desc: 'ResilientLlmRouter 实现 429/5xx 退避重试、三态熔断与主备切换；配合 Saga 回滚、AES-256-GCM 凭据加密与 FOR UPDATE SKIP LOCKED 持久队列。',
        },
      ],
    },
    architecture: {
      eyebrow: '系统架构',
      title: '三端独立交付，边界清晰可观测',
      desc: '接入 OpenTelemetry / Langfuse V2 追踪与离线评测集，容器化部署于 Docker Compose + Caddy。',
      nodes: [
        {
          layer: 'CLIENT 桌面端',
          title: 'Tauri 2 + Rust + React 19',
          items: ['Windows 凭据管理器存储密钥', '本地 ReAct 引擎与磁盘书库', 'Rust reqwest 原生穿透通道'],
        },
        {
          layer: 'BACKEND 控制面',
          title: 'Spring Boot 3.3 + Java 21',
          items: ['JWT 轮换与 VFS 增量同步', 'ResilientLlmRouter & Saga 快照', 'PostgreSQL 16 + Redis 7'],
        },
        {
          layer: 'ADMIN 管理后台',
          title: 'Vue 3 + TypeScript + Tailwind',
          items: ['用户权限与配额运营', 'Skill / Prompt 注册中心', '任务运维 (/admin/ops) 与可选支付'],
        },
      ],
    },
    download: {
      eyebrow: '下载中心',
      title: `获取 AiWriter v${versionInfo.value.latestVersion}`,
      desc: '版本元数据实时对接后端 /api/v1/app/version 接口。',
      statusPending:
        '当前云端尚未上传编译好的 Windows EXE 安装包；你可以前往 GitHub Releases 查看发布版本，或使用下方命令本地从源码构建。',
      statusReady: '当前云端已提供可下载安装包，欢迎按需选择。',
      setupBtn: 'Windows 安装包 (.exe)',
      portableBtn: '绿色单文件版 (.exe)',
      githubBtn: '前往 GitHub Releases',
      pendingBadge: '待上传 / GitHub',
      releaseDateLabel: '发布日期',
      requirements: '支持 Windows 10 / 11 (x64) · 本地免费模式无需注册即可写作',
      changelogTitle: '本版本主要更新',
      buildTitle: '从源码本地构建',
      copy: '复制',
      copied: '已复制',
    },
    footer: {
      tagline: '开源、本地优先的 AI Agent 长篇写作工作台，为创作者与开发者共同打造。',
      colProduct: '产品入口',
      colEcosystem: '生态与作者',
      authorLine: '由 邓瑞鑫 独立开发与维护',
      visitProfile: '访问个人主页',
      adminLink: '管理后台',
      purchaseLink: '会员与积分',
    },
  }
})

const previewContent = computed(() => {
  if (activeTab.value === 'review') {
    return isZh.value
      ? {
          status: 'Critic → Editor · 修订第 2/2 轮',
          prompt: '审校第 14 章「雨夜茶馆」的节奏与角色语气',
          steps: [
            { role: 'Writer', state: '已完成', text: '生成 2,480 字初稿，埋入「旧怀表裂纹」伏笔。' },
            { role: 'Critic', state: '发现 2 处', text: '沈衡对白偏书面化；中段环境描写重复两次，建议压缩 120 字。' },
            { role: 'Editor', state: '待确认', text: '已完成去 AI 套话润色，保留克制短句。等待人工点击「应用修改」。' },
          ],
        }
      : {
          status: 'Critic → Editor · Revision 2/2',
          prompt: 'Review pacing and voice consistency in Ch.14 "Rainy Teahouse"',
          steps: [
            { role: 'Writer', state: 'Done', text: 'Drafted 2,480 chars and planted the cracked pocket-watch clue.' },
            { role: 'Critic', state: '2 notes', text: 'Shen Heng sounds overly formal; trim redundant weather imagery (~120 chars).' },
            { role: 'Editor', state: 'Approval', text: 'Polished prose to crisp natural dialogue. Awaiting human confirmation.' },
          ],
        }
  }
  if (activeTab.value === 'memory') {
    return isZh.value
      ? {
          status: 'RAG 混合检索 · 命中 4 条确认态记忆',
          prompt: '查询第 14 章前「林晚照」的时间线与持有物',
          steps: [
            { role: 'Entity', state: '已确认', text: '林晚照 · 钟表匠之女 · 右袖口留有第 7 章火漆印记。' },
            { role: 'Timeline', state: '无冲突', text: '1932 年秋于南城渡口出现，与第 11 章电报记录一致。' },
            { role: 'Context', state: '预算内', text: '动态装配分形摘要 1,840 / 80,000 tokens，跳过 1 条待核实传闻。' },
          ],
        }
      : {
          status: 'Hybrid RAG · 4 confirmed memories matched',
          prompt: 'Fetch Lin Wanzhao timeline and possessions prior to Ch.14',
          steps: [
            { role: 'Entity', state: 'Verified', text: 'Lin Wanzhao · Watchmaker daughter · Wax-seal stain from Ch.7.' },
            { role: 'Timeline', state: 'Clean', text: 'Appeared at South Ferry in autumn 1932, matching Ch.11 telegram.' },
            { role: 'Context', state: 'Budget OK', text: 'Assembled fractal summary (1,840 / 80,000 tokens). Skipped 1 rumor.' },
          ],
        }
  }
  return isZh.value
    ? {
        status: 'ReAct Loop · 第 3/12 轮 · 本地磁盘模式',
        prompt: '接续「雨夜茶馆」最后一段，通过动作和眼神暗示沈衡已识破密信',
        steps: [
          { role: 'Tool', state: 'read_file', text: '读取 设定/人物/沈衡.md 与 前文/第14章.md 尾部 1,200 字。' },
          { role: 'Draft', state: '流式生成', text: '茶盖轻磕杯沿，停了半息。他没有拆开蜡封，只把信纸往烛影里推了半寸……' },
          { role: 'Guard', state: '人工确认', text: '写入正文前暂停，支持对比 Diff 或一键回滚至 Saga 快照。' },
        ],
      }
    : {
        status: 'ReAct Loop · Round 3/12 · Local Disk Mode',
        prompt: 'Continue the last scene: show through gestures that Shen Heng noticed the forged seal',
        steps: [
          { role: 'Tool', state: 'read_file', text: 'Loaded characters/shen_heng.md and trailing 1,200 chars of Ch.14.' },
          { role: 'Draft', state: 'Streaming', text: 'The porcelain lid clicked once and stilled. Without breaking the wax, he slid the letter into candlelight...' },
          { role: 'Guard', state: 'Human Gate', text: 'Paused before disk write. Review diff or roll back via Saga snapshot.' },
        ],
      }
})

const checkCloudBinaryExists = async (url: string): Promise<boolean> => {
  try {
    if (!url.startsWith('https://writer.aixoai.com/download/') && !url.startsWith('/download/')) {
      return false
    }
    const res = await fetch(url, { method: 'HEAD' })
    const contentType = res.headers.get('content-type') || ''
    return res.ok && !contentType.includes('text/html')
  } catch {
    return false
  }
}

onMounted(async () => {
  try {
    const res = await fetch('/api/v1/app/version', { headers: { Accept: 'application/json' } })
    if (res.ok) {
      const data = (await res.json()) as AppVersionPayload
      const resolvedSetup = data.downloadUrl && !data.downloadUrl.includes('aixora.store')
        ? data.downloadUrl
        : 'https://writer.aixoai.com/download/AiWriter_latest_setup.exe'
      const resolvedPortable = data.portableUrl && !data.portableUrl.includes('aixora.store')
        ? data.portableUrl
        : 'https://writer.aixoai.com/download/AiWriter_latest.exe'
      const exists = await checkCloudBinaryExists(resolvedSetup)

      versionInfo.value = {
        latestVersion: data.latestVersion || versionInfo.value.latestVersion,
        releaseDate: data.releaseDate || versionInfo.value.releaseDate,
        changelog: Array.isArray(data.changelog) && data.changelog.length > 0 ? data.changelog : versionInfo.value.changelog,
        downloadUrl: resolvedSetup,
        portableUrl: resolvedPortable,
        loadedFromApi: true,
        hasCloudBinary: exists,
      }
    }
  } catch {
    // Graceful fallback when backend is unreachable during preview
  }
})
</script>

<template>
  <div class="site-shell min-h-screen bg-[#faf8f4] text-[#1c1917] antialiased selection:bg-[#e7d5ad] selection:text-[#1c1917]">
    <!-- Subtle Warm Gold Ambient Glow -->
    <div class="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div class="absolute left-1/2 top-[-220px] h-[480px] w-[940px] -translate-x-1/2 rounded-full bg-[#d4af62]/20 blur-[120px]"></div>
      <div class="absolute right-[-160px] top-[38%] h-[380px] w-[380px] rounded-full bg-[#e7ce96]/25 blur-[110px]"></div>
      <div class="bg-grid-pattern absolute inset-0 opacity-40"></div>
    </div>

    <!-- Header -->
    <header class="sticky top-0 z-40 border-b border-[#b8934a]/20 bg-[#faf8f4]/85 backdrop-blur-xl">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="#top" class="flex items-center gap-2.5 text-[#1c1917] transition hover:opacity-85">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b8934a]/35 bg-white p-1 shadow-sm">
            <img src="/logo.svg" alt="AiWriter" class="h-full w-full object-contain" />
          </div>
          <span class="text-base font-semibold tracking-tight">AiWriter</span>
          <span class="hidden rounded-full border border-[#b8934a]/35 bg-[#f5ecd7]/80 px-2 py-0.5 font-mono text-[10px] font-medium text-[#8f6e2d] sm:inline-flex">
            v{{ versionInfo.latestVersion }}
          </span>
        </a>

        <nav class="hidden items-center gap-6 text-sm text-[#57534e] md:flex">
          <a href="#features" class="transition hover:text-[#8f6e2d]">{{ content.nav.features }}</a>
          <a href="#workbench" class="transition hover:text-[#8f6e2d]">{{ content.nav.workbench }}</a>
          <a href="#architecture" class="transition hover:text-[#8f6e2d]">{{ content.nav.architecture }}</a>
          <a href="#download" class="transition hover:text-[#8f6e2d]">{{ content.nav.download }}</a>
          <a
            :href="PROFILE_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 transition hover:text-[#8f6e2d]"
          >
            {{ content.nav.author }}
            <span class="text-xs opacity-60">↗</span>
          </a>
        </nav>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex h-8 items-center rounded-lg border border-[#b8934a]/25 bg-white/80 px-2.5 font-mono text-xs text-[#57534e] transition hover:border-[#b8934a]/50 hover:bg-white hover:text-[#8f6e2d]"
            @click="toggleLocale"
          >
            {{ locale === 'zh' ? 'EN' : '中文' }}
          </button>

          <router-link
            v-if="!authStore.isAuthenticated"
            to="/register"
            class="hidden h-8 items-center rounded-lg border border-[#b8934a]/25 bg-white/80 px-3 text-xs font-medium text-[#1c1917] transition hover:border-[#b8934a]/50 hover:bg-[#f6f1e6] sm:inline-flex"
          >
            {{ content.nav.register }}
          </router-link>

          <router-link
            :to="consoleTarget"
            class="inline-flex h-8 items-center rounded-lg bg-gradient-to-br from-[#c7a257] to-[#a9833a] px-3.5 text-xs font-semibold text-[#fffdf8] shadow-sm transition hover:from-[#b8934a] hover:to-[#96722d]"
          >
            {{ authStore.isAuthenticated ? content.nav.console : content.nav.login }}
          </router-link>

          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#b8934a]/25 bg-white/80 text-[#57534e] md:hidden"
            :aria-label="mobileMenuOpen ? 'Close menu' : 'Open menu'"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path v-if="!mobileMenuOpen" stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              <path v-else stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Mobile Menu -->
      <div v-if="mobileMenuOpen" class="border-t border-[#b8934a]/20 bg-[#faf8f4] px-4 py-3 md:hidden">
        <div class="flex flex-col gap-2 text-sm text-[#57534e]">
          <a href="#features" class="rounded-md px-2 py-1.5 hover:bg-[#f5ecd7]/70" @click="mobileMenuOpen = false">{{ content.nav.features }}</a>
          <a href="#workbench" class="rounded-md px-2 py-1.5 hover:bg-[#f5ecd7]/70" @click="mobileMenuOpen = false">{{ content.nav.workbench }}</a>
          <a href="#architecture" class="rounded-md px-2 py-1.5 hover:bg-[#f5ecd7]/70" @click="mobileMenuOpen = false">{{ content.nav.architecture }}</a>
          <a href="#download" class="rounded-md px-2 py-1.5 hover:bg-[#f5ecd7]/70" @click="mobileMenuOpen = false">{{ content.nav.download }}</a>
          <a :href="PROFILE_URL" target="_blank" rel="noopener noreferrer" class="rounded-md px-2 py-1.5 hover:bg-[#f5ecd7]/70">
            {{ content.nav.author }} ↗
          </a>
        </div>
      </div>
    </header>

    <main id="top" class="relative z-10">
      <!-- Hero -->
      <section class="mx-auto max-w-6xl px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-28">
        <div class="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-[#b8934a]/35 bg-[#f5ecd7]/75 px-3.5 py-1 font-mono text-xs font-medium text-[#8f6e2d]">
          <span class="h-1.5 w-1.5 rounded-full bg-[#b8934a]"></span>
          {{ content.hero.badge }}
        </div>

        <h1 class="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-[#1c1917] sm:text-6xl sm:leading-[1.12]">
          {{ content.hero.titleLine1 }}
          <span class="block bg-gradient-to-r from-[#96722d] via-[#c7a257] to-[#8b6928] bg-clip-text text-transparent">
            {{ content.hero.titleLine2 }}
          </span>
        </h1>

        <p class="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#57534e] sm:text-lg">
          {{ content.hero.subtitle }}
        </p>

        <div class="mt-9 flex flex-wrap items-center justify-center gap-3">
          <a
            href="#download"
            class="inline-flex h-11 items-center gap-2 rounded-xl border border-[#8f6e2d]/20 bg-gradient-to-br from-[#c7a257] to-[#a9833a] px-6 text-sm font-semibold text-[#fffdf8] shadow-lg shadow-[#b8934a]/25 transition hover:from-[#b8934a] hover:to-[#96722d]"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" />
            </svg>
            {{ content.hero.ctaDownload }}
          </a>

          <router-link
            :to="consoleTarget"
            class="inline-flex h-11 items-center gap-2 rounded-xl border border-[#b8934a]/30 bg-white px-6 text-sm font-medium text-[#1c1917] shadow-sm transition hover:border-[#b8934a]/55 hover:bg-[#f6f1e6]"
          >
            {{ content.hero.ctaConsole }}
          </router-link>

          <a
            :href="GITHUB_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#57534e] transition hover:text-[#8f6e2d]"
          >
            <svg class="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            {{ content.hero.ctaGithub }}
          </a>
        </div>

        <!-- Metrics Strip -->
        <div class="mx-auto mt-16 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
          <div
            v-for="metric in content.metrics"
            :key="metric.label"
            class="rounded-2xl border border-[#b8934a]/22 bg-white px-4 py-4 text-left shadow-[0_8px_24px_rgba(143,110,45,0.06)]"
          >
            <div class="font-mono text-xl font-bold text-[#8f6e2d]">{{ metric.value }}</div>
            <div class="mt-1 text-xs leading-snug text-[#57534e]">{{ metric.label }}</div>
          </div>
        </div>
      </section>

      <!-- Interactive Workbench Preview -->
      <section id="workbench" class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div class="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p class="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#8f6e2d]">{{ content.workbench.eyebrow }}</p>
            <h2 class="mt-2 text-2xl font-bold tracking-tight text-[#1c1917] sm:text-3xl">{{ content.workbench.title }}</h2>
            <p class="mt-2 max-w-xl text-sm text-[#57534e]">{{ content.workbench.desc }}</p>
          </div>
          <div class="flex flex-wrap gap-1.5 rounded-xl border border-[#b8934a]/25 bg-white/85 p-1 shadow-sm">
            <button
              v-for="tab in content.workbench.tabs"
              :key="tab.id"
              type="button"
              class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
              :class="activeTab === tab.id ? 'bg-gradient-to-br from-[#c7a257] to-[#a9833a] text-[#fffdf8] shadow-sm' : 'text-[#57534e] hover:text-[#8f6e2d]'"
              @click="activeTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <!-- Simulated Desktop Studio (Warm Paper Edition) -->
        <div class="overflow-hidden rounded-2xl border border-[#b8934a]/30 bg-white shadow-[0_18px_50px_rgba(143,110,45,0.1)]">
          <div class="flex items-center justify-between border-b border-[#b8934a]/20 bg-[#f8f3e8] px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="h-2.5 w-2.5 rounded-full bg-[#dfd1b2]"></span>
              <span class="h-2.5 w-2.5 rounded-full bg-[#dfd1b2]"></span>
              <span class="h-2.5 w-2.5 rounded-full bg-[#dfd1b2]"></span>
              <span class="ml-3 font-mono text-[11px] text-[#78716c]">AiWriter Desktop · ~/Books/NightTeahouse</span>
            </div>
            <span class="rounded-md border border-[#b8934a]/35 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#8f6e2d]">
              {{ previewContent.status }}
            </span>
          </div>

          <div class="grid grid-cols-1 divide-y divide-[#b8934a]/15 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <!-- File Tree -->
            <aside class="hidden bg-[#fdfbf7] p-4 font-mono text-xs text-[#57534e] lg:col-span-3 lg:block">
              <div class="mb-3 text-[10px] uppercase tracking-widest text-[#9a8b70]">Library</div>
              <ul class="space-y-1.5">
                <li class="rounded-md px-2 py-1 font-medium text-[#1c1917]">▾ 01_正文</li>
                <li class="rounded-md px-2 py-1 pl-5 text-[#78716c]">第12章_电报.md</li>
                <li class="rounded-md px-2 py-1 pl-5 text-[#78716c]">第13章_渡口.md</li>
                <li class="rounded-md bg-[#f5ecd7] px-2 py-1 pl-5 font-medium text-[#8f6e2d]">第14章_雨夜茶馆.md</li>
                <li class="mt-2 rounded-md px-2 py-1 font-medium text-[#1c1917]">▾ 02_设定与世界观</li>
                <li class="rounded-md px-2 py-1 pl-5 text-[#78716c]">沈衡.md</li>
                <li class="rounded-md px-2 py-1 pl-5 text-[#78716c]">林晚照.md</li>
                <li class="rounded-md px-2 py-1 pl-5 text-[#78716c]">时间线.json</li>
                <li class="mt-2 rounded-md px-2 py-1 text-[#78716c]">▸ .aiwriter / backups</li>
              </ul>
            </aside>

            <!-- Editor Pane -->
            <div class="bg-[#fffefc] p-5 sm:p-6 lg:col-span-5">
              <div class="mb-4 flex items-center justify-between border-b border-[#b8934a]/15 pb-3">
                <span class="font-mono text-xs font-medium text-[#1c1917]">{{ isZh ? '第14章_雨夜茶馆.md' : 'ch14_rainy_teahouse.md' }}</span>
                <span class="font-mono text-[11px] text-[#78716c]">Markdown · UTF-8</span>
              </div>
              <div class="space-y-3 text-sm leading-7 text-[#44403c]">
                <p class="font-semibold text-[#1c1917]">{{ isZh ? '十四、雨夜茶馆' : 'Chapter 14 — Rainy Teahouse' }}</p>
                <p class="text-[#57534e]">
                  {{
                    isZh
                      ? '檐下的雨帘被风斜斜掀开一角，铜壶里的水刚翻出第一串细泡。林晚照把那封未拆的信放在桌面中央，指腹在火漆边缘停了一瞬。'
                      : 'Wind peeled back the curtain of rain beneath the eaves as the copper kettle stirred. Lin Wanzhao set the unopened letter between them, her thumb lingering on the wax seal.'
                  }}
                </p>
                <p class="rounded-lg border border-[#b8934a]/30 bg-[#faf4e6] px-3 py-2 text-[#5c4519]">
                  {{ previewContent.steps[1].text }}
                </p>
              </div>
            </div>

            <!-- Agent Panel -->
            <div class="bg-[#fbf8f1] p-5 lg:col-span-4">
              <div class="mb-3 rounded-lg border border-[#b8934a]/25 bg-white px-3 py-2 text-xs text-[#44403c]">
                <span class="mr-1.5 font-mono text-[10px] font-semibold uppercase text-[#b8934a]">Prompt</span>
                {{ previewContent.prompt }}
              </div>
              <div class="space-y-2.5">
                <div
                  v-for="step in previewContent.steps"
                  :key="step.role"
                  class="rounded-xl border border-[#b8934a]/22 bg-white p-3 shadow-sm"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-xs font-semibold text-[#1c1917]">{{ step.role }}</span>
                    <span class="rounded bg-[#f5ecd7] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8f6e2d]">{{ step.state }}</span>
                  </div>
                  <p class="mt-1.5 text-xs leading-relaxed text-[#57534e]">{{ step.text }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Features Bento Grid -->
      <section id="features" class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div class="mb-10">
          <p class="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#8f6e2d]">{{ content.features.eyebrow }}</p>
          <h2 class="mt-2 text-2xl font-bold tracking-tight text-[#1c1917] sm:text-3xl">{{ content.features.title }}</h2>
          <p class="mt-2 max-w-2xl text-sm text-[#57534e]">{{ content.features.desc }}</p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="item in content.features.items"
            :key="item.title"
            class="group rounded-2xl border border-[#b8934a]/22 bg-white p-6 shadow-[0_8px_24px_rgba(143,110,45,0.05)] transition hover:-translate-y-0.5 hover:border-[#b8934a]/50 hover:shadow-[0_14px_34px_rgba(143,110,45,0.1)]"
          >
            <div class="mb-3 inline-flex rounded-md border border-[#b8934a]/30 bg-[#f8f2e4] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#8f6e2d]">
              {{ item.tag }}
            </div>
            <h3 class="text-base font-semibold text-[#1c1917]">{{ item.title }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#57534e]">{{ item.desc }}</p>
          </article>
        </div>
      </section>

      <!-- Architecture -->
      <section id="architecture" class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div class="mb-10">
          <p class="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#8f6e2d]">{{ content.architecture.eyebrow }}</p>
          <h2 class="mt-2 text-2xl font-bold tracking-tight text-[#1c1917] sm:text-3xl">{{ content.architecture.title }}</h2>
          <p class="mt-2 max-w-2xl text-sm text-[#57534e]">{{ content.architecture.desc }}</p>
        </div>

        <div class="grid gap-4 md:grid-cols-3">
          <div
            v-for="(node, idx) in content.architecture.nodes"
            :key="node.layer"
            class="relative rounded-2xl border border-[#b8934a]/25 bg-white p-6 shadow-[0_8px_24px_rgba(143,110,45,0.06)]"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-[10px] font-medium tracking-widest text-[#78716c]">{{ node.layer }}</span>
              <span class="font-mono text-xs font-semibold text-[#b8934a]">0{{ idx + 1 }}</span>
            </div>
            <h3 class="mt-2 text-base font-semibold text-[#1c1917]">{{ node.title }}</h3>
            <ul class="mt-4 space-y-2 text-xs text-[#57534e]">
              <li v-for="line in node.items" :key="line" class="flex items-start gap-2">
                <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b8934a]"></span>
                <span>{{ line }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- Download Center -->
      <section id="download" class="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6">
        <div class="overflow-hidden rounded-3xl border border-[#b8934a]/35 bg-gradient-to-b from-[#faf3e3] via-white to-white p-6 shadow-[0_18px_48px_rgba(143,110,45,0.1)] sm:p-10">
          <div class="grid gap-8 lg:grid-cols-12">
            <div class="lg:col-span-7">
              <p class="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#8f6e2d]">{{ content.download.eyebrow }}</p>
              <h2 class="mt-2 text-3xl font-bold tracking-tight text-[#1c1917]">{{ content.download.title }}</h2>
              <p class="mt-2 text-sm text-[#57534e]">{{ content.download.desc }}</p>

              <!-- Honest Status Notice -->
              <div
                class="mt-5 rounded-xl border px-4 py-3 text-xs leading-relaxed"
                :class="versionInfo.hasCloudBinary
                  ? 'border-emerald-600/25 bg-emerald-50 text-emerald-900'
                  : 'border-[#b8934a]/35 bg-[#f7eed9] text-[#6d5320]'"
              >
                {{ versionInfo.hasCloudBinary ? content.download.statusReady : content.download.statusPending }}
              </div>

              <div class="mt-6 flex flex-wrap gap-3">
                <a
                  :href="versionInfo.hasCloudBinary ? versionInfo.downloadUrl : RELEASES_URL"
                  :target="versionInfo.hasCloudBinary ? undefined : '_blank'"
                  rel="noopener noreferrer"
                  class="inline-flex h-11 items-center gap-2 rounded-xl border border-[#8f6e2d]/20 bg-gradient-to-br from-[#c7a257] to-[#a9833a] px-5 text-sm font-semibold text-[#fffdf8] shadow-md shadow-[#b8934a]/25 transition hover:from-[#b8934a] hover:to-[#96722d]"
                >
                  <span>{{ content.download.setupBtn }}</span>
                  <span
                    v-if="!versionInfo.hasCloudBinary"
                    class="rounded bg-white/25 px-1.5 py-0.5 font-mono text-[10px] text-[#fffdf8]"
                  >
                    {{ content.download.pendingBadge }}
                  </span>
                </a>

                <a
                  :href="versionInfo.hasCloudBinary ? versionInfo.portableUrl : RELEASES_URL"
                  :target="versionInfo.hasCloudBinary ? undefined : '_blank'"
                  rel="noopener noreferrer"
                  class="inline-flex h-11 items-center gap-2 rounded-xl border border-[#b8934a]/30 bg-white px-5 text-sm font-medium text-[#1c1917] shadow-sm transition hover:border-[#b8934a]/55 hover:bg-[#f6f1e6]"
                >
                  {{ content.download.portableBtn }}
                </a>

                <a
                  :href="RELEASES_URL"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[#8f6e2d] transition hover:text-[#6d5320]"
                >
                  {{ content.download.githubBtn }} ↗
                </a>
              </div>

              <p class="mt-4 text-xs text-[#78716c]">
                {{ content.download.requirements }} · {{ content.download.releaseDateLabel }}:
                <span class="font-mono text-[#57534e]">{{ versionInfo.releaseDate }}</span>
              </p>
            </div>

            <div class="lg:col-span-5">
              <div class="rounded-2xl border border-[#b8934a]/25 bg-[#fdfbf7] p-5">
                <div class="text-xs font-semibold text-[#1c1917]">{{ content.download.changelogTitle }}</div>
                <ul class="mt-3 space-y-2 text-xs text-[#57534e]">
                  <li v-for="line in versionInfo.changelog" :key="line" class="flex items-start gap-2">
                    <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b8934a]"></span>
                    <span>{{ line }}</span>
                  </li>
                </ul>

                <div class="mt-5 border-t border-[#b8934a]/20 pt-4">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-[#1c1917]">{{ content.download.buildTitle }}</span>
                    <button
                      type="button"
                      class="rounded-md border border-[#b8934a]/30 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#8f6e2d] hover:bg-[#f5ecd7]"
                      @click="copyBuildCommand"
                    >
                      {{ copiedCmd ? content.download.copied : content.download.copy }}
                    </button>
                  </div>
                  <pre class="mt-2 overflow-x-auto rounded-lg border border-[#b8934a]/20 bg-[#f6f1e6] p-3 font-mono text-[11px] leading-relaxed text-[#3f3b37]"><code>git clone https://github.com/dengruixin888/AiWriter.git
cd AiWriter/client &amp;&amp; npm install &amp;&amp; npm run tauri:build</code></pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- Footer -->
    <footer class="relative z-10 border-t border-[#b8934a]/20 bg-white/60">
      <div class="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div class="max-w-sm">
          <div class="flex items-center gap-2">
            <img src="/logo.svg" alt="AiWriter" class="h-6 w-6 object-contain" />
            <span class="text-sm font-semibold text-[#1c1917]">AiWriter</span>
          </div>
          <p class="mt-3 text-xs leading-relaxed text-[#78716c]">{{ content.footer.tagline }}</p>
          <p class="mt-4 text-xs text-[#57534e]">
            {{ content.footer.authorLine }} ·
            <a :href="PROFILE_URL" target="_blank" rel="noopener noreferrer" class="font-medium text-[#8f6e2d] hover:underline">
              profile.aixoai.com
            </a>
          </p>
        </div>

        <div class="flex gap-12 text-xs">
          <div class="space-y-2.5">
            <div class="font-semibold text-[#1c1917]">{{ content.footer.colProduct }}</div>
            <ul class="space-y-2 text-[#78716c]">
              <li><router-link to="/login" class="hover:text-[#8f6e2d]">{{ content.nav.login }}</router-link></li>
              <li><router-link to="/register" class="hover:text-[#8f6e2d]">{{ content.nav.register }}</router-link></li>
              <li><router-link to="/purchase" class="hover:text-[#8f6e2d]">{{ content.footer.purchaseLink }}</router-link></li>
              <li><router-link to="/admin" class="hover:text-[#8f6e2d]">{{ content.footer.adminLink }}</router-link></li>
            </ul>
          </div>
          <div class="space-y-2.5">
            <div class="font-semibold text-[#1c1917]">{{ content.footer.colEcosystem }}</div>
            <ul class="space-y-2 text-[#78716c]">
              <li><a :href="GITHUB_URL" target="_blank" rel="noopener noreferrer" class="hover:text-[#8f6e2d]">GitHub</a></li>
              <li><a :href="RELEASES_URL" target="_blank" rel="noopener noreferrer" class="hover:text-[#8f6e2d]">Releases</a></li>
              <li>
                <a :href="PROFILE_URL" target="_blank" rel="noopener noreferrer" class="hover:text-[#8f6e2d]">
                  {{ content.footer.visitProfile }}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.bg-grid-pattern {
  background-image:
    linear-gradient(rgba(184, 147, 74, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(184, 147, 74, 0.08) 1px, transparent 1px);
  background-size: 56px 56px;
}
</style>
