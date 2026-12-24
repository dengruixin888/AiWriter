<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppStore, useAuthStore } from '@/stores'
import { useAdminSettingsStore } from '@/stores/adminSettings'
import Icon from '@/components/icons/Icon.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import AnnouncementBell from '@/components/common/AnnouncementBell.vue'
import SubscriptionProgressMini from '@/components/common/SubscriptionProgressMini.vue'
import ConsoleCommandMenu from './ConsoleCommandMenu.vue'
import { sanitizeUrl } from '@/utils/url'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'
import { resolveRouteMetaKeys } from '@/router/title'
import { resolveSiteBillingMode } from '@/utils/siteBillingMode'
import { apiClient } from '@/api/client'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const appStore = useAppStore()
const authStore = useAuthStore()
const adminSettingsStore = useAdminSettingsStore()
const commandOpen = ref(false)
const commandTrigger = ref<HTMLButtonElement | null>(null)
const dropdownOpen = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)
const accountTrigger = ref<HTMLButtonElement | null>(null)
const user = computed(() => authStore.user)
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const userInitials = computed(() => displayName.value.slice(0, 2).toUpperCase())
const avatarUrl = computed(() => sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true }))
const docUrl = computed(() => sanitizeUrl(appStore.docUrl))
const subscriptionFeatureEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.subscription))
const availablePoints = ref<number | null>(null)
const pointBalance = computed(() => availablePoints.value === null ? '—' : availablePoints.value.toLocaleString('zh-CN') + ' 分')
watch([() => user.value?.id, () => authStore.isAdmin, () => authStore.token, () => route.fullPath], async ([accountId, admin, token], _previous, onCleanup) => {
  availablePoints.value = null
  if (accountId == null || admin) return
  const request = new AbortController()
  let active = true
  onCleanup(() => { active = false; request.abort() })
  try {
    const { data } = await apiClient.get<{ totalRemainingPoints: number }>('/usage', { signal: request.signal })
    if (active && user.value?.id === accountId && authStore.token === token && !authStore.isAdmin) {
      const points = data.totalRemainingPoints
      availablePoints.value = Number.isSafeInteger(points) && points >= 0 ? points : null
    }
  } catch {
    if (active) availablePoints.value = null
  }
}, { immediate: true })
const rootPath = computed(() => authStore.isAdmin ? '/admin/ops' : '/dashboard')
const routeMetaKeys = computed(() => resolveRouteMetaKeys(route, { billingMode: resolveSiteBillingMode(appStore.cachedPublicSettings) }))
const pageTitle = computed(() => {
  if (route.name === 'CustomPage') {
    const items = [...appStore.cachedPublicSettings?.custom_menu_items ?? [], ...adminSettingsStore.customMenuItems]
    const custom = items.find(item => item.id === String(route.params.id))
    if (custom) return custom.label
  }
  return routeMetaKeys.value.titleKey ? t(routeMetaKeys.value.titleKey) : String(route.meta.title || '')
})
const sectionLabel = computed(() => {
  if (!authStore.isAdmin) return '个人空间'
  const page = route.path.split('/')[2]
  if (['ops', 'support', 'community', 'reports'].includes(page)) return '工作空间'
  if (['models', 'plugins', 'prompts'].includes(page)) return '内容与服务'
  if (['users', 'subscriptions', 'billing', 'payment'].includes(page)) return '成员与权益'
  if (route.path.startsWith('/custom/')) return '自定义页面'
  if (route.path === '/profile') return '个人账户'
  return '组织与系统'
})
const shortcut = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
function openCommand() { dropdownOpen.value = false; appStore.setMobileOpen(false); commandOpen.value = true }
function closeDropdown() { dropdownOpen.value = false }
async function handleLogout() {
  closeDropdown()
  try { await authStore.logout() } catch (error) { console.error('Logout error', error) }
  await router.push('/login')
}
function handleDocumentClick(event: MouseEvent) {
  if (dropdownRef.value && !dropdownRef.value.contains(event.target as Node)) closeDropdown()
}
function handleKeyboard(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); commandOpen.value ? commandOpen.value = false : openCommand() }
  if (event.key === 'Escape') {
    if (dropdownOpen.value) {
      event.preventDefault()
      closeDropdown()
      void nextTick(() => { if (!accountTrigger.value?.closest('[inert]')) accountTrigger.value?.focus() })
    }
    commandOpen.value = false
  }
}
function handleMenuKeys(event: KeyboardEvent) {
  if (!dropdownRef.value || !dropdownOpen.value) return
  const items = [...dropdownRef.value.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const index = items.indexOf(document.activeElement as HTMLElement)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
  items[next]?.focus()
}
watch(dropdownOpen, async open => { if (open) { await nextTick(); dropdownRef.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus() } })
watch(commandOpen, async (open, previous) => { if (!open && previous) { await nextTick(); if (!commandTrigger.value?.closest('[inert]')) commandTrigger.value?.focus() } })
watch(() => route.fullPath, () => { closeDropdown(); commandOpen.value = false })
onMounted(() => { document.addEventListener('click', handleDocumentClick); window.addEventListener('keydown', handleKeyboard) })
onBeforeUnmount(() => { document.removeEventListener('click', handleDocumentClick); window.removeEventListener('keydown', handleKeyboard) })
</script>

<template>
  <header class="console-header">
    <div class="console-header-location">
      <button class="console-icon-button mobile-menu" type="button" :aria-label="t('common.toggleMenu')" :aria-expanded="appStore.mobileOpen" @click="appStore.toggleMobileSidebar()"><Icon name="menu" size="md" /></button>
      <nav class="console-breadcrumb" aria-label="当前位置">
        <router-link :to="rootPath" class="console-breadcrumb-root">{{ authStore.isAdmin ? '管理后台' : appStore.siteName }}</router-link><Icon name="chevronRight" size="xs" />
        <span class="console-breadcrumb-section">{{ sectionLabel }}</span><Icon class="section-chevron" name="chevronRight" size="xs" /><strong>{{ pageTitle }}</strong>
      </nav>
    </div>
    <div class="console-header-actions">
      <button ref="commandTrigger" class="console-search-trigger" type="button" aria-label="搜索页面" aria-haspopup="dialog" @click="openCommand"><Icon name="search" size="sm" /><span>查找页面</span><kbd>{{ shortcut }}</kbd></button>
      <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="console-icon-button docs-link" :aria-label="t('nav.docs')" :title="t('nav.docs')"><Icon name="book" size="sm" /></a>
      <AnnouncementBell v-if="user && !authStore.isAdmin" />
      <SubscriptionProgressMini v-if="user && !authStore.isAdmin && subscriptionFeatureEnabled" />
      <div v-if="user && !authStore.isAdmin" class="console-balance" aria-label="可用积分"><small>可用积分</small><strong>{{ pointBalance }}</strong></div>
      <div class="console-locale"><LocaleSwitcher /></div>
      <div v-if="user" ref="dropdownRef" class="console-account" @keydown="handleMenuKeys">
        <button ref="accountTrigger" type="button" class="console-account-trigger" :aria-label="t('common.userMenu')" aria-haspopup="menu" :aria-expanded="dropdownOpen" @click="dropdownOpen = !dropdownOpen">
          <span class="console-avatar"><img v-if="avatarUrl" :src="avatarUrl" alt="" /><span v-else>{{ userInitials }}</span></span><span class="console-account-name">{{ displayName }}</span><Icon name="chevronDown" size="xs" />
        </button>
        <div v-if="dropdownOpen" class="console-account-menu" role="menu" aria-label="账户菜单">
          <div class="console-account-detail"><strong>{{ displayName }}</strong><span>{{ user.email }}</span><small>{{ authStore.isAdmin ? '管理员账户' : '作者账户' }}</small></div>
          <router-link to="/profile" role="menuitem" @click="closeDropdown"><Icon name="user" size="sm" />个人资料</router-link>
          <router-link v-if="!authStore.isAdmin" to="/keys" role="menuitem" @click="closeDropdown"><Icon name="key" size="sm" />{{ t('nav.apiKeys') }}</router-link>
          <p v-if="appStore.contactInfo" class="console-contact">{{ appStore.contactInfo }}</p>
          <button type="button" class="console-logout" role="menuitem" @click="handleLogout"><Icon name="login" size="sm" />{{ t('nav.logout') }}</button>
        </div>
      </div>
    </div>
  </header>
  <ConsoleCommandMenu v-if="commandOpen" @close="commandOpen = false" />
</template>

<style scoped>
.console-header { position:sticky; top:0; z-index:30; height:66px; padding:0 32px; background:#fffefa; border-bottom:1px solid #e4e0d8; display:flex; align-items:center; justify-content:space-between; gap:20px; color:#60605f; }
.console-header-location { min-width:0; display:flex; gap:12px; align-items:center; }
.console-breadcrumb { display:flex; align-items:center; gap:10px; white-space:nowrap; overflow:hidden; font-size:11px; }
.console-breadcrumb svg { color:#b8b4ad; flex-shrink:0; }
.console-breadcrumb a { color:#8e8b85; text-decoration:none; }
.console-breadcrumb a:hover { color:#b75b35; }
.console-breadcrumb strong { font-weight:550; color:#353738; overflow:hidden; text-overflow:ellipsis; }
.console-header-actions { display:flex; align-items:center; gap:14px; flex-shrink:0; }
.console-icon-button { width:32px; height:32px; display:grid; place-items:center; border:0; background:none; border-radius:6px; color:inherit; cursor:pointer; }
.console-icon-button:hover { background:#f0ede7; }
.mobile-menu { display:none; }
.console-search-trigger { display:flex; align-items:center; gap:10px; min-width:175px; border:1px solid #e4e0d8; border-radius:7px; padding:7px 8px 7px 10px; background:#f8f6f1; color:#8b8881; font-size:11px; cursor:pointer; }
.console-search-trigger kbd { margin-left:auto; padding:1px 4px; font-size:9px; color:#918d85; border:1px solid #e0dbd1; border-radius:3px; background:#fffefa; }
.console-search-trigger:hover { border-color:#b9a594; }
.console-account { position:relative; padding-left:15px; border-left:1px solid #e4e0d8; }
.console-account-trigger { display:flex; align-items:center; gap:9px; border:0; background:none; cursor:pointer; color:#4c4e50; font-size:11px; border-radius:6px; }
.console-avatar { width:29px; height:29px; display:grid; place-items:center; background:#e8dfd4; color:#6f5139; border:1px solid #d6c8b8; border-radius:50%; font-size:9px; font-weight:600; overflow:hidden; flex-shrink:0; }
.console-avatar img { width:100%; height:100%; object-fit:cover; }
.console-account-name { max-width:115px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.console-account-menu { position:absolute; right:0; top:calc(100% + 17px); width:245px; padding:5px; border:1px solid #ded8ce; background:#fffefa; border-radius:9px; box-shadow:0 12px 28px #29242014; }
.console-account-detail { display:grid; gap:4px; padding:10px 11px 13px; margin-bottom:4px; border-bottom:1px solid #ebe6dd; }
.console-account-detail strong { color:#353738; font-size:12px; font-weight:600; }
.console-account-detail span { font-size:11px; color:#77736d; overflow-wrap:anywhere; }
.console-account-detail small { color:#b75b35; font-size:10px; margin-top:2px; }
.console-account-menu > a,.console-account-menu > button { display:flex; width:100%; align-items:center; gap:10px; border:0; padding:10px 11px; font-size:12px; text-decoration:none; background:none; color:#55534f; border-radius:5px; cursor:pointer; text-align:left; }
.console-account-menu > :is(a,button):hover { background:#f3efe7; }
.console-account-menu .console-logout { color:#a04935; border-top:1px solid #ebe6dd; border-radius:0; margin-top:5px; }
.console-contact { padding:8px 11px; font-size:10px; color:#858078; overflow-wrap:anywhere; }
.console-balance { display:grid; gap:1px; text-align:right; }
.console-balance small { font-size:9px; color:#8b8580; }
.console-balance strong { font-size:12px; font-weight:600; font-variant-numeric:tabular-nums; }
.console-header :is(button,a):focus-visible { outline:2px solid #b75b35; outline-offset:3px; }
.dark .console-header { background:#24272c; border-color:#3d3e40; color:#c0bbb3; }
.dark .console-breadcrumb strong,.dark .console-account-trigger,.dark .console-account-detail strong { color:#eee9e0; }
.dark .console-search-trigger { background:#2d3034; border-color:#454548; color:#b8b1a7; }
.dark .console-search-trigger kbd { background:#24272c; border-color:#4a4845; color:#c9c1b6; }
.dark .console-account { border-color:#454548; }
.dark .console-account-menu { background:#292c31; border-color:#4a4845; }
.dark .console-account-menu > :is(a,button) { color:#d3ccc2; }
.dark .console-account-menu > :is(a,button):hover,.dark .console-icon-button:hover { background:#35373c; }
.dark .console-account-detail,.dark .console-account-menu .console-logout { border-color:#454344; }
.dark .console-account-menu .console-logout { color:#e19a7b; }
@media(max-width:1250px) { .console-header { padding:0 24px; }.console-search-trigger { min-width:0; }.console-search-trigger span { display:none; }.console-header-actions { gap:9px; } }
@media(max-width:1023px) { .mobile-menu { display:grid; }.console-header { padding:0 20px; height:62px; }.console-breadcrumb-root,.console-breadcrumb-root + svg { display:none; } }
@media(max-width:640px) { .console-header { padding:0 14px; gap:10px; }.console-header-actions { gap:7px; }.console-locale,.console-account-name,.console-breadcrumb-section,.section-chevron,.docs-link,.console-search-trigger kbd { display:none; }.console-account { padding-left:8px; }.console-search-trigger { padding:7px; border-color:transparent; background:none; }.console-breadcrumb { font-size:12px; }.console-balance { display:none; } }
</style>
