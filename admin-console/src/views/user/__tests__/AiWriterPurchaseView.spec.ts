import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import AiWriterPurchaseView from '../AiWriterPurchaseView.vue'
const mock = vi.hoisted(() => ({ config: vi.fn(), create: vi.fn(), push: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mock.push }) }))
vi.mock('@/api/aiwriterPayment', async original => ({ ...(await original<typeof import('@/api/aiwriterPayment')>()), writerPaymentAPI: mock }))
const config = { enabled: true, environment_enabled: true, configured: true, providers: [{ id: 'provider-uuid', key: 'easypay', name: '人民币渠道', currency: 'CNY', methods: ['alipay'] }, { id: 'usd-provider', key: 'stripe', name: '美元渠道', currency: 'USD', methods: ['card'] }], plans: [{ id: 'plan-uuid', plan_key: 'svip', name: 'SVIP 月卡', price_minor: 1999, currency: 'CNY', monthly_points: 1000, days: 30 }], products: [] }
beforeEach(() => { vi.resetAllMocks(); mock.config.mockResolvedValue(config); vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false }))) })
async function render() { const view = mount(AiWriterPurchaseView, { global: { stubs: { AppLayout: { template: '<main><slot /></main>' }, ConsolePageHeading: true, RouterLink: true } } }); await flushPromises(); return view }
it('renders the disabled server state and prevents a new order', async () => {
  mock.config.mockResolvedValue({ ...config, enabled: false, environment_enabled: false })
  const view = await render()
  expect(view.text()).toContain('付费功能暂未开放')
  expect(view.get('button').attributes('disabled')).toBeDefined()
  await view.get('button').trigger('click')
  expect(mock.create).not.toHaveBeenCalled()
})
it('prefers card for Stripe even when the server lists another method first', async () => {
  mock.config.mockResolvedValue({ ...config, providers: [{ ...config.providers[1], methods: ['link', 'card'] }], plans: [{ ...config.plans[0], currency: 'USD' }] })
  const view = await render()
  await view.get('button').trigger('click')
  expect(view.findAll('select')[1].element.value).toBe('card')
})
it('uses server product prices and retains an idempotency key after an uncertain create failure', async () => {
  const view = await render()
  await view.get('button').trigger('click')
  expect(view.get('select').text()).toContain('人民币渠道')
  expect(view.get('select').text()).not.toContain('美元渠道')
  mock.create.mockRejectedValueOnce({ message: '请求超时' }).mockResolvedValueOnce({ id: 'order-uuid' })
  const pay = view.findAll('button').find(button => button.text() === '创建支付订单')!
  await pay.trigger('click'); await flushPromises()
  expect(view.text()).toContain('请求超时')
  await pay.trigger('click'); await flushPromises()
  const first = mock.create.mock.calls[0], second = mock.create.mock.calls[1]
  expect(first[0]).toEqual({ plan_key: 'svip', provider_id: 'provider-uuid', method: 'alipay', mobile: false })
  expect(first[1]).toBeTruthy(); expect(second[1]).toBe(first[1])
  expect(mock.push).toHaveBeenCalledWith({ path: '/payment/qrcode', query: { order_id: 'order-uuid' } })
})
