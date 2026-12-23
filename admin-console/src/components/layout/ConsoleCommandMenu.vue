<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { pages, useAccess } from '@/api/admin/studio'
import { useAppStore, useAuthStore, useAdminSettingsStore } from '@/stores'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'
import Icon from '@/components/icons/Icon.vue'
import { useConsoleModal } from './useConsoleModal'

const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const { t } = useI18n()
const access = useAccess()
const appStore = useAppStore()
const authStore = useAuthStore()
const adminSettingsStore = useAdminSettingsStore()
const { canUseBatchImage } = useBatchImageAccess()
const searchInput = ref<HTMLInputElement | null>(null)
const overlay = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const results = ref<HTMLElement | null>(null)
const query = ref('')
const selected = ref(0)
useConsoleModal(ref(true), [overlay])
const options = computed(() => {
  const all: { path: string; label: string; section: string }[] = []
  if (authStore.isAdmin) {
    const sections: Record<string, string> = { ops: '工作空间', support: '工作空间', community: '工作空间', reports: '工作空间', models: '内容与服务', plugins: '内容与服务', prompts: '内容与服务', users: '成员与权益', subscriptions: '成员与权益', billing: '成员与权益', payment: '成员与权益' }
    for (const [path, label, permission] of pages) {
      if (access.can(permission)) all.push({ path: '/admin/' + path, label, section: sections[path] || '组织与系统' })
    }
  } else if (!appStore.backendModeEnabled) {
    all.push({ path: '/dashboard', label: t('nav.dashboard'), section: '个人空间' }, { path: '/keys', label: t('nav.apiKeys'), section: '个人空间' })
    if (!authStore.isSimpleMode) {
      if (canUseBatchImage.value) all.push({ path: '/batch-image', label: t('nav.batchImage'), section: '个人空间' })
      all.push({ path: '/purchase', label: '会员与积分', section: '个人空间' }, { path: '/orders', label: t('nav.myOrders'), section: '个人空间' })
      all.push({ path: '/redeem', label: t('nav.redeem'), section: '个人空间' })
      if (isFeatureFlagEnabled(FeatureFlags.affiliate)) all.push({ path: '/affiliate', label: t('nav.affiliate'), section: '个人空间' })
    }
  }
  all.push({ path: '/profile', label: '个人资料', section: '个人账户' })
  const customItems = new Map([
    ...(appStore.cachedPublicSettings?.custom_menu_items ?? []),
    ...(authStore.isAdmin ? adminSettingsStore.customMenuItems : [])
  ].filter(item => item.visibility === (authStore.isAdmin ? 'admin' : 'user')).map(item => [item.id, item]))
  if (authStore.isAdmin || !appStore.backendModeEnabled) {
    for (const item of [...customItems.values()].sort((a, b) => a.sort_order - b.sort_order)) all.push({ path: '/custom/' + item.id, label: item.label, section: '自定义页面' })
  }
  return all
})
const filtered = computed(() => {
  const terms = query.value.trim().toLocaleLowerCase().split(/\s+/)
  return options.value.filter(item => terms.every(term => (item.label + ' ' + item.section + ' ' + item.path).toLocaleLowerCase().includes(term)))
})
watch(filtered, () => { selected.value = 0 })
async function navigate(path: string) { emit('close'); appStore.setMobileOpen(false); await router.push(path) }
async function move(direction: number) {
  if (!filtered.value.length) return
  selected.value = (selected.value + direction + filtered.value.length) % filtered.value.length
  await nextTick()
  results.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
}
function handleKey(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); emit('close'); return }
  if (event.key === 'Escape') { event.preventDefault(); emit('close'); return }
  if (event.key === 'Tab' && panel.value) {
    const nodes = [...panel.value.querySelectorAll<HTMLElement>('input:not([disabled]),button:not([disabled])')].filter(node => node.tabIndex >= 0 && node.getClientRects().length)
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  if (event.target !== searchInput.value) return
  if (event.key === 'ArrowDown') { event.preventDefault(); void move(1) }
  if (event.key === 'ArrowUp') { event.preventDefault(); void move(-1) }
  if (event.key === 'Enter') { event.preventDefault(); const item = filtered.value[selected.value]; if (item) void navigate(item.path) }
}
onMounted(async () => { await nextTick(); searchInput.value?.focus() })
onBeforeUnmount(() => { query.value = '' })
</script>

<template>
  <Teleport to="body">
    <div ref="overlay" class="console-command-overlay" @click.self="emit('close')">
      <div ref="panel" class="console-command" role="dialog" aria-modal="true" aria-label="查找页面" @keydown.stop="handleKey">
        <div class="console-command-search"><Icon name="search" size="md" /><input ref="searchInput" v-model="query" type="text" placeholder="查找页面、功能或设置…" aria-label="输入页面名称" role="combobox" aria-controls="console-command-results" :aria-activedescendant="filtered.length ? 'console-command-' + selected : undefined" aria-expanded="true" autocomplete="off" /><button type="button" aria-label="关闭搜索" @click="emit('close')"><kbd>ESC</kbd></button></div>
        <div class="console-command-caption">{{ query ? '搜索结果' : '快速前往' }}<span>{{ filtered.length }} 个页面</span></div>
        <div id="console-command-results" ref="results" class="console-command-results" role="listbox" aria-label="页面列表">
          <button v-for="(item, index) in filtered" :id="'console-command-' + index" :key="item.path" class="console-command-option" :class="{ 'is-selected': selected === index }" role="option" :aria-selected="selected === index" tabindex="-1" type="button" @mousemove="selected = index" @click="navigate(item.path)"><span class="command-option-symbol"><Icon :name="item.path === '/profile' ? 'user' : item.path.startsWith('/custom/') ? 'link' : 'grid'" size="sm" /></span><span class="command-option-label">{{ item.label }}<small>{{ item.section }}</small></span><Icon name="arrowRight" size="sm" /></button>
          <div v-if="!filtered.length" class="console-command-empty"><Icon name="search" size="lg" /><strong>没有找到相关页面</strong><span>试试“用户”“设置”或页面路径</span></div>
        </div>
        <footer><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 打开页面</span></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.console-command-overlay { position:fixed; inset:0; z-index:100; background:#171a2159; display:flex; align-items:flex-start; justify-content:center; padding:15vh 20px 30px; }
.console-command { width:min(550px,100%); border:1px solid #d6cfc2; border-radius:12px; background:#fffefa; box-shadow:0 22px 70px #11182726; overflow:hidden; color:#383b3e; }
.console-command-search { display:flex; align-items:center; gap:12px; padding:18px 20px; border-bottom:1px solid #e8e1d6; }
.console-command-search > svg { color:#a25a3d; flex-shrink:0; }
.console-command-search input { font:inherit; font-size:14px; min-width:0; flex:1; border:0; background:transparent; outline:0; color:inherit; }
.console-command-search input::placeholder { color:#aaa294; }
.console-command-search button { background:none; padding:0; border:0; cursor:pointer; }
.console-command kbd { font-family:inherit; font-size:9px; border:1px solid #dfd9cf; color:#8b8377; background:#f6f3ee; border-radius:4px; padding:2px 5px; }
.console-command-caption { display:flex; justify-content:space-between; font-size:10px; font-weight:500; letter-spacing:1px; color:#898176; padding:17px 20px 8px; }
.console-command-caption span { font-size:9px; letter-spacing:0; color:#aba294; }
.console-command-results { max-height:360px; padding:0 8px 9px; overflow-y:auto; }
.console-command-option { display:flex; align-items:center; gap:11px; width:100%; border:1px solid transparent; background:none; color:#444446; padding:10px 11px; text-align:left; border-radius:6px; cursor:pointer; }
.console-command-option.is-selected { background:#f4ede3; border-color:#e7d7c7; color:#a44e2f; }
.command-option-symbol { width:30px; height:30px; display:grid; place-items:center; border:1px solid #e1dbd2; border-radius:7px; background:#fffdf8; color:#827566; }
.command-option-label { display:grid; gap:3px; font-size:12px; }
.command-option-label small { color:#94897b; font-size:9px; }
.console-command-option > svg { margin-left:auto; color:#b8ab9c; }
.console-command footer { display:flex; gap:20px; padding:12px 20px; border-top:1px solid #e8e1d6; background:#faf7f1; color:#9b9386; font-size:10px; }
.console-command footer span { display:flex; align-items:center; gap:5px; }
.console-command-empty { display:grid; place-items:center; gap:9px; padding:35px 15px 45px; color:#9c9387; font-size:11px; }
.console-command-empty strong { font-size:13px; font-weight:500; color:#655f56; }
.dark .console-command { background:#282b30; border-color:#56504a; color:#e5ded3; }
.dark .console-command-search,.dark .console-command footer { border-color:#45413e; }
.dark .console-command-option { color:#d4cdc4; }
.dark .console-command-option.is-selected { background:#46392f; border-color:#654b37; color:#ecc09b; }
.dark .command-option-symbol,.dark .console-command kbd { background:#323337; color:#c3b09d; border-color:#524a42; }
.dark .console-command footer { background:#22252a; }
@media(max-width:640px) { .console-command-overlay { padding-top:10vh; }.console-command-results { max-height:55vh; }.console-command-search { padding:17px 16px; } }
</style>
