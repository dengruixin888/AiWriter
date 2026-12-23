import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAccess } from '@/api/admin/studio'
import PaymentOperations from './PaymentOperations.vue'
const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: api }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }))
const channel = { id: 'channel-uuid', key: 'stripe', name: '卡支付', currency: 'CNY', enabled: true, methods: ['card'], config: { publishableKey: 'pk_test_public' }, secret_fields: ['secretKey', 'webhookSecret'], webhook_url: 'https://writer.example/api/v1/payment/webhook/channel-uuid/3' }
const config = { enabled: false, environment_enabled: false, configured: true, configured_enabled: true, adminsCanConfigure: true, providers: [], plans: [], products: [] }
const order = { id: 'order-uuid', name: 'SVIP 月卡', status: 'PAID', fulfillment_status: 'COMPLETED', amount_minor: 1999, currency: 'CNY' }
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks(); setActivePinia(createPinia()); useAccess().data = { userId: 'me', permissions: ['*'], catalog: [], metrics: [] }
  api.get.mockImplementation(async (url: string) => ({ data: url.endsWith('/config') ? config : url.endsWith('/providers') ? [channel] : { items: [order], total: 1, page: 1, page_size: 20 } }))
  api.put.mockResolvedValue({ data: {} }); api.post.mockResolvedValue({ data: {} })
})
async function click(view: VueWrapper, text: string) { const button = view.findAll('button').find(b => b.text() === text); expect(button).toBeDefined(); await button!.trigger('click'); await flushPromises() }
it('shows configuration while the server kill switch blocks purchases and retains saved secrets', async () => {
  const view = mount(PaymentOperations); await flushPromises()
  expect(view.text()).toContain('服务器付费开关关闭')
  expect(view.get('input[readonly]').element.value).toBe(channel.webhook_url)
  await click(view, '编辑渠道')
  expect(view.text()).toContain('更新渠道配置后无需更换地址')
  const secret = view.findAll('input[type=password]')[0]
  expect(secret.attributes('placeholder')).toContain('留空保留原值')
  await secret.setValue('')
  await view.get('form.drawer').trigger('submit'); await flushPromises()
  expect(api.put).toHaveBeenCalledWith('/admin/payment/providers/channel-uuid', expect.objectContaining({ config: { publishableKey: 'pk_test_public' } }))
  expect(api.put.mock.calls[0][1].config).not.toHaveProperty('secretKey')
  expect(api.put.mock.calls[0][1].config).not.toHaveProperty('webhookSecret')
})
it('keeps keyboard focus in the channel drawer and restores the opener on Escape', async () => {
  const view = mount(PaymentOperations, { attachTo: document.body }); await flushPromises()
  const opener = view.findAll('button').find(button => button.text() === '新增渠道')!
  opener.element.focus()
  const previousOverflow = document.body.style.overflow
  await opener.trigger('click'); await flushPromises()
  const dialog = view.get('form.drawer')
  expect(document.activeElement).toBe(dialog.get('input').element)
  expect(view.get('section').attributes()).toHaveProperty('inert')
  expect(document.body.style.overflow).toBe('hidden')
  expect(dialog.text()).toContain('此渠道使用版本回调地址')
  const first = dialog.get('button'), last = dialog.get('button.primary')
  last.element.focus()
  await last.trigger('keydown', { key: 'Tab' })
  expect(document.activeElement).toBe(first.element)
  await first.trigger('keydown', { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(last.element)
  await last.trigger('keydown', { key: 'Escape' }); await flushPromises()
  expect(view.find('form.drawer').exists()).toBe(false)
  expect(document.activeElement).toBe(opener.element)
  expect(view.get('section').attributes()).not.toHaveProperty('inert')
  expect(document.body.style.overflow).toBe(previousOverflow)
})
it('keeps refund request separate from executing an approved refund', async () => {
  let approved = false
  api.get.mockImplementation(async (url: string) => ({ data: url.endsWith('/config') ? { ...config, adminsCanConfigure: false } : { items: [{ ...order, refund_requested_at: approved ? '2026-12-16T00:00:00Z' : undefined }], total: 1, page: 1, page_size: 20 } }))
  const view = mount(PaymentOperations); await flushPromises()
  expect(api.get).not.toHaveBeenCalledWith('/admin/payment/providers')
  expect(view.text()).not.toContain('执行已复核退款')
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  approved = true
  await click(view, '申请退款')
  expect(api.post).toHaveBeenCalledWith('/admin/access/changes', { action: 'REFUND_REQUEST', target: 'order-uuid', reason: '管理员申请整笔原路退款' })
  expect(api.post).not.toHaveBeenCalledWith('/admin/payment/orders/order-uuid/refund')
  await click(view, '执行已复核退款')
  expect(api.post).toHaveBeenCalledWith('/admin/payment/orders/order-uuid/refund')
})
it.each(['FAILED', 'PENDING'])('queries an existing %s refund without offering another execution', async refundStatus => {
  api.get.mockImplementation(async (url: string) => ({ data: url.endsWith('/config') ? { ...config, adminsCanConfigure: false } : { items: [{ ...order, refund_requested_at: '2026-12-16T00:00:00Z', refund_status: refundStatus }], total: 1, page: 1, page_size: 20 } }))
  const view = mount(PaymentOperations); await flushPromises()
  expect(view.text()).not.toContain('执行已复核退款')
  expect(view.text()).not.toContain('申请退款')
  expect(view.text()).toContain(refundStatus === 'FAILED' ? '渠道退款失败' : '退款处理中')
  await click(view, '查询退款')
  expect(api.post).toHaveBeenCalledWith('/admin/payment/orders/order-uuid/refund/query')
  expect(api.post).not.toHaveBeenCalledWith('/admin/payment/orders/order-uuid/refund')
})
it('exposes fulfillment retry only for a paid order whose fulfillment failed', async () => {
  api.get.mockImplementation(async (url: string) => ({ data: url.endsWith('/config') ? { ...config, adminsCanConfigure: false } : { items: [{ ...order, fulfillment_status: 'FAILED' }], total: 1, page: 1, page_size: 20 } }))
  const view = mount(PaymentOperations); await flushPromises()
  expect(view.text()).toContain('已付款，权益发放待重试')
  await click(view, '重试发放')
  expect(api.post).toHaveBeenCalledWith('/admin/payment/orders/order-uuid/retry')
})
