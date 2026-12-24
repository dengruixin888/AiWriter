import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick, type Component } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { useAppStore, useAuthStore, useAdminSettingsStore } from '@/stores'
import { useAccess } from '@/api/admin/studio'
import { apiClient } from '@/api/client'
import type { CustomMenuItem, PublicSettings } from '@/types'
import AppSidebar from '../AppSidebar.vue'
import AppHeader from '../AppHeader.vue'
import ConsoleCommandMenu from '../ConsoleCommandMenu.vue'

// Keep reactive Pinia state and the real permission store while isolating unrelated API polling.
vi.mock('@/stores', async () => {
  const { defineStore } = await import('pinia')
  const useAppStore = defineStore('shell-test-app', {
    state: () => ({ sidebarCollapsed: false, mobileOpen: false, sidebarScrollTop: 0,
      siteName: 'AiWriter', siteLogo: '/logo.svg', siteVersion: '', publicSettingsLoaded: true,
      cachedPublicSettings: { custom_menu_items: [], payment_enabled: false, subscription_enabled: false, affiliate_enabled: false, backend_mode_enabled: false }, docUrl: '', contactInfo: '' }),
    getters: { backendModeEnabled: state => state.cachedPublicSettings.backend_mode_enabled },
    actions: {
      toggleSidebar() { this.sidebarCollapsed = !this.sidebarCollapsed },
      toggleMobileSidebar() { this.mobileOpen = !this.mobileOpen },
      setMobileOpen(open: boolean) { this.mobileOpen = open }
    }
  })
  const useAuthStore = defineStore('shell-test-auth', {
    state: () => ({ user: { id: 'owner', role: 'admin', email: 'admin@example.invalid', username: 'Owner', balance: 0, frozen_balance: 0 }, runMode: 'standard' }),
    getters: { isAdmin: state => state.user.role === 'admin', isSimpleMode: state => state.runMode === 'simple' },
    actions: { logout: vi.fn() }
  })
  const useAdminSettingsStore = defineStore('shell-test-settings', { state: () => ({ customMenuItems: [] }) })
  const useOnboardingStore = defineStore('shell-test-onboarding', { actions: { isCurrentStep: () => false, nextStep: vi.fn() } })
  return { useAppStore, useAuthStore, useAdminSettingsStore, useOnboardingStore }
})
vi.mock('@/stores/app', async () => { const { useAppStore } = await import('@/stores'); return { useAppStore } })
vi.mock('@/stores/adminSettings', async () => { const { useAdminSettingsStore } = await import('@/stores'); return { useAdminSettingsStore } })
vi.mock('@/api/client', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
vi.mock('@/composables/useBatchImageAccess', async () => {
  const { ref } = await import('vue')
  return { useBatchImageAccess: () => ({ canUseBatchImage: ref(false), refreshBatchImageAccess: vi.fn() }) }
})
vi.mock('vue-i18n', async importOriginal => ({ ...await importOriginal<typeof import('vue-i18n')>(), useI18n: () => ({ t: (key: string) => key }) }))

let pinia: Pinia
let router: Router
let mobile = false
const wrappers: VueWrapper[] = []
const custom = (id: string, visibility: 'user' | 'admin', order = 0): CustomMenuItem => ({ id, label: id, visibility, sort_order: order, url: 'https://example.invalid/' + id, icon_svg: '<svg viewBox="0 0 24 24"><path fill="#c00" d="M0 0h10v10z"/></svg>' })

beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.mocked(apiClient.get).mockReset()
  useAccess().data = { userId: 'owner', permissions: ['*'], catalog: [], metrics: [] }
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] })
  await router.push('/admin/ops')
  await router.isReady()
  mobile = false
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: mobile, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{ width: 30, height: 30 }] as unknown as DOMRectList)
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, writable: true, value: vi.fn() })
  document.documentElement.classList.remove('dark')
  document.body.style.removeProperty('overflow')
  document.documentElement.style.removeProperty('overflow')
  localStorage.clear()
})
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function render(component: Component = AppSidebar) {
  const wrapper = mount(component, { attachTo: document.body, global: { plugins: [pinia, router], stubs: { VersionBadge: true, LocaleSwitcher: true, AnnouncementBell: true, SubscriptionProgressMini: true, teleport: true } } })
  wrappers.push(wrapper)
  return wrapper
}
function links(wrapper: VueWrapper) { return wrapper.findAll('nav .console-nav-link').map(link => link.attributes('href')) }
function commandOptions(wrapper: VueWrapper) { return wrapper.findAll('[role="option"]') }

describe('AppSidebar business navigation', () => {
  it('groups all permitted pages into the four business sections', () => {
    const wrapper = render()
    const groups = wrapper.findAll('.console-nav-group')
    expect(groups.map(group => group.get('.console-group-title').text())).toEqual(['工作空间', '内容与服务', '成员与权益', '组织与系统'])
    expect(groups.map(group => group.findAll('a').map(link => link.attributes('href')))).toEqual([
      ['/admin/ops', '/admin/support', '/admin/community', '/admin/reports'],
      ['/admin/models', '/admin/plugins', '/admin/prompts'],
      ['/admin/users', '/admin/subscriptions', '/admin/billing', '/admin/payment'],
      ['/admin/reviews', '/admin/team', '/admin/audit-logs', '/admin/proxies', '/admin/settings']
    ])
    expect(wrapper.get('a[href="/admin/ops"].console-nav-link').attributes('aria-current')).toBe('page')
  })

  it('reactively removes unauthorized pages and empty groups', async () => {
    useAccess().data!.permissions = ['support.view', 'users.view']
    const wrapper = render()
    expect(links(wrapper)).toEqual(['/admin/ops', '/admin/support', '/admin/users', '/admin/reviews'])
    expect(wrapper.findAll('.console-group-title').map(button => button.text())).toEqual(['工作空间', '成员与权益', '组织与系统'])
    useAccess().data!.permissions = ['models.view']
    await nextTick()
    expect(links(wrapper)).toEqual(['/admin/ops', '/admin/models', '/admin/reviews'])
    expect(wrapper.find('a[href="/admin/users"]').exists()).toBe(false)
  })

  it('exposes payment management under membership with billing view permission', async () => {
    useAccess().data!.permissions = ['billing.view']
    const wrapper = render()
    const group = wrapper.findAll('.console-nav-group').find(item => item.get('.console-group-title').text() === '成员与权益')!
    expect(group.get('a[href="/admin/payment"]').text()).toBe('支付管理')
    await group.get('a[href="/admin/payment"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/payment')
    useAccess().data!.permissions = []
    await nextTick()
    expect(wrapper.find('a[href="/admin/payment"]').exists()).toBe(false)
  })

  it('lets an active group collapse and reopen without changing the route', async () => {
    const wrapper = render()
    const workspace = wrapper.get('.console-group-title')
    await workspace.trigger('click')
    expect(workspace.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('a.console-nav-link[href="/admin/ops"]').exists()).toBe(false)
    expect(router.currentRoute.value.path).toBe('/admin/ops')
    await workspace.trigger('click')
    expect(workspace.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('a.console-nav-link[href="/admin/ops"]').exists()).toBe(true)
  })

  it('keeps all destinations available in the desktop collapsed navigation', async () => {
    const wrapper = render()
    const destinations = links(wrapper)
    await wrapper.get('button[aria-label="nav.collapse"]').trigger('click')
    expect(useAppStore().sidebarCollapsed).toBe(true)
    expect(wrapper.get('aside').classes()).toContain('is-collapsed')
    expect(wrapper.get('.console-brand').attributes('aria-label')).toBe('AiWriter 首页')
    expect(links(wrapper)).toEqual(destinations)
    expect(wrapper.get('a.console-nav-link[href="/admin/support"]').attributes('title')).toBe('客服工单')
    expect(wrapper.find('.console-group-title').exists()).toBe(false)
    await wrapper.get('button[aria-label="nav.expand"]').trigger('click')
    expect(useAppStore().sidebarCollapsed).toBe(false)
    expect(wrapper.find('.console-group-title').exists()).toBe(true)
  })

  it('uses the new default brand and supports an explicit custom logo', async () => {
    const wrapper = render()
    expect(wrapper.find('.console-brand-mark img').exists()).toBe(false)
    useAppStore().siteLogo = '/custom-brand.svg'
    await nextTick()
    expect(wrapper.get('.console-brand-mark img').attributes('src')).toBe('/custom-brand.svg')
  })

  it('deduplicates custom admin pages and preserves uploaded SVG colors', () => {
    useAppStore().cachedPublicSettings = { custom_menu_items: [custom('a', 'admin'), custom('private', 'user')] } as PublicSettings
    useAdminSettingsStore().customMenuItems = [custom('a', 'admin'), custom('b', 'admin', 1)]
    const wrapper = render()
    expect(links(wrapper).filter(path => path?.startsWith('/custom/'))).toEqual(['/custom/a', '/custom/b'])
    expect(wrapper.get('.sidebar-svg-icon path').attributes('fill')).toBe('#c00')
  })

  it('saves and restores sidebar scroll across page remounts', async () => {
    useAppStore().sidebarScrollTop = 145
    const wrapper = render()
    await nextTick()
    expect((wrapper.get('nav').element as HTMLElement).scrollTop).toBe(145)
    ;(wrapper.get('nav').element as HTMLElement).scrollTop = 288
    wrapper.unmount()
    expect(useAppStore().sidebarScrollTop).toBe(288)
  })
})

describe('sidebar mobile and personal navigation', () => {
  it('restores desktop collapse after an open mobile drawer crosses the breakpoint', async () => {
    mobile = true
    useAppStore().sidebarCollapsed = true
    const wrapper = render()
    useAppStore().setMobileOpen(true)
    await nextTick()
    expect(wrapper.get('aside').classes()).not.toContain('is-collapsed')
    mobile = false
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(useAppStore().mobileOpen).toBe(false)
    expect(wrapper.get('aside').classes()).toContain('is-collapsed')
    expect(wrapper.get('aside').attributes('inert')).toBeUndefined()
  })

  it('opens from the header, closes with Escape and closes after navigation', async () => {
    mobile = true
    const sidebar = render()
    const header = render(AppHeader)
    expect(sidebar.get('aside').attributes('inert')).toBeDefined()
    const trigger = header.get('button[aria-label="common.toggleMenu"]')
    ;(trigger.element as HTMLButtonElement).focus()
    await header.get('button[aria-label="common.toggleMenu"]').trigger('click')
    await nextTick()
    expect(sidebar.get('aside').classes()).toContain('is-open')
    expect(sidebar.get('aside').attributes('inert')).toBeUndefined()
    expect(sidebar.find('.console-sidebar-overlay').exists()).toBe(true)
    expect(sidebar.get('aside').attributes('role')).toBe('dialog')
    expect(sidebar.get('aside').attributes('aria-modal')).toBe('true')
    expect(header.element.closest('[inert]')).not.toBeNull()
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')
    await sidebar.get('aside').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(useAppStore().mobileOpen).toBe(false)
    expect(header.element.closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(trigger.element)
    expect(document.body.style.overflow).toBe('')
    await header.get('button[aria-label="common.toggleMenu"]').trigger('click')
    await sidebar.get('a[href="/admin/support"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/support')
    expect(useAppStore().mobileOpen).toBe(false)
  })

  it('keeps membership and orders visible with billing disabled and respects simple mode and custom visibility', async () => {
    useAuthStore().$patch({ user: { role: 'user' } })
    useAppStore().cachedPublicSettings = { payment_enabled: false, affiliate_enabled: false, custom_menu_items: [custom('author-guide', 'user'), custom('admin-guide', 'admin')] } as PublicSettings
    const wrapper = render()
    expect(links(wrapper)).toEqual(['/dashboard', '/keys', '/purchase', '/orders', '/redeem', '/profile', '/custom/author-guide'])
    expect(wrapper.get('a[href="/purchase"]').text()).toBe('会员与积分')
    useAppStore().cachedPublicSettings!.payment_enabled = true
    useAppStore().cachedPublicSettings!.subscription_enabled = false
    await nextTick()
    expect(wrapper.get('a[href="/purchase"]').text()).toBe('会员与积分')
    expect(wrapper.find('a[href="/orders"]').exists()).toBe(true)
    useAppStore().cachedPublicSettings!.subscription_enabled = true
    useAppStore().cachedPublicSettings!.payment_balance_disabled = true
    await nextTick()
    expect(wrapper.get('a[href="/purchase"]').text()).toBe('会员与积分')
    useAppStore().cachedPublicSettings!.payment_enabled = false
    await nextTick()
    expect(wrapper.find('a[href="/purchase"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/orders"]').exists()).toBe(true)
    useAuthStore().$patch({ runMode: 'simple' })
    await nextTick()
    expect(links(wrapper)).toEqual(['/dashboard', '/keys', '/profile', '/custom/author-guide'])
  })
})

describe('AppHeader points balance', () => {
  it('shows nonzero ledger points while ignoring copied cash balances', async () => {
    useAuthStore().$patch({ user: { id: 1, role: 'user', balance: 18.5, frozen_balance: 7 } })
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { totalRemainingPoints: 1234 } })
    const wrapper = render(AppHeader)
    expect(wrapper.get('.console-balance strong').text()).toBe('—')
    await flushPromises()
    expect(apiClient.get).toHaveBeenCalledWith('/usage', { signal: expect.any(AbortSignal) })
    expect(wrapper.get('.console-balance').text()).toBe('可用积分1,234 分')
    expect(wrapper.get('.console-balance').attributes('title')).toBeUndefined()
    expect(wrapper.get('.console-balance').text()).not.toContain('$')
  })

  it('refreshes after navigation and clears the balance when the refresh fails', async () => {
    useAuthStore().$patch({ user: { id: 1, role: 'user' } })
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { totalRemainingPoints: 765 } }).mockRejectedValueOnce(new Error('Unavailable'))
    const wrapper = render(AppHeader)
    await flushPromises()
    expect(wrapper.get('.console-balance strong').text()).toBe('765 分')
    await router.push('/orders')
    await flushPromises()
    expect(apiClient.get).toHaveBeenCalledTimes(2)
    expect(wrapper.get('.console-balance strong').text()).toBe('—')
  })

  it('keeps an absent ledger field unknown and shows an actual zero', async () => {
    useAuthStore().$patch({ user: { id: 1, role: 'user' } })
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: {} }).mockResolvedValueOnce({ data: { totalRemainingPoints: 0 } })
    const wrapper = render(AppHeader)
    await flushPromises()
    expect(wrapper.get('.console-balance strong').text()).toBe('—')
    await router.push('/orders')
    await flushPromises()
    expect(wrapper.get('.console-balance strong').text()).toBe('0 分')
  })

  it('does not query or display author points for administrators', async () => {
    const wrapper = render(AppHeader)
    await flushPromises()
    await router.push('/admin/billing')
    await flushPromises()
    expect(apiClient.get).not.toHaveBeenCalled()
    expect(wrapper.find('.console-balance').exists()).toBe(false)
  })

  it('rejects an old account response after switching authors', async () => {
    useAuthStore().$patch({ user: { id: 1, role: 'user' } })
    let completeFirst!: (result: { data: { totalRemainingPoints: number } }) => void
    vi.mocked(apiClient.get).mockImplementationOnce(() => new Promise(resolve => { completeFirst = resolve }))
      .mockResolvedValueOnce({ data: { totalRemainingPoints: 88 } })
    const wrapper = render(AppHeader)
    const firstSignal = vi.mocked(apiClient.get).mock.calls[0][1]!.signal!
    useAuthStore().$patch({ user: { id: 2 } })
    await flushPromises()
    expect(firstSignal.aborted).toBe(true)
    expect(wrapper.get('.console-balance strong').text()).toBe('88 分')
    completeFirst({ data: { totalRemainingPoints: 9999 } })
    await flushPromises()
    expect(wrapper.get('.console-balance strong').text()).toBe('88 分')
  })

  it('invalidates an author request when the session changes to an administrator', async () => {
    useAuthStore().$patch({ user: { id: 1, role: 'user' } })
    let complete!: (result: { data: { totalRemainingPoints: number } }) => void
    vi.mocked(apiClient.get).mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
    const wrapper = render(AppHeader)
    useAuthStore().$patch({ user: { role: 'admin' } })
    await nextTick()
    complete({ data: { totalRemainingPoints: 500 } })
    await flushPromises()
    expect(apiClient.get).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.console-balance').exists()).toBe(false)
  })
})

describe('console page search', () => {
  it('allows billing staff to find payment management without enabling checkout', async () => {
    useAccess().data!.permissions = ['billing.view']
    const wrapper = render(ConsoleCommandMenu)
    await wrapper.get('input').setValue('支付管理 成员')
    expect(commandOptions(wrapper)).toHaveLength(1)
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/payment')
    useAccess().data!.permissions = []
    await nextTick()
    expect(commandOptions(wrapper)).toHaveLength(0)
  })

  it('traps Tab between its input and close button while excluding result options', async () => {
    const wrapper = render(ConsoleCommandMenu)
    await nextTick()
    const input = wrapper.get('input')
    const close = wrapper.get('button[aria-label="关闭搜索"]')
    expect(commandOptions(wrapper).length).toBeGreaterThan(0)
    await input.trigger('keydown', { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(close.element)
    await close.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(input.element)
  })

  it('leaves Enter on the close button available for native button activation', async () => {
    const wrapper = render(ConsoleCommandMenu)
    await nextTick()
    const close = wrapper.get('button[aria-label="关闭搜索"]')
    ;(close.element as HTMLButtonElement).focus()
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    close.element.dispatchEvent(enter)
    await flushPromises()
    expect(enter.defaultPrevented).toBe(false)
    expect(router.currentRoute.value.path).toBe('/admin/ops')
    expect(wrapper.emitted('close')).toBeUndefined()
    await close.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('ignores navigation and dismissal keys during Chinese input composition', async () => {
    const wrapper = render(ConsoleCommandMenu)
    const input = wrapper.get('input')
    await input.setValue('工作空间')
    await input.trigger('keydown', { key: 'ArrowDown', isComposing: true })
    expect(commandOptions(wrapper)[0].attributes('aria-selected')).toBe('true')
    await input.trigger('keydown', { key: 'Enter', isComposing: true })
    await input.trigger('keydown', { key: 'Escape', isComposing: true })
    await input.trigger('keydown', { key: 'Enter', keyCode: 229 })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/ops')
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('filters by permitted pages and matches multiple words across label, section and path', async () => {
    useAccess().data!.permissions = ['users.view']
    const wrapper = render(ConsoleCommandMenu)
    expect(commandOptions(wrapper).map(option => option.text())).toEqual(['工作台工作空间', '复核中心组织与系统', '用户管理成员与权益', '个人资料个人账户'])
    await wrapper.get('input').setValue('用户 成员')
    expect(commandOptions(wrapper)).toHaveLength(1)
    expect(commandOptions(wrapper)[0].text()).toContain('用户管理')
    await wrapper.get('input').setValue('ADMIN users')
    expect(commandOptions(wrapper)).toHaveLength(1)
    expect(commandOptions(wrapper)[0].text()).toContain('用户管理')
    await wrapper.get('input').setValue('团队')
    expect(commandOptions(wrapper)).toHaveLength(0)
    expect(wrapper.text()).toContain('没有找到相关页面')
  })

  it('supports arrow selection and Enter navigation, then requests closure', async () => {
    const wrapper = render(ConsoleCommandMenu)
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('input').element)
    await wrapper.get('input').setValue('工作空间')
    await wrapper.get('input').trigger('keydown', { key: 'ArrowDown' })
    expect(commandOptions(wrapper)[1].attributes('aria-selected')).toBe('true')
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/support')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(useAppStore().mobileOpen).toBe(false)
  })

  it('keeps membership and order destinations searchable with billing disabled and responds to simple mode', async () => {
    useAuthStore().$patch({ user: { role: 'user' } })
    const wrapper = render(ConsoleCommandMenu)
    await wrapper.get('input').setValue('/purchase')
    expect(commandOptions(wrapper)).toHaveLength(1)
    expect(commandOptions(wrapper)[0].text()).toContain('会员与积分')
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/purchase')
    await wrapper.get('input').setValue('/orders')
    expect(commandOptions(wrapper)).toHaveLength(1)
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/orders')
    useAppStore().cachedPublicSettings!.payment_enabled = true
    await nextTick()
    expect(commandOptions(wrapper)).toHaveLength(1)
    useAuthStore().$patch({ runMode: 'simple' })
    await nextTick()
    expect(commandOptions(wrapper)).toHaveLength(0)
    await wrapper.get('input').setValue('/keys')
    expect(commandOptions(wrapper)).toHaveLength(1)
  })

  it('does not navigate when an empty result receives Enter and closes on Escape', async () => {
    const wrapper = render(ConsoleCommandMenu)
    await wrapper.get('input').setValue('no matching page')
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    expect(router.currentRoute.value.path).toBe('/admin/ops')
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.get('input').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('opens with Ctrl K and returns focus to its trigger after Escape', async () => {
    const wrapper = render(AppHeader)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    await nextTick()
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    await wrapper.get('input[role="combobox"]').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('button[aria-label="搜索页面"]').element)
  })

  it('restores existing scroll styles and background inert attributes after unmount', async () => {
    document.body.style.overflow = 'clip'
    document.documentElement.style.overflow = 'auto'
    const background = document.createElement('section')
    const alreadyInert = document.createElement('section')
    alreadyInert.setAttribute('inert', '')
    document.body.append(background, alreadyInert)
    const wrapper = render(ConsoleCommandMenu)
    await nextTick()
    expect(background.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    wrapper.unmount()
    expect(background.hasAttribute('inert')).toBe(false)
    expect(alreadyInert.hasAttribute('inert')).toBe(true)
    expect(document.body.style.overflow).toBe('clip')
    expect(document.documentElement.style.overflow).toBe('auto')
  })

  it('keeps modal isolation while mobile navigation hands control to search', async () => {
    mobile = true
    const sidebar = render()
    const header = render(AppHeader)
    const menu = header.get('button[aria-label="common.toggleMenu"]')
    ;(menu.element as HTMLButtonElement).focus()
    await menu.trigger('click')
    await nextTick()
    expect(sidebar.get('aside').attributes('aria-modal')).toBe('true')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    await nextTick()
    await nextTick()
    expect(useAppStore().mobileOpen).toBe(false)
    const input = header.get('input[role="combobox"]')
    expect(document.activeElement).toBe(input.element)
    expect(document.body.style.overflow).toBe('hidden')
    expect(header.get('.console-header').element.closest('[inert]')).not.toBeNull()
    await input.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(document.body.style.overflow).toBe('')
    expect(header.get('.console-header').element.closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(header.get('button[aria-label="搜索页面"]').element)
  })

  it('retains scroll and background locks when an overlapping drawer closes first', async () => {
    mobile = true
    const sidebar = render()
    const header = render(AppHeader)
    useAppStore().setMobileOpen(true)
    await nextTick()
    const search = render(ConsoleCommandMenu)
    await nextTick()
    useAppStore().setMobileOpen(false)
    await nextTick()
    expect(document.activeElement).toBe(search.get('input').element)
    expect(document.body.style.overflow).toBe('hidden')
    expect(header.element.closest('[inert]')).not.toBeNull()
    search.unmount()
    expect(document.body.style.overflow).toBe('')
    expect(header.element.closest('[inert]')).toBeNull()
    expect(sidebar.get('aside').attributes('inert')).toBeDefined()
  })

  it('returns focus to the account trigger when Escape closes its menu', async () => {
    const wrapper = render(AppHeader)
    const trigger = wrapper.get('.console-account-trigger')
    await trigger.trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('[role="menuitem"]').element)
    await wrapper.get('[role="menuitem"]').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })
})
