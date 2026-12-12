<template>
  <AppLayout>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ title }}</h1>
        <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">{{ description }}</p>
      </div>
      <button class="btn btn-secondary" :disabled="loading" @click="load">刷新</button>
    </div>

    <div v-if="error" class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
      {{ error }}
    </div>

    <div v-else class="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-dark-700 dark:bg-dark-900">
      <div class="border-b border-gray-100 px-5 py-4 text-sm text-gray-500 dark:border-dark-700 dark:text-dark-400">
        {{ rows.length }} 条记录
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full text-left text-sm">
          <thead class="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-dark-800 dark:text-dark-400">
            <tr><th v-for="column in columns" :key="column" class="px-5 py-3 font-semibold">{{ labels[column] || column }}</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-800">
            <tr v-if="loading"><td :colspan="columns.length" class="px-5 py-8 text-center text-gray-500">加载中…</td></tr>
            <tr v-else-if="!rows.length"><td :colspan="columns.length" class="px-5 py-8 text-center text-gray-500">暂无数据</td></tr>
            <tr v-for="row in rows" v-else :key="String(row.id || row.skill_name || row.plan_key || JSON.stringify(row))" class="hover:bg-gray-50 dark:hover:bg-dark-800/50">
              <td v-for="column in columns" :key="column" class="max-w-[360px] truncate px-5 py-3 text-gray-700 dark:text-dark-200" :title="formatValue(row[column])">{{ formatValue(row[column]) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { fetchAiWriterResource, type AiWriterResource } from '@/api/aiwriterAdmin'

const route = useRoute()
const resource = computed<AiWriterResource>(() => (String(route.meta.aiwriterResource || 'projects') as AiWriterResource))
const title = computed(() => String(route.meta.title || 'AiWriter 管理资源'))
const description = computed(() => String(route.meta.description || 'AiWriter 管理数据'))
const loading = ref(true)
const error = ref('')
const rows = ref<Record<string, any>[]>([])

const labels: Record<string, string> = {
  id: 'ID', title: '标题', name: '名称', skill_name: '技能标识', description: '描述',
  project_title: '作品', owner_email: '所有者', email: '邮箱', status: '状态',
  task_type: '任务类型', model_count: '模型数', member_count: '成员数', file_count: '文件数',
  builtin: '内置', enabled: '启用', version: '版本',
  created_at: '创建时间', updated_at: '更新时间', byte_count: '字节数',
  device_id: '设备', content_hash: '内容哈希', user_id: '用户 ID', project_id: '作品 ID',
  custom_model_enabled: '自定义服务'
}

const columns = computed(() => {
  const preferred: Record<AiWriterResource, string[]> = {
    projects: ['title', 'genre', 'owner_email', 'member_count', 'file_count', 'updated_at'],
    skills: ['skill_name', 'title', 'description', 'builtin', 'enabled', 'version'],
    tasks: ['task_type', 'status', 'project_title', 'created_by', 'created_at', 'error_code'],
    backups: ['project_title', 'device_id', 'file_count', 'byte_count', 'created_at'],
    settings: ['product', 'version', 'defaultModel', 'agentMaxIterations', 'storage'],
    diagnostics: ['application', 'java', 'schemaVersion', 'users', 'projects', 'files', 'tasks'],
    plans: ['plan_key', 'name', 'custom_model_enabled', 'max_devices', 'enabled']
  }
  return preferred[resource.value]
})

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchAiWriterResource(resource.value)
    if (resource.value === 'settings') rows.value = [result]
    else rows.value = Array.isArray(result) ? result : result?.items || []
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '当前模块暂未启用'
  } finally { loading.value = false }
}

onMounted(load)
</script>
