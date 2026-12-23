<template>
  <AppLayout>
    <div class="registry-console">
    <section class="registry-page space-y-5">
      <header class="registry-heading flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="registry-eyebrow">RESOURCE LIBRARY / 创作资源</p>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-white">提示词广场</h1>
          <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">管理共享提示词的版本、发布、归档与恢复</p>
        </div>
        <div class="registry-actions">
          <button class="btn btn-secondary" :disabled="loading" @click="loadList">刷新</button>
          <input ref="importFileInput" class="hidden" type="file" accept=".json,.md,.txt,text/plain,text/markdown,application/json" @change="handleImportFile" />
          <button class="btn btn-secondary" :disabled="importLoading" @click="openImport">导入提示词</button>
          <button class="btn btn-primary" @click="openCreate">新建提示词</button>
        </div>
      </header>

      <div class="registry-stats" aria-label="资源概况">
        <div><span>资源总数</span><strong>{{ loading ? '—' : total.toLocaleString() }}</strong><small>符合当前筛选条件</small></div>
        <div><span>本页已发布</span><strong>{{ loading ? '—' : items.filter(item => item.enabled && !item.archivedAt).length }}</strong><small>可用于创作的资源</small></div>
        <div><span>本页待发布</span><strong>{{ loading ? '—' : items.filter(item => !item.enabled && !item.archivedAt).length }}</strong><small>草稿与已停用的资源</small></div>
      </div>

      <div v-if="successMessage" role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
        {{ successMessage }}
      </div>

      <form class="registry-filters flex flex-wrap items-center gap-3" @submit.prevent="applyFilters">
        <label class="sr-only" for="prompts-search">搜索提示词</label>
        <input
          id="prompts-search"
          v-model="keyword"
          class="input min-w-[220px] flex-1 sm:max-w-md"
          type="search"
          maxlength="180"
          placeholder="搜索名称、标识或描述"
        />
        <label class="sr-only" for="prompts-status">状态</label>
        <select id="prompts-status" v-model="status" class="input w-full sm:w-44" @change="applyFilters">
          <option value="all">全部状态</option>
          <option value="published">已发布</option>
          <option value="draft">草稿 / 已停用</option>
          <option value="archived">已归档</option>
        </select>
        <button class="btn btn-secondary" type="submit">搜索</button>
        <span class="ml-auto text-sm text-gray-500 dark:text-dark-400">{{ total }} 条</span>
      </form>

      <div v-if="listError" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
        <span>{{ listError }}</span>
        <button class="btn btn-secondary btn-sm" @click="loadList">重试</button>
      </div>

      <div class="registry-table overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div class="registry-table-header"><h2>提示词目录</h2><span>版本管理 · 发布与归档</span></div>
        <div class="overflow-x-auto">
          <table class="min-w-[900px] w-full text-left text-sm">
            <thead class="bg-gray-50 text-xs font-semibold text-gray-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                <th class="px-4 py-3"><button class="hover:text-gray-900 dark:hover:text-white" @click="changeSort('title')">提示词名称{{ sortMark('title') }}</button></th>
                <th class="px-4 py-3"><button class="hover:text-gray-900 dark:hover:text-white" @click="changeSort('promptKey')">标识{{ sortMark('promptKey') }}</button></th>
                <th class="px-4 py-3">状态</th>
                <th class="px-4 py-3"><button class="hover:text-gray-900 dark:hover:text-white" @click="changeSort('version')">版本{{ sortMark('version') }}</button></th>
                <th class="px-4 py-3"><button class="hover:text-gray-900 dark:hover:text-white" @click="changeSort('updatedAt')">最近更新{{ sortMark('updatedAt') }}</button></th>
                <th class="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-dark-800">
              <tr v-if="loading">
                <td colspan="6" class="px-4 py-12 text-center text-gray-500 dark:text-dark-400" aria-live="polite">正在加载提示词…</td>
              </tr>
              <tr v-else-if="!listError && items.length === 0">
                <td colspan="6" class="registry-empty px-4 py-14 text-center">
                  <span class="registry-empty-symbol" aria-hidden="true">P</span>
                  <p class="font-medium text-gray-800 dark:text-gray-100">{{ keyword || status !== 'all' ? '没有匹配的提示词' : '提示词列表为空' }}</p>
                  <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">{{ keyword || status !== 'all' ? '调整搜索或状态条件后重试。' : '创建第一个提示词以开始管理。' }}</p>
                  <button v-if="!keyword && status === 'all'" class="btn btn-primary mt-4" @click="openCreate">新建提示词</button>
                  <button v-else class="btn btn-secondary mt-4" @click="clearFilters">清除筛选</button>
                </td>
              </tr>
              <tr v-for="item in items" v-else :key="item.id" class="hover:bg-gray-50 dark:hover:bg-dark-800/50">
                <td class="max-w-[280px] px-4 py-3">
                  <button class="block max-w-full truncate text-left font-semibold text-gray-900 hover:text-primary-600 dark:text-white dark:hover:text-primary-400" @click="openDetail(item.id)">{{ item.title }}</button>
                  <p class="mt-1 truncate text-xs text-gray-500 dark:text-dark-400">{{ item.description }}</p>
                </td>
                <td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-gray-600 dark:text-dark-300">{{ item.promptKey }}</td>
                <td class="whitespace-nowrap px-4 py-3">
                  <span :class="statusClass(item)">{{ statusLabel(item) }}</span>
                  <span v-if="item.builtin" class="ml-1.5 text-xs text-gray-400">内置</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-gray-700 dark:text-dark-200">v{{ item.version }}</td>
                <td class="whitespace-nowrap px-4 py-3 text-gray-500 dark:text-dark-400">{{ formatDate(item.updatedAt) }}</td>
                <td class="whitespace-nowrap px-4 py-3 text-right">
                  <button class="btn btn-secondary btn-sm" @click="openDetail(item.id)">管理</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 dark:border-dark-800">
          <label class="flex items-center gap-2 text-sm text-gray-500 dark:text-dark-400">
            每页
            <select v-model.number="pageSize" class="input h-9 w-20" @change="changePageSize">
              <option :value="10">10</option><option :value="20">20</option><option :value="50">50</option>
            </select>
            条
          </label>
          <div class="flex items-center gap-3 text-sm text-gray-600 dark:text-dark-300">
            <span>第 {{ page }} / {{ pageCount }} 页</span>
            <button class="btn btn-secondary btn-sm" :disabled="page <= 1 || loading" @click="setPage(page - 1)">上一页</button>
            <button class="btn btn-secondary btn-sm" :disabled="page >= pageCount || loading" @click="setPage(page + 1)">下一页</button>
          </div>
        </footer>
      </div>
    </section>

    <!-- Detail Drawer -->
    <div v-if="selectedId" class="fixed inset-0 z-40 flex justify-end bg-black/30" @keydown.esc="closeDetail">
      <button class="absolute inset-0 cursor-default" aria-label="关闭详情" @click="closeDetail"></button>
      <aside class="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-gray-200 bg-white shadow-xl dark:border-dark-700 dark:bg-dark-900" aria-label="提示词详情">
        <div class="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-dark-700">
          <div class="min-w-0">
            <p class="text-xs font-medium uppercase text-gray-400">PROMPT DETAIL</p>
            <h2 class="mt-1 truncate text-xl font-semibold text-gray-900 dark:text-white">{{ detail?.title || '提示词详情' }}</h2>
            <p v-if="detail" class="mt-1 font-mono text-xs text-gray-500 dark:text-dark-400">{{ detail.promptKey }}</p>
          </div>
          <button class="btn btn-secondary btn-sm" aria-label="关闭详情" @click="closeDetail">关闭</button>
        </div>

        <div v-if="detailLoading" class="p-8 text-center text-sm text-gray-500" aria-live="polite">正在加载详情…</div>
        <div v-else-if="detailError" role="alert" class="m-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          <p>{{ detailError }}</p><button class="btn btn-secondary btn-sm mt-3" @click="loadDetail(selectedId)">重试</button>
        </div>
        <div v-else-if="detail" class="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <span :class="statusClass(detail)">{{ statusLabel(detail) }}</span>
              <span class="text-sm text-gray-500 dark:text-dark-400">v{{ detail.version }} · {{ detail.builtin ? '内置' : '自定义' }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button v-if="detail.archivedAt" class="btn btn-secondary" :disabled="actionBusy" @click="restorePrompt">恢复</button>
              <template v-else>
                <button class="btn btn-secondary" :disabled="actionBusy" @click="openEdit">编辑</button>
                <button v-if="detail.enabled" class="btn btn-secondary" :disabled="actionBusy" @click="setStatus('DRAFT')">停用</button>
                <button v-else class="btn btn-primary" :disabled="actionBusy" @click="setStatus('PUBLISHED')">发布</button>
                <button class="btn btn-danger" :disabled="actionBusy" @click="archivePrompt">归档</button>
              </template>
            </div>
          </div>

          <div v-if="actionError" role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{{ actionError }}</div>
          <div class="grid gap-4 border-b border-gray-100 pb-5 sm:grid-cols-2 dark:border-dark-800">
            <div><p class="text-xs text-gray-500 dark:text-dark-400">描述</p><p class="mt-1 whitespace-pre-wrap text-sm text-gray-800 dark:text-dark-100">{{ detail.description }}</p></div>
            <div><p class="text-xs text-gray-500 dark:text-dark-400">最近更新</p><p class="mt-1 text-sm text-gray-800 dark:text-dark-100">{{ formatDate(detail.updatedAt) }}</p></div>
          </div>

          <section>
            <div class="mb-2 flex items-center justify-between gap-3">
              <h3 class="text-sm font-semibold text-gray-900 dark:text-white">当前内容 · v{{ detail.version }}</h3>
              <button class="btn btn-secondary btn-sm" :disabled="detail.archivedAt !== null" @click="openEdit">编辑内容</button>
            </div>
            <pre class="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm leading-6 text-gray-700 dark:border-dark-700 dark:bg-dark-800 dark:text-dark-200">{{ detail.content || '暂无内容' }}</pre>
          </section>

          <section>
            <h3 class="mb-3 text-sm font-semibold text-gray-900 dark:text-white">版本历史 <span class="font-normal text-gray-500">{{ detail.versions.length }}</span></h3>
            <div v-if="detail.versions.length" class="divide-y divide-gray-100 border-y border-gray-100 dark:divide-dark-800 dark:border-dark-800">
              <details v-for="version in detail.versions" :key="version.version" class="py-3" :open="version.version === detail.version">
                <summary class="flex cursor-pointer list-none items-center justify-between gap-3 text-sm">
                  <span class="font-medium text-gray-800 dark:text-dark-100">版本 {{ version.version }}<span v-if="version.version === detail.version" class="ml-2 text-xs text-emerald-700 dark:text-emerald-300">当前</span></span>
                  <time class="text-xs text-gray-500 dark:text-dark-400">{{ formatDate(version.createdAt) }}</time>
                </summary>
                <pre class="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-md bg-gray-50 p-3 text-xs leading-5 text-gray-600 dark:bg-dark-800 dark:text-dark-300">{{ version.content }}</pre>
              </details>
            </div>
            <p v-else class="text-sm text-gray-500">暂无版本记录</p>
          </section>

        </div>
      </aside>
    </div>

    <!-- Editor Dialog -->
    <div v-if="editorOpen" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" @keydown.esc="closeEditor">
      <section class="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl dark:border-dark-700 dark:bg-dark-900" role="dialog" aria-modal="true" :aria-labelledby="editorTitleId">
        <header class="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-dark-700">
          <div>
            <h2 :id="editorTitleId" class="text-lg font-semibold text-gray-900 dark:text-white">{{ editorMode === 'create' ? '新建提示词' : '编辑提示词' }}</h2>
            <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">{{ editorMode === 'create' ? '新建内容将以草稿状态保存。' : '提示词内容发生变化时会自动创建新版本。' }}</p>
          </div>
          <button class="btn btn-secondary btn-sm" aria-label="关闭编辑器" :disabled="saving" @click="closeEditor">关闭</button>
        </header>
        <form class="space-y-4 p-5" @submit.prevent="savePrompt">
          <div v-if="formError" role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{{ formError }}</div>
          <label class="block space-y-1.5">
            <span class="text-sm font-medium text-gray-700 dark:text-dark-200">提示词标识</span>
            <input v-model.trim="form.promptKey" class="input font-mono" required minlength="2" maxlength="100" pattern="[a-z][a-z0-9_]{1,99}" :disabled="editorMode === 'edit' || saving" placeholder="例如 prompt_scene_review" />
            <span class="block text-xs text-gray-500 dark:text-dark-400">小写英文字母开头，仅使用小写字母、数字和下划线；创建后固定。</span>
          </label>
          <label class="block space-y-1.5">
            <span class="text-sm font-medium text-gray-700 dark:text-dark-200">名称</span>
            <input v-model.trim="form.title" class="input" required maxlength="180" placeholder="显示在提示词目录中的名称" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-sm font-medium text-gray-700 dark:text-dark-200">描述</span>
            <textarea v-model.trim="form.description" class="input min-h-20 resize-y" required maxlength="500" rows="3" placeholder="说明提示词的用途和适用场景" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-sm font-medium text-gray-700 dark:text-dark-200">提示词内容</span>
            <textarea v-model="form.content" class="input min-h-56 resize-y font-mono text-sm leading-6" required maxlength="100000" rows="12" placeholder="输入完整的提示词内容" />
            <span class="block text-right text-xs text-gray-400">{{ form.content.length }} / 100000</span>
          </label>
          <footer class="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-dark-800">
            <button class="btn btn-secondary" type="button" :disabled="saving" @click="closeEditor">取消</button>
            <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? '保存中…' : '保存草稿' }}</button>
          </footer>
        </form>
      </section>
    </div>

    <!-- Import Dialog -->
    <div v-if="importOpen" class="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" @keydown.esc="closeImport">
      <section class="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl dark:border-dark-700 dark:bg-dark-900" role="dialog" aria-modal="true" aria-labelledby="prompt-import-title">
        <header class="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4 dark:border-dark-700">
          <div>
            <h2 id="prompt-import-title" class="text-lg font-semibold text-gray-900 dark:text-white">导入提示词</h2>
            <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">上传 JSON 或 Markdown / 文本文件，先预览再保存为草稿。</p>
          </div>
          <button class="btn btn-secondary btn-sm" :disabled="importLoading" @click="closeImport">关闭</button>
        </header>
        <div class="space-y-4 p-5">
          <div v-if="importError" role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{{ importError }}</div>
          <div v-if="importLoading" class="rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-gray-500 dark:border-dark-700">正在解析提示词文件…</div>
          <template v-else-if="importPreview">
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block space-y-1.5">
                <span class="text-sm font-medium text-gray-700 dark:text-dark-200">提示词标识</span>
                <input v-model.trim="importPromptKey" class="input font-mono" pattern="[a-z][a-z0-9_]{1,99}" maxlength="100" />
              </label>
              <div class="rounded-lg bg-gray-50 px-4 py-3 text-sm dark:bg-dark-800">
                <p class="text-xs text-gray-500 dark:text-dark-400">文件名</p>
                <p class="mt-1 truncate font-medium text-gray-800 dark:text-dark-100" :title="importPreview.filename">{{ importPreview.filename }}</p>
              </div>
            </div>
            <div class="grid gap-4 border-y border-gray-100 py-4 sm:grid-cols-2 dark:border-dark-800">
              <div><p class="text-xs text-gray-500">名称</p><p class="mt-1 text-sm font-medium">{{ importPreview.title }}</p></div>
              <div><p class="text-xs text-gray-500">字数</p><p class="mt-1 text-sm font-medium">{{ importPreview.content.length }} 字</p></div>
            </div>
            <div>
              <p class="text-xs text-gray-500 dark:text-dark-400">描述</p>
              <p class="mt-1 whitespace-pre-wrap text-sm text-gray-700 dark:text-dark-200">{{ importPreview.description }}</p>
            </div>
            <section>
              <h3 class="mb-2 text-sm font-semibold text-gray-900 dark:text-white">内容预览</h3>
              <pre class="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-gray-50 p-3 text-xs leading-5 text-gray-600 dark:bg-dark-800 dark:text-dark-300">{{ importPreview.content }}</pre>
            </section>
          </template>
          <div v-else class="rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-gray-500 dark:border-dark-700">选择 JSON、Markdown 或 TXT 文件开始导入。</div>
          <footer class="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-dark-800">
            <button class="btn btn-secondary" :disabled="importLoading" @click="closeImport">取消</button>
            <button v-if="importPreview" class="btn btn-primary" :disabled="importLoading || !/^[a-z][a-z0-9_]{1,99}$/.test(importPromptKey)" @click="confirmImport">保存为草稿</button>
          </footer>
        </div>
      </section>
    </div>
      </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import {
  promptsAdminApi,
  type PromptDetail,
  type PromptListItem,
  type PromptStatus,
  type PromptUpdateRequest,
  type PromptCreateRequest,
} from '@/api/admin/prompts'

interface PromptImportPreviewData {
  filename: string
  title: string
  description: string
  content: string
}

const route = useRoute()
const router = useRouter()
const items = ref<PromptListItem[]>([])
const total = ref(0)
const loading = ref(true)
const listError = ref('')
const keyword = ref('')
const status = ref<PromptStatus>('all')
const page = ref(1)
const pageSize = ref(20)
const sortBy = ref<'title' | 'promptKey' | 'version' | 'createdAt' | 'updatedAt'>('updatedAt')
const sortDir = ref<'asc' | 'desc'>('desc')
const selectedId = ref('')
const detail = ref<PromptDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const actionBusy = ref(false)
const actionError = ref('')
const successMessage = ref('')
const editorOpen = ref(false)
const editorMode = ref<'create' | 'edit'>('create')
const saving = ref(false)
const formError = ref('')
const importFileInput = ref<HTMLInputElement | null>(null)
const importOpen = ref(false)
const importLoading = ref(false)
const importError = ref('')
const importPreview = ref<PromptImportPreviewData | null>(null)
const importPromptKey = ref('')
const form = reactive({
  promptKey: '',
  title: '',
  description: '',
  content: '',
})
const editorTitleId = 'prompt-editor-title'
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
let listRequest = 0
let detailRequest = 0
let feedbackTimer: number | undefined
let lastListKey = ''

function routeValue(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function buildListKey(query = route.query): string {
  return [query.q || '', query.status || 'all', query.page || '1', query.pageSize || '20', query.sortBy || 'updatedAt', query.sortDir || 'desc'].join('|')
}

function updateRouteQuery() {
  const query: Record<string, string> = {
    q: keyword.value.trim(),
    status: status.value,
    page: String(page.value),
    pageSize: String(pageSize.value),
    sortBy: sortBy.value,
    sortDir: sortDir.value,
  }
  if (selectedId.value) query.prompt = selectedId.value
  void router.replace({ query })
}

async function loadList() {
  const request = ++listRequest
  loading.value = true
  listError.value = ''
  try {
    const result = await promptsAdminApi.list({
      q: keyword.value.trim(),
      status: status.value,
      page: page.value,
      pageSize: pageSize.value,
      sortBy: sortBy.value,
      sortDir: sortDir.value,
    })
    if (request !== listRequest) return
    items.value = result.items
    total.value = result.total
    page.value = result.page
    pageSize.value = result.pageSize
    lastListKey = [keyword.value.trim(), status.value, result.page, result.pageSize, sortBy.value, sortDir.value].join('|')
    if (routeValue(route.query.page, '1') !== String(result.page) || routeValue(route.query.pageSize, '20') !== String(result.pageSize)) {
      void router.replace({ query: { ...route.query, page: String(result.page), pageSize: String(result.pageSize) } })
    }
  } catch (error) {
    if (request === listRequest) listError.value = errorMessage(error, '提示词列表加载失败，请重试。')
  } finally {
    if (request === listRequest) loading.value = false
  }
}

async function loadDetail(id: string) {
  if (!id) return
  const request = ++detailRequest
  detailLoading.value = true
  detailError.value = ''
  actionError.value = ''
  try {
    const result = await promptsAdminApi.detail(id)
    if (request !== detailRequest) return
    detail.value = result
  } catch (error) {
    if (request === detailRequest) detailError.value = errorMessage(error, '提示词详情加载失败，请重试。')
  } finally {
    if (request === detailRequest) detailLoading.value = false
  }
}

watch(
  () => [route.query.q, route.query.status, route.query.page, route.query.pageSize, route.query.sortBy, route.query.sortDir, route.query.prompt],
  ([q, nextStatus, nextPage, nextPageSize, nextSortBy, nextSortDir, prompt]) => {
    keyword.value = routeValue(q, '')
    status.value = (['all', 'published', 'draft', 'archived'].includes(routeValue(nextStatus, 'all')) ? routeValue(nextStatus, 'all') : 'all') as PromptStatus
    page.value = Math.max(1, Number(routeValue(nextPage, '1')) || 1)
    pageSize.value = [10, 20, 50].includes(Number(routeValue(nextPageSize, '20'))) ? Number(routeValue(nextPageSize, '20')) : 20
    sortBy.value = (['title', 'promptKey', 'version', 'createdAt', 'updatedAt'].includes(routeValue(nextSortBy, 'updatedAt')) ? routeValue(nextSortBy, 'updatedAt') : 'updatedAt') as typeof sortBy.value
    sortDir.value = routeValue(nextSortDir, 'desc') === 'asc' ? 'asc' : 'desc'
    const listKey = buildListKey()
    if (listKey !== lastListKey) {
      lastListKey = listKey
      void loadList()
    }
    const id = routeValue(prompt, '')
    if (id !== selectedId.value) {
      selectedId.value = id
      detail.value = null
      if (id) void loadDetail(id)
      else { detailRequest++; detailLoading.value = false; detailError.value = '' }
    } else if (id && !detail.value && !detailLoading.value) {
      void loadDetail(id)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
})

function applyFilters() {
  page.value = 1
  lastListKey = ''
  updateRouteQuery()
}

function clearFilters() {
  keyword.value = ''
  status.value = 'all'
  page.value = 1
  applyFilters()
}

function setPage(nextPage: number) {
  page.value = nextPage
  lastListKey = ''
  updateRouteQuery()
}

function changePageSize() {
  page.value = 1
  lastListKey = ''
  updateRouteQuery()
}

function changeSort(key: typeof sortBy.value) {
  sortDir.value = sortBy.value === key && sortDir.value === 'asc' ? 'desc' : 'asc'
  sortBy.value = key
  page.value = 1
  lastListKey = ''
  updateRouteQuery()
}

function sortMark(key: typeof sortBy.value) {
  return sortBy.value !== key ? '' : sortDir.value === 'asc' ? ' ↑' : ' ↓'
}

function openDetail(id: string) {
  selectedId.value = id
  updateRouteQuery()
}

function closeDetail() {
  selectedId.value = ''
  detail.value = null
  detailRequest++
  updateRouteQuery()
}

function openCreate() {
  editorMode.value = 'create'
  form.promptKey = ''
  form.title = ''
  form.description = ''
  form.content = ''
  formError.value = ''
  editorOpen.value = true
}

function openEdit() {
  if (!detail.value) return
  editorMode.value = 'edit'
  form.promptKey = detail.value.promptKey
  form.title = detail.value.title
  form.description = detail.value.description
  form.content = detail.value.content
  formError.value = ''
  editorOpen.value = true
}

function closeEditor() {
  if (saving.value) return
  editorOpen.value = false
  formError.value = ''
}

function openImport() {
  importOpen.value = true
  importError.value = ''
  importPreview.value = null
  importPromptKey.value = ''
  requestAnimationFrame(() => importFileInput.value?.click())
}

function closeImport() {
  if (importLoading.value) return
  importOpen.value = false
  importError.value = ''
  importPreview.value = null
  importPromptKey.value = ''
  if (importFileInput.value) importFileInput.value.value = ''
}

async function handleImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const name = file.name.toLowerCase()
  if (!name.endsWith('.json') && !name.endsWith('.md') && !name.endsWith('.txt')) {
    importError.value = '请选择 JSON、Markdown 或 TXT 格式的提示词文件。'
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    importError.value = '提示词文件大小不能超过 2 MB。'
    return
  }
  importLoading.value = true
  importError.value = ''
  try {
    const text = await file.text()
    let parsedKey = ''
    let parsedTitle = file.name.replace(/\.[^/.]+$/, '').trim()
    let parsedDescription = ''
    let parsedContent = text.trim()

    if (name.endsWith('.json')) {
      try {
        const json = JSON.parse(text)
        if (json && typeof json === 'object') {
          parsedKey = typeof json.promptKey === 'string' ? json.promptKey.trim() : typeof json.key === 'string' ? json.key.trim() : ''
          parsedTitle = typeof json.title === 'string' ? json.title.trim() : typeof json.name === 'string' ? json.name.trim() : parsedTitle
          parsedDescription = typeof json.description === 'string' ? json.description.trim() : typeof json.desc === 'string' ? json.desc.trim() : ''
          parsedContent = typeof json.content === 'string' ? json.content.trim() : typeof json.prompt === 'string' ? json.prompt.trim() : parsedContent
        }
      } catch (_) {
        throw new Error('JSON 解析失败，请确认文件格式是否正确。')
      }
    } else if (name.endsWith('.md')) {
      const lines = text.split(/\r?\n/)
      const heading = lines.find((line) => line.startsWith('# '))
      if (heading) {
        parsedTitle = heading.replace(/^#\s+/, '').trim()
      }
      parsedDescription = `从 ${file.name} 导入的提示词。`
    } else {
      parsedDescription = `从 ${file.name} 导入的提示词。`
    }

    if (!parsedKey) {
      const sanitized = parsedTitle.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '')
      parsedKey = /^[a-z]/.test(sanitized) ? sanitized.slice(0, 50) : `prompt_${sanitized || 'custom'}`.slice(0, 50)
    }

    importPreview.value = {
      filename: file.name,
      title: parsedTitle || '未命名提示词',
      description: parsedDescription || '无描述',
      content: parsedContent,
    }
    importPromptKey.value = parsedKey
  } catch (error) {
    importError.value = errorMessage(error, '提示词文件解析失败，请检查文件内容后重试。')
  } finally {
    importLoading.value = false
  }
}

async function confirmImport() {
  if (!importPreview.value) return
  const key = importPromptKey.value.trim()
  if (!/^[a-z][a-z0-9_]{1,99}$/.test(key)) {
    importError.value = '标识需以小写字母开头，并仅包含小写字母、数字或下划线。'
    return
  }
  if (!importPreview.value.title || !importPreview.value.description || !importPreview.value.content) {
    importError.value = '名称、描述和提示词内容均为必填项。'
    return
  }
  importLoading.value = true
  importError.value = ''
  try {
    const payload: PromptCreateRequest = {
      promptKey: key,
      title: importPreview.value.title,
      description: importPreview.value.description,
      content: importPreview.value.content,
    }
    const saved = await promptsAdminApi.create(payload)
    importLoading.value = false
    closeImport()
    selectedId.value = saved.id
    detail.value = saved
    updateRouteQuery()
    lastListKey = ''
    await loadList()
    showSuccess('提示词已导入为草稿。')
  } catch (error) {
    importError.value = errorMessage(error, '提示词保存失败，请重试。')
  } finally {
    importLoading.value = false
  }
}

async function savePrompt() {
  if (saving.value) return
  const promptKey = form.promptKey.trim()
  const title = form.title.trim()
  const description = form.description.trim()
  const content = form.content.trim()
  if (editorMode.value === 'create' && !/^[a-z][a-z0-9_]{1,99}$/.test(promptKey)) {
    formError.value = '标识需以小写字母开头，并仅包含小写字母、数字或下划线。'
    return
  }
  if (!title || !description || !content) {
    formError.value = '名称、描述和提示词内容均为必填项。'
    return
  }
  if (title.length > 180 || description.length > 500 || content.length > 100000) {
    formError.value = '名称最多 180 字、描述最多 500 字、内容最多 100000 字。'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    let saved: PromptDetail
    if (editorMode.value === 'create') {
      const payload: PromptCreateRequest = { promptKey, title, description, content }
      saved = await promptsAdminApi.create(payload)
      showSuccess('提示词已保存为草稿。')
    } else {
      if (!detail.value) return
      const payload: PromptUpdateRequest = { title, description, content }
      saved = await promptsAdminApi.update(detail.value.id, payload)
      showSuccess(saved.version > detail.value.version ? `已保存并创建 v${saved.version}。` : '提示词信息已更新。')
    }
    editorOpen.value = false
    detail.value = saved
    selectedId.value = saved.id
    lastListKey = [keyword.value.trim(), status.value, page.value, pageSize.value, sortBy.value, sortDir.value].join('|')
    updateRouteQuery()
    await loadList()
  } catch (error) {
    formError.value = errorMessage(error, '保存失败，请检查输入后重试。')
  } finally {
    saving.value = false
  }
}

async function setStatus(nextStatus: 'PUBLISHED' | 'DRAFT') {
  if (!detail.value) return
  if (nextStatus === 'DRAFT' && !window.confirm('停用后，所有继承全局状态的作品将无法加载此提示词。确认继续？')) return
  await runDetailMutation(() => promptsAdminApi.setStatus(detail.value!.id, nextStatus), nextStatus === 'PUBLISHED' ? '提示词已发布。' : '提示词已停用。')
}

async function archivePrompt() {
  if (!detail.value || !window.confirm('归档后此提示词将从所有作品的运行时目录中移除。现有版本和发放设置会保留，可随时恢复。确认归档？')) return
  await runDetailMutation(() => promptsAdminApi.archive(detail.value!.id), '提示词已归档。')
}

async function restorePrompt() {
  if (!detail.value) return
  await runDetailMutation(() => promptsAdminApi.restore(detail.value!.id), '提示词已恢复为草稿。')
}

async function runDetailMutation(operation: () => Promise<PromptDetail>, message: string) {
  if (!detail.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    detail.value = await operation()
    lastListKey = ''
    await loadList()
    showSuccess(message)
  } catch (error) {
    actionError.value = errorMessage(error, '操作失败，请重试。')
  } finally {
    actionBusy.value = false
  }
}

function statusLabel(item: Pick<PromptListItem, 'enabled' | 'archivedAt'>) {
  if (item.archivedAt) return '已归档'
  return item.enabled ? '已发布' : '草稿 / 已停用'
}

function statusClass(item: Pick<PromptListItem, 'enabled' | 'archivedAt'>) {
  if (item.archivedAt) return 'registry-status archived'
  return item.enabled
    ? 'registry-status published'
    : 'registry-status draft'
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function errorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object') {
    const value = error as { message?: unknown; response?: { data?: { message?: unknown } } }
    const message = value.response?.data?.message || value.message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

function showSuccess(message: string) {
  successMessage.value = message
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  feedbackTimer = window.setTimeout(() => { successMessage.value = '' }, 4000)
}
</script>
<style scoped>
.registry-console{color:var(--console-ink,#23272f);font-size:13px;min-width:0}.registry-page{max-width:1560px;margin:auto}.registry-heading{padding-bottom:4px;align-items:center}.registry-heading h1{font-size:29px;letter-spacing:-.8px;font-weight:600;color:var(--console-ink,#23272f)}.registry-heading p{font-size:12px;line-height:1.8;color:var(--console-muted,#77776f)}.registry-eyebrow{font-size:10px!important;letter-spacing:2px;color:var(--console-accent,#b75b35)!important;margin-bottom:10px}.registry-actions{display:flex;flex-wrap:wrap;gap:8px}.registry-actions .btn-primary::before{content:'+';font-size:19px;font-weight:300;line-height:1}
.registry-stats{display:grid;grid-template-columns:1.3fr 1fr 1fr;border-top:1px solid var(--console-line,#e4e0d8);border-bottom:1px solid var(--console-line,#e4e0d8);padding:20px 0;gap:0}.registry-stats>div{border-left:1px solid var(--console-line,#e4e0d8);padding:0 24px}.registry-stats>div:first-child{border-left:0;padding-left:0}.registry-stats span{font-size:11px;color:var(--console-muted,#77776f)}.registry-stats strong{display:block;font-family:Georgia,serif;font-weight:400;font-size:33px;line-height:1.6}.registry-stats small{font-size:10px;color:var(--console-muted,#77776f)}.registry-stats>div:first-child strong{color:var(--console-accent,#b75b35)}
.registry-filters{padding:15px 17px;border:1px solid var(--console-line,#e4e0d8);border-radius:6px;background:var(--console-surface,#fffefa)}.registry-filters .input{font-size:11px;min-height:35px;height:35px;padding:8px 11px;min-width:0}.registry-console .input{background:var(--console-surface,#fffefa);border-color:var(--console-line,#e4e0d8);border-radius:4px;color:var(--console-ink,#23272f);box-shadow:none}.registry-console .input:focus{outline:none;border-color:var(--console-accent,#b75b35);box-shadow:0 0 0 3px #b75b3510}.registry-console .input::placeholder{color:var(--console-muted,#77776f)}.registry-console .btn{border-radius:4px;background-image:none;box-shadow:none;min-height:35px;font-size:11px;font-weight:500;padding:8px 13px;transform:none}.registry-console .btn-primary{background:var(--console-accent,#b75b35);border:1px solid var(--console-accent,#b75b35);color:#fffefa}.registry-console .btn-primary:hover:not(:disabled){filter:brightness(.9)}.registry-console .btn-secondary{background:var(--console-surface,#fffefa);color:var(--console-ink,#23272f);border-color:var(--console-line,#e4e0d8)}.registry-console .btn-secondary:hover:not(:disabled){border-color:var(--console-accent,#b75b35);color:var(--console-accent,#b75b35)}.registry-console .btn-danger{background:#ac4d4010;border:1px solid #ac4d4035;color:#ac4d40}.registry-console .btn-sm{font-size:10px;min-height:29px;padding:5px 10px}.registry-console button:focus-visible{outline:2px solid var(--console-accent,#b75b35);outline-offset:3px}
.registry-table{border-color:var(--console-line,#e4e0d8);border-radius:6px;background:var(--console-surface,#fffefa)}.registry-table-header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid var(--console-line,#e4e0d8)}.registry-table-header h2{font-size:13px;font-weight:600}.registry-table-header span{font-size:10px;color:var(--console-muted,#77776f)}.registry-console table{font-size:12px}.registry-console thead{background:var(--console-bg,#f5f3ee);color:var(--console-muted,#77776f)}.registry-console th{padding:12px 20px;font-size:10px;font-weight:500;letter-spacing:.3px;border-bottom:1px solid var(--console-line,#e4e0d8)}.registry-console td{padding:19px 20px;border-bottom:1px solid var(--console-line,#e4e0d8);color:var(--console-ink,#23272f)}.registry-console tbody tr:last-child td{border-bottom:0}.registry-console tbody tr:hover{background:var(--console-bg,#f5f3ee)}.registry-console tbody td:first-child>button{font-size:12px;font-weight:600;color:var(--console-ink,#23272f)}.registry-console tbody td:first-child>button:hover{color:var(--console-accent,#b75b35)}.registry-console tbody td:first-child>p{max-width:300px;font-size:10px;line-height:1.6;color:var(--console-muted,#77776f)}.registry-console .registry-empty{padding:55px 20px}.registry-empty-symbol{display:flex;align-items:center;justify-content:center;width:49px;height:49px;margin:0 auto 17px;border:1px solid var(--console-line,#e4e0d8);font-family:Georgia,serif;font-size:22px;color:var(--console-accent,#b75b35);background:var(--console-bg,#f5f3ee)}.registry-console .registry-empty p{font-size:12px}.registry-console .registry-empty p+p{font-size:11px;line-height:1.8;margin-top:8px}.registry-console .registry-table>footer{border-color:var(--console-line,#e4e0d8);padding:15px 20px;font-size:11px}.registry-console .registry-table>footer label,.registry-console .registry-table>footer label+div{font-size:10px}.registry-console .registry-table>footer .input{min-height:31px;height:31px;font-size:10px}
.registry-status{display:inline-flex;gap:6px;align-items:center;border-radius:3px;padding:4px 8px;font-size:10px;font-weight:500;background:#a88b5920;color:#8c754f}.registry-status::before{content:'';width:4px;height:4px;border-radius:50%;background:currentColor}.registry-status.published{background:#6a856e18;color:#58735c}.registry-status.archived{background:#87857d13;color:var(--console-muted,#77776f)}
.registry-console aside{background:var(--console-surface,#fffefa);border-color:var(--console-line,#e4e0d8);box-shadow:-12px 0 50px #23272f12}.registry-console aside>div:first-child{padding:24px;border-color:var(--console-line,#e4e0d8)}.registry-console aside h2{font-size:23px;font-family:Georgia,"Songti SC",serif;font-weight:500;color:var(--console-ink,#23272f)}.registry-console aside>div:first-child p:first-child{letter-spacing:2px;font-size:9px;color:var(--console-accent,#b75b35)}.registry-console aside>div:last-child{padding:24px}.registry-console :is(section[role=dialog]){background:var(--console-surface,#fffefa);border-color:var(--console-line,#e4e0d8);border-radius:7px;box-shadow:0 20px 90px #23272f26}.registry-console :is(section[role=dialog])>header{padding:22px 24px;border-color:var(--console-line,#e4e0d8)}.registry-console :is(section[role=dialog])>header h2{font-size:20px;letter-spacing:-.4px;font-weight:600;color:var(--console-ink,#23272f)}.registry-console :is(section[role=dialog])>form{padding:24px}.registry-console :is(section[role=dialog]) label>span:first-child{font-size:11px;color:var(--console-ink,#23272f)}.registry-console :is(section[role=dialog]) label>span:last-child:not(:first-child){font-size:10px}.registry-console :is(section[role=dialog]) label .input{font-size:12px}.registry-console pre{background:var(--console-bg,#f5f3ee);border-color:var(--console-line,#e4e0d8);border-radius:4px;color:var(--console-ink,#23272f)}.registry-console h3,.registry-console h4{color:var(--console-ink,#23272f)}.registry-console [role=alert]{border-radius:4px}.registry-console [role=status]{border-radius:4px;background:#6a856e12;border-color:#6a856e35;color:#58735c}
@media(max-width:760px){.registry-heading{gap:20px}.registry-heading h1{font-size:25px}.registry-actions{width:100%}.registry-stats{padding:17px 0}.registry-stats>div{padding:0 12px}.registry-stats strong{font-size:27px}.registry-stats small{font-size:9px}.registry-stats span{font-size:10px}.registry-filters{padding:13px;gap:10px}.registry-filters input[type=search]{flex-basis:100%;max-width:none}.registry-filters select{flex:1;width:auto}.registry-table-header{padding:15px}.registry-table-header span{font-size:9px}.registry-console td,.registry-console th{padding:13px 15px}.registry-console aside>div:last-child{padding:18px}.registry-console :is(section[role=dialog])>header,.registry-console :is(section[role=dialog])>form{padding:18px}}
</style>
