<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { pages, useAccess } from '@/api/admin/studio'
import { useAdminSettingsStore, useAppStore, useAuthStore, useOnboardingStore } from '@/stores'
import Icon from '@/components/icons/Icon.vue'
import VersionBadge from '@/components/common/VersionBadge.vue'
import { sanitizeSvg } from '@/utils/sanitize'
import { sanitizeUrl } from '@/utils/url'
import { FeatureFlags, makeSidebarFlag } from '@/utils/featureFlags'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { useConsoleModal } from './useConsoleModal'

type IconName = InstanceType<typeof Icon>['$props']['name']
interface NavItem { path: string; label: string; icon: IconName; iconSvg?: string; hideInSimpleMode?: boolean; featureFlag?: () => boolean | undefined }
interface NavGroup { path: string; label: string; items: NavItem[] }
const { t } = useI18n()
const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()
const adminSettingsStore = useAdminSettingsStore()
const onboardingStore = useOnboardingStore()
const access = useAccess()
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()
const sidebarNavRef = ref<HTMLElement | null>(null)
const asideRef = ref<HTMLElement | null>(null)
const overlayRef = ref<HTMLElement | null>(null)
const groupExpandOverrides = ref<Map<string, boolean>>(new Map())
const isAdmin = computed(() => authStore.isAdmin)
const sidebarCollapsed = computed(() => appStore.sidebarCollapsed)
const mobileOpen = computed(() => appStore.mobileOpen)
const isMobile = ref(window.matchMedia('(max-width: 1023px)').matches)
const drawerOpen = computed(() => isMobile.value && mobileOpen.value)
useConsoleModal(drawerOpen, [asideRef, overlayRef])
const compact = computed(() => sidebarCollapsed.value && !mobileOpen.value)
const homePath = computed(() => isAdmin.value ? '/admin/ops' : '/dashboard')
const siteName = computed(() => appStore.siteName || 'AiWriter')
const customLogo = computed(() => appStore.siteLogo && appStore.siteLogo !== '/logo.svg'
  ? sanitizeUrl(appStore.siteLogo, { allowRelative: true, allowDataUrl: true }) : '')
const isDark = ref(document.documentElement.classList.contains('dark'))
const adminIcons: IconName[] = ['grid', 'inbox', 'book', 'shield', 'cpu', 'creditCard', 'checkCircle', 'users', 'user', 'badge', 'cube', 'document', 'clipboard', 'server', 'cog', 'creditCard']
const adminGroups = computed<NavGroup[]>(() => {
  const groups: [string, string, number[]][] = [
    ['workspace', '工作空间', [0, 1, 2, 3]],
    ['content', '内容与服务', [4, 10, 11]],
    ['members', '成员与权益', [8, 9, 5, 15]],
    ['system', '组织与系统', [6, 7, 12, 13, 14]]
  ]
  const result = groups.map(([path, label, indices]) => ({
    path, label, items: indices.filter(index => access.can(pages[index][2])).map(index => ({
      path: '/admin/' + pages[index][0], label: pages[index][1], icon: adminIcons[index]
    }))
  })).filter(group => group.items.length)
  const customItems = new Map([...appStore.cachedPublicSettings?.custom_menu_items ?? [], ...adminSettingsStore.customMenuItems]
    .filter(item => item.visibility === 'admin').map(item => [item.id, item]))
  const custom = [...customItems.values()].sort((a, b) => a.sort_order - b.sort_order).map(item => ({
    path: '/custom/' + item.id, label: item.label, icon: 'link' as IconName, iconSvg: item.icon_svg
  }))
  if (custom.length) result.push({ path: 'custom', label: '自定义页面', items: custom })
  return result
})
const flagAffiliate = makeSidebarFlag(FeatureFlags.affiliate)
const userNavItems = computed<NavItem[]>(() => {
  const items: NavItem[] = [
    { path: '/dashboard', label: t('nav.dashboard'), icon: 'grid' },
    { path: '/keys', label: t('nav.apiKeys'), icon: 'key' },
    { path: '/batch-image', label: t('nav.batchImage'), icon: 'sparkles', hideInSimpleMode: true, featureFlag: () => canUseBatchImage.value },
    { path: '/purchase', label: '会员与积分', icon: 'creditCard', hideInSimpleMode: true },
    { path: '/orders', label: t('nav.myOrders'), icon: 'clipboard', hideInSimpleMode: true },
    { path: '/redeem', label: t('nav.redeem'), icon: 'gift', hideInSimpleMode: true },
    { path: '/affiliate', label: t('nav.affiliate'), icon: 'users', hideInSimpleMode: true, featureFlag: flagAffiliate },
    { path: '/profile', label: t('nav.profile'), icon: 'user' },
    ...(appStore.cachedPublicSettings?.custom_menu_items ?? []).filter(item => item.visibility === 'user')
      .sort((a, b) => a.sort_order - b.sort_order).map(item => ({ path: '/custom/' + item.id, label: item.label, icon: 'link' as IconName, iconSvg: item.icon_svg }))
  ]
  return items.filter(item => (!item.featureFlag || item.featureFlag() !== false) && (!authStore.isSimpleMode || !item.hideInSimpleMode))
})
function expanded(group: NavGroup) { return compact.value || (groupExpandOverrides.value.get(group.path) ?? true) }
function toggleGroup(group: NavGroup) { groupExpandOverrides.value.set(group.path, !expanded(group)) }
function active(path: string) { return route.path === path || route.path.startsWith(path + '/') }
function closeMobile() { appStore.setMobileOpen(false) }
function handleResize() {
  isMobile.value = window.matchMedia('(max-width: 1023px)').matches
  if (!isMobile.value && mobileOpen.value) closeMobile()
}
function navigate(path: string) {
  closeMobile()
  if (path === '/keys' && onboardingStore.isCurrentStep('[data-tour="sidebar-my-keys"]')) onboardingStore.nextStep(500)
}
function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
}
function handleSidebarKey(event: KeyboardEvent) {
  if (!drawerOpen.value) return
  if (event.key === 'Escape') { event.preventDefault(); closeMobile() }
  if (event.key !== 'Tab' || !asideRef.value) return
  const nodes = [...asideRef.value.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')].filter(node => node.getClientRects().length)
  const first = nodes[0], last = nodes[nodes.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
let mobileTrigger: HTMLElement | null = null
watch(drawerOpen, async open => {
  if (open) {
    mobileTrigger = document.activeElement as HTMLElement | null
    await nextTick()
    asideRef.value?.querySelector<HTMLElement>('.mobile-close')?.focus()
  } else {
    await nextTick()
    if (mobileTrigger?.isConnected && !mobileTrigger.closest('[inert]')) mobileTrigger.focus()
  }
})
watch(() => route.fullPath, closeMobile)
onMounted(() => {
  window.addEventListener('resize', handleResize)
  if (!isAdmin.value) void refreshBatchImageAccess()
  if (appStore.sidebarScrollTop > 0) void nextTick(() => {
    if (sidebarNavRef.value) sidebarNavRef.value.scrollTop = appStore.sidebarScrollTop
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  if (sidebarNavRef.value) appStore.sidebarScrollTop = sidebarNavRef.value.scrollTop
})
</script>

<template>
  <aside ref="asideRef" class="console-sidebar" :class="{ 'is-collapsed': compact, 'is-open': mobileOpen }" :inert="isMobile && !mobileOpen ? true : undefined" :role="drawerOpen ? 'dialog' : undefined" :aria-modal="drawerOpen ? true : undefined" aria-label="主导航" @keydown="handleSidebarKey">
    <div class="console-brand-row">
      <router-link :to="homePath" class="console-brand" :aria-label="siteName + ' 首页'" @click="navigate(homePath)">
        <span class="console-brand-mark"><img v-if="customLogo" :src="customLogo" alt="" /><Icon v-else name="edit" size="md" /></span>
        <span class="sidebar-brand"><strong>{{ siteName }}</strong><span>{{ isAdmin ? '创作运营后台' : '作者工作空间' }}</span></span>
      </router-link>
      <button type="button" class="mobile-close" aria-label="关闭导航" @click="closeMobile"><Icon name="x" size="sm" /></button>
    </div>
    <div class="workspace-label" aria-hidden="true"><span class="workspace-monogram">{{ isAdmin ? '管' : '创' }}</span><div><strong>{{ isAdmin ? '平台管理' : '个人空间' }}</strong><small>{{ isAdmin ? '管理工作空间' : '创作与账户' }}</small></div><Icon name="chevronDown" size="xs" /></div>
    <nav ref="sidebarNavRef" class="console-sidebar-nav sidebar-nav">
      <template v-if="isAdmin">
        <div v-for="group in adminGroups" :key="group.path" class="console-nav-group">
          <button v-if="!compact" class="console-group-title" type="button" :aria-expanded="expanded(group)" @click="toggleGroup(group)"><span>{{ group.label }}</span><Icon name="chevronDown" size="xs" :class="{ 'group-closed': !expanded(group) }" /></button>
          <div v-if="expanded(group)" class="console-nav-items">
            <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="console-nav-link" :class="{ 'is-active': active(item.path) }" :aria-current="active(item.path) ? 'page' : undefined" :title="compact ? item.label : undefined" @click="navigate(item.path)">
              <span v-if="item.iconSvg" class="sidebar-svg-icon" v-html="sanitizeSvg(item.iconSvg)"></span><Icon v-else :name="item.icon" size="sm" />
              <span v-if="!compact" class="console-nav-label">{{ item.label }}</span><span v-if="active(item.path) && !compact" class="active-indicator"></span>
            </router-link>
          </div>
        </div>
      </template>
      <div v-else-if="!appStore.backendModeEnabled" class="console-nav-group">
        <p v-if="!compact" class="console-group-label">我的工作空间</p>
        <div class="console-nav-items"><router-link v-for="item in userNavItems" :key="item.path" :to="item.path" class="console-nav-link" :class="{ 'is-active': active(item.path) }" :aria-current="active(item.path) ? 'page' : undefined" :title="compact ? item.label : undefined" :data-tour="item.path === '/keys' ? 'sidebar-my-keys' : undefined" @click="navigate(item.path)">
          <span v-if="item.iconSvg" class="sidebar-svg-icon" v-html="sanitizeSvg(item.iconSvg)"></span><Icon v-else :name="item.icon" size="sm" /><span v-if="!compact" class="console-nav-label">{{ item.label }}</span>
        </router-link></div>
      </div>
    </nav>
    <div class="console-sidebar-footer">
      <div v-if="!compact" class="console-edition"><span>{{ isAdmin ? 'AIWRITER CONSOLE' : 'AIWRITER WORKSPACE' }}</span><VersionBadge v-if="!isAdmin && appStore.siteVersion" :version="appStore.siteVersion" /></div>
      <div class="console-sidebar-tools">
        <button type="button" :aria-label="isDark ? t('nav.lightMode') : t('nav.darkMode')" :title="isDark ? t('nav.lightMode') : t('nav.darkMode')" @click="toggleTheme"><Icon :name="isDark ? 'sun' : 'moon'" size="sm" /><span v-if="!compact">{{ isDark ? '浅色外观' : '深色外观' }}</span></button>
        <button type="button" class="collapse-button" :aria-label="sidebarCollapsed ? t('nav.expand') : t('nav.collapse')" :title="sidebarCollapsed ? t('nav.expand') : t('nav.collapse')" @click="appStore.toggleSidebar()"><Icon :name="sidebarCollapsed ? 'chevronRight' : 'chevronLeft'" size="sm" /></button>
      </div>
    </div>
  </aside>
  <div v-if="drawerOpen" ref="overlayRef" class="console-sidebar-overlay" aria-hidden="true" @click="closeMobile"></div>
</template>

<style scoped>
.console-sidebar { position:fixed; inset:0 auto 0 0; width:240px; z-index:45; display:flex; flex-direction:column; background:#23272f; color:#d6d8dc; border-right:1px solid #363b44; transition:width .2s,transform .2s; }
.console-brand-row { min-height:83px; display:flex; align-items:center; padding:0 22px; gap:10px; }
.console-brand { display:flex; align-items:center; gap:11px; min-width:0; color:#fffaf3; text-decoration:none; }
.console-brand-mark { width:33px; height:35px; flex-shrink:0; display:grid; place-items:center; border:1px solid #cf946d; border-radius:9px; background:#b75b35; color:white; }
.console-brand-mark img { width:26px; height:26px; object-fit:contain; }
.sidebar-brand { min-width:0; display:flex; flex-direction:column; gap:3px; }
.sidebar-brand strong { font-size:20px; font-weight:650; letter-spacing:-.65px; line-height:1.2; }
.sidebar-brand > span { font-size:10px; letter-spacing:1.8px; color:#a9adb5; white-space:nowrap; }
.workspace-label { margin:0 16px 14px; border:1px solid #40444d; border-radius:8px; padding:11px; display:flex; align-items:center; gap:10px; }
.workspace-monogram { width:30px; height:30px; border:1px solid #5c554d; color:#e4c2a7; background:#3a3635; border-radius:6px; display:grid; place-items:center; font-size:13px; }
.workspace-label > div { display:grid; gap:3px; flex:1; }
.workspace-label strong { font-size:12px; font-weight:500; color:#ece9e4; }
.workspace-label small { font-size:10px; color:#9da3ae; }
.workspace-label > svg { opacity:.6; }
.console-sidebar-nav { flex:1; overflow-y:auto; min-height:0; padding:0 13px 16px; scrollbar-width:thin; scrollbar-color:#52565f transparent; }
.console-nav-group + .console-nav-group { margin-top:12px; }
.console-group-title,.console-group-label { width:100%; display:flex; justify-content:space-between; align-items:center; padding:8px 11px; color:#969ca7; font-size:10px; letter-spacing:1.4px; font-weight:500; }
.console-group-title { border:0; background:none; text-align:left; cursor:pointer; }
.console-group-title:hover { color:#dedbd5; }
.console-group-title svg { opacity:.65; transition:transform .2s; }
.group-closed { transform:rotate(-90deg); }
.console-nav-items { display:grid; gap:3px; }
.console-nav-link { min-height:36px; padding:8px 11px; display:flex; align-items:center; gap:11px; border-radius:6px; color:#b8bdc7; font-size:12px; font-weight:450; text-decoration:none; transition:color .15s,background .15s; position:relative; }
.console-nav-link > svg { opacity:.85; flex-shrink:0; }
.console-nav-link:hover { color:#fffaf2; background:#2e333c; }
.console-nav-link.is-active { background:#3b3533; color:#f3c5a9; }
.console-nav-link.is-active::before { content:''; position:absolute; left:-13px; top:9px; bottom:9px; width:3px; border-radius:0 3px 3px 0; background:#d48a60; }
.console-nav-label { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.active-indicator { width:5px; height:5px; border-radius:50%; background:#e0a079; margin-left:auto; }
.sidebar-svg-icon { display:block; width:16px; height:16px; flex-shrink:0; color:currentColor; }
.sidebar-svg-icon :deep(svg) { display:block; width:100%; height:100%; }
.console-sidebar-footer { padding:13px 18px 16px; border-top:1px solid #393e47; }
.console-edition { display:flex; justify-content:space-between; align-items:center; font-size:8px; letter-spacing:1.7px; color:#89919d; margin-bottom:12px; }
.console-sidebar-tools { display:flex; align-items:center; gap:7px; }
.console-sidebar-tools button { display:flex; align-items:center; gap:10px; background:none; color:#b0b6c0; border:0; border-radius:6px; min-height:32px; padding:7px; cursor:pointer; font-size:11px; }
.console-sidebar-tools button:hover { color:white; background:#363c46; }
.console-sidebar-tools .collapse-button { margin-left:auto; }
.console-sidebar :is(button,a):focus-visible { outline:2px solid #e1a982; outline-offset:2px; }
.mobile-close { display:none; }
.is-collapsed { width:76px; }
.is-collapsed .console-brand-row { padding:0 21px; }
.is-collapsed .sidebar-brand,.is-collapsed .workspace-label { display:none; }
.is-collapsed .console-sidebar-nav { padding:0 14px 16px; }
.is-collapsed .console-nav-group + .console-nav-group { padding-top:10px; margin-top:10px; border-top:1px solid #393e47; }
.is-collapsed .console-nav-link { justify-content:center; min-height:39px; padding:10px; }
.is-collapsed .console-sidebar-footer { padding:12px 17px; }
.is-collapsed .console-sidebar-tools { flex-direction:column; }
.is-collapsed .console-sidebar-tools .collapse-button { margin-left:0; }
.console-sidebar-overlay { display:none; }
@media(max-width:1023px) {
  .console-sidebar,.console-sidebar.is-collapsed { width:260px; transform:translateX(-100%); }
  .console-sidebar.is-open { transform:translateX(0); }
  .console-brand-row { padding:0 20px; }
  .mobile-close { display:grid; place-items:center; margin-left:auto; color:#c2c6ce; border:0; background:none; width:28px; height:28px; cursor:pointer; }
  .collapse-button { display:none!important; }
  .console-sidebar-overlay { display:block; position:fixed; inset:0; z-index:40; background:#161b2466; }
}
@media(prefers-reduced-motion:reduce) { .console-sidebar,.console-nav-link { transition:none; } }
</style>
