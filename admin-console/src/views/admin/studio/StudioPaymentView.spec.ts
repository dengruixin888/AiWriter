import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAccess } from '@/api/admin/studio'
import StudioView from './StudioView.vue'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: api }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }))
vi.mock('@/components/layout/AppLayout.vue', () => ({ default: { template: '<main><slot /></main>' } }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  useAccess().data = { userId: 'staff', permissions: ['billing.view'], catalog: [], metrics: [] }
})

it('renders payment management independently of the membership dashboard request', async () => {
  api.get.mockImplementation(async (url: string) => {
    if (url === '/admin/payment/config') return { data: { enabled: false, environment_enabled: false, configured_enabled: false, adminsCanConfigure: false, providers: [], plans: [], products: [] } }
    if (url === '/admin/payment/orders') return { data: { items: [], total: 0, page: 1, page_size: 20 } }
    throw new Error('Membership dashboard unavailable')
  })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/admin/payment', component: StudioView, meta: { studio: 'payment', title: '支付管理' } }] })
  await router.push('/admin/payment')
  await router.isReady()
  const view = mount(StudioView, { global: { plugins: [router] } })
  await flushPromises()
  expect(view.get('h1').text()).toBe('支付管理')
  expect(view.text()).toContain('服务器付费开关关闭')
  expect(view.text()).toContain('支付渠道')
  expect(view.text()).toContain('支付订单')
  expect(api.get.mock.calls.map(([url]) => url)).toEqual(['/admin/payment/config', '/admin/payment/orders'])
  expect(api.get).not.toHaveBeenCalledWith('/admin/studio/billing', expect.anything())
})
