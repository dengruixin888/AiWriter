<template>
  <AppLayout>
    <section class="resource-page">
      <header class="resource-heading">
        <div><p class="resource-eyebrow">WORKSPACE / 系统资源</p><h1>{{ title }}</h1><p>{{ description }}</p></div>
        <button class="resource-button" :disabled="loading" @click="load"><span :class="{ spinning: loading }" aria-hidden="true">↻</span>{{ loading ? '读取中' : '刷新数据' }}</button>
      </header>
      <div class="resource-summary">
        <div><span>当前记录</span><strong>{{ loading ? '—' : rows.length.toLocaleString() }}</strong><small>已加载的数据</small></div>
        <div><span>数据状态</span><strong class="resource-state"><i :class="{ failed: error }"></i>{{ loading ? '同步中' : error ? '读取异常' : '已同步' }}</strong><small>{{ refreshedAt || '等待首次同步' }}</small></div>
        <div class="resource-summary-note"><span class="resource-section-number">01</span><p>清晰掌握<br /><b>每一项系统资源。</b></p></div>
      </div>
      <div v-if="error" class="resource-error" role="alert"><div><strong>数据暂时无法读取</strong><p>{{ error }}</p></div><button class="resource-button" @click="load">重新加载</button></div>
      <section v-else class="resource-table-panel" :aria-busy="loading">
        <div class="resource-toolbar"><div><h2>资源清单</h2><span>{{ filteredRows.length }} 条结果</span></div><label class="resource-search"><span aria-hidden="true">⌕</span><input v-model="keyword" type="search" aria-label="搜索资源" placeholder="搜索当前资源…" /></label></div>
        <div class="resource-scroll">
          <table><thead><tr><th class="resource-index">序号</th><th v-for="column in columns" :key="column">{{ labels[column] || column }}</th></tr></thead>
            <tbody>
              <tr v-if="loading"><td :colspan="columns.length + 1" class="resource-empty"><span class="resource-empty-symbol spinning" aria-hidden="true">↻</span><h3>正在读取资源</h3><p>数据将在加载完成后显示。</p></td></tr>
              <tr v-else-if="!filteredRows.length"><td :colspan="columns.length + 1" class="resource-empty"><span class="resource-empty-symbol" aria-hidden="true">▤</span><h3>{{ keyword ? '没有找到匹配的资源' : '暂无资源记录' }}</h3><p>{{ keyword ? '尝试其他关键词，或清除搜索条件。' : '资源产生后，会显示在这里。' }}</p><button v-if="keyword" class="resource-button" @click="keyword = ''">清除搜索</button></td></tr>
              <tr v-for="(row, index) in filteredRows" v-else :key="String(row.id || row.skill_name || row.plan_key || JSON.stringify(row))"><td class="resource-index">{{ String(index + 1).padStart(2, '0') }}</td><td v-for="column in columns" :key="column" :title="formatValue(row[column])"><span v-if="typeof row[column] === 'boolean'" class="resource-badge" :class="{ off: !row[column] }"><i></i>{{ row[column] ? '已启用' : '未启用' }}</span><span v-else :class="{ 'resource-mono': ['id', 'version', 'plan_key', 'skill_name', 'schemaVersion'].includes(column) }">{{ formatValue(row[column]) }}</span></td></tr>
            </tbody>
          </table>
        </div>
        <footer class="resource-table-footer"><span>共 {{ rows.length }} 条资源</span><span>数据来源于当前管理服务</span></footer>
      </section>
    </section>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { fetchAiWriterResource, type AiWriterResource } from '@/api/aiwriterAdmin'

const route = useRoute()
const resource = computed<AiWriterResource>(() => (String(route.meta.aiwriterResource || 'projects') as AiWriterResource))
const title = computed(() => String(route.meta.title || 'AiWriter 管理资源'))
const description = computed(() => String(route.meta.description || '查看、检索并核对当前系统资源。'))
const loading = ref(true)
const error = ref('')
const keyword = ref('')
const refreshedAt = ref('')
const rows = ref<Record<string, any>[]>([])
let requestId = 0
const labels: Record<string, string> = {
  id: '资源 ID', title: '标题', name: '名称', skill_name: '技能标识', description: '描述', email: '邮箱', status: '状态',
  task_type: '任务类型', model_count: '模型数', builtin: '内置资源', enabled: '启用状态', version: '版本', created_at: '创建时间', updated_at: '更新时间',
  custom_model_enabled: '自定义服务', product: '产品', defaultModel: '默认模型', agentMaxIterations: 'Agent 轮次', storage: '存储方式',
  application: '应用', java: 'Java 版本', schemaVersion: '数据库版本', users: '用户数', tasks: '任务数', plan_key: '套餐标识', max_devices: '设备上限'
}
const columns = computed(() => {
  const preferred: Record<AiWriterResource, string[]> = {
    projects: [], skills: ['skill_name', 'title', 'description', 'builtin', 'enabled', 'version'],
    tasks: ['task_type', 'status', 'created_at', 'updated_at', 'error_code'], backups: [],
    settings: ['product', 'version', 'defaultModel', 'agentMaxIterations', 'storage'],
    diagnostics: ['application', 'java', 'schemaVersion', 'users', 'tasks'],
    plans: ['plan_key', 'name', 'custom_model_enabled', 'max_devices', 'enabled']
  }
  return preferred[resource.value].length ? preferred[resource.value] : [...new Set(rows.value.flatMap(row => Object.keys(row)))].slice(0, 10)
})
const filteredRows = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase()
  return query ? rows.value.filter(row => columns.value.some(column => formatValue(row[column]).toLocaleLowerCase().includes(query))) : rows.value
})
function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
async function load() {
  const currentRequest = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await fetchAiWriterResource(resource.value)
    if (currentRequest !== requestId) return
    rows.value = Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : result && typeof result === 'object' ? [result] : []
    refreshedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  } catch (cause) {
    if (currentRequest === requestId) error.value = cause instanceof Error ? cause.message : '当前模块暂未启用'
  } finally { if (currentRequest === requestId) loading.value = false }
}
watch(resource, () => { keyword.value = ''; rows.value = []; refreshedAt.value = ''; void load() }, { immediate: true })
</script>

<style scoped>
.resource-page{max-width:1560px;margin:0 auto;color:var(--console-ink,#23272f);min-width:0}.resource-heading{display:flex;justify-content:space-between;align-items:center;gap:22px;margin-bottom:29px}.resource-eyebrow{font-size:10px!important;letter-spacing:2px;color:var(--console-accent,#b75b35)!important;margin-bottom:10px!important}.resource-heading h1{font-size:29px;letter-spacing:-.8px;font-weight:600;margin:0 0 9px}.resource-heading p{color:var(--console-muted,#77776f);font-size:12px;line-height:1.8}.resource-button{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:36px;padding:8px 14px;border:1px solid var(--console-line,#e4e0d8);background:var(--console-surface,#fffefa);font-size:12px;border-radius:5px;white-space:nowrap}.resource-button:hover{border-color:var(--console-accent,#b75b35);color:var(--console-accent,#b75b35)}.resource-button:disabled{opacity:.5;cursor:wait}.resource-button:focus-visible,.resource-search:focus-within{outline:2px solid var(--console-accent,#b75b35);outline-offset:3px}
.resource-summary{display:grid;grid-template-columns:1fr 1.2fr 1fr;border-top:1px solid var(--console-line,#e4e0d8);border-bottom:1px solid var(--console-line,#e4e0d8);padding:24px 0;margin-bottom:27px}.resource-summary>div{padding:0 28px;border-left:1px solid var(--console-line,#e4e0d8)}.resource-summary>div:first-child{padding-left:0;border-left:0}.resource-summary span{font-size:11px;color:var(--console-muted,#77776f)}.resource-summary strong{display:block;font-family:Georgia,serif;font-size:34px;line-height:1.6;font-weight:400}.resource-summary small{font-size:10px;color:var(--console-muted,#77776f)}.resource-summary .resource-state{display:flex;gap:9px;align-items:center;font-family:inherit;font-size:22px;line-height:2.5}.resource-state i{width:7px;height:7px;border-radius:50%;background:#6a856e}.resource-state i.failed{background:#b75b35}.resource-summary-note{display:flex;gap:22px;align-items:center}.resource-summary .resource-section-number{font-family:Georgia,serif;font-size:47px;line-height:1;color:var(--console-line,#e4e0d8)}.resource-summary-note p{font-size:13px;line-height:1.9;color:var(--console-muted,#77776f)}.resource-summary-note b{font-weight:500;color:var(--console-ink,#23272f)}
.resource-table-panel{border:1px solid var(--console-line,#e4e0d8);border-radius:7px;background:var(--console-surface,#fffefa);overflow:hidden}.resource-toolbar{padding:18px 21px;display:flex;align-items:center;justify-content:space-between;gap:18px}.resource-toolbar>div{display:flex;align-items:center;gap:12px}.resource-toolbar h2{font-size:13px;font-weight:600}.resource-toolbar>div>span{font-size:10px;color:var(--console-muted,#77776f);background:var(--console-bg,#f5f3ee);padding:3px 7px;border-radius:3px}.resource-search{display:flex;align-items:center;gap:9px;padding:0 10px;height:35px;border:1px solid var(--console-line,#e4e0d8);border-radius:4px;width:250px;max-width:100%;color:var(--console-muted,#77776f)}.resource-search>span{font-size:22px}.resource-search input{background:transparent;min-width:0;flex:1;border:0;outline:0;font-size:11px;color:var(--console-ink,#23272f);box-shadow:none}.resource-search kbd{font-size:10px;color:#aaa79e;border:1px solid var(--console-line,#e4e0d8);border-radius:3px;padding:0 4px}.resource-scroll{overflow-x:auto}table{width:100%;font-size:12px;text-align:left;white-space:nowrap}th{padding:12px 19px;font-size:10px;font-weight:500;letter-spacing:.4px;background:var(--console-bg,#f5f3ee);color:var(--console-muted,#77776f);border-top:1px solid var(--console-line,#e4e0d8);border-bottom:1px solid var(--console-line,#e4e0d8)}td{padding:17px 19px;border-bottom:1px solid var(--console-line,#e4e0d8);max-width:350px;overflow:hidden;text-overflow:ellipsis}tbody tr:last-child td{border-bottom:0}tbody tr:hover td{background:var(--console-bg,#f5f3ee)}.resource-index{font-family:ui-monospace,monospace;font-size:10px;color:var(--console-muted,#77776f);width:60px}.resource-mono{font-family:ui-monospace,monospace;font-size:11px}.resource-badge{display:inline-flex;gap:6px;align-items:center;font-size:10px;padding:4px 8px;background:#6a856e15;color:#5a755d;border-radius:3px}.resource-badge i{width:4px;height:4px;border-radius:50%;background:currentColor}.resource-badge.off{background:#9a927c15;color:#8b806a}.resource-table-footer{display:flex;gap:20px;justify-content:space-between;border-top:1px solid var(--console-line,#e4e0d8);padding:15px 21px;font-size:10px;color:var(--console-muted,#77776f)}td.resource-empty{padding:58px 20px;text-align:center;white-space:normal}.resource-empty-symbol{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border:1px solid var(--console-line,#e4e0d8);color:var(--console-muted,#77776f);font-size:25px;margin-bottom:15px}.resource-empty h3{font-weight:500;margin:0 0 8px;font-size:13px}.resource-empty p{color:var(--console-muted,#77776f);font-size:11px;line-height:1.8}.resource-empty button{margin-top:18px}.resource-error{display:flex;gap:20px;justify-content:space-between;align-items:center;padding:24px;border:1px solid #b75b3540;background:#b75b3508;font-size:12px}.resource-error strong{font-weight:500}.resource-error p{margin-top:7px;color:var(--console-muted,#77776f)}.spinning{animation:resource-spin 1.4s linear infinite}@keyframes resource-spin{to{transform:rotate(360deg)}}
@media(max-width:750px){.resource-heading{align-items:flex-start}.resource-heading h1{font-size:25px}.resource-summary{grid-template-columns:1fr 1fr}.resource-summary-note{display:none!important}.resource-summary>div{padding:0 20px}.resource-toolbar{align-items:stretch;flex-direction:column}.resource-search{width:100%}.resource-table-footer span:last-child{display:none}th,td{padding:13px}.resource-summary strong{font-size:29px}}
@media(prefers-reduced-motion:reduce){.spinning{animation:none}}
</style>