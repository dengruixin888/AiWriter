import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import AiWriterCheckout from '../AiWriterCheckout.vue'
import type { WriterPaymentOrder } from '@/api/aiwriterPayment'
const sdk = vi.hoisted(() => ({ load: vi.fn(), mount: vi.fn(), destroy: vi.fn(), on: vi.fn(), create: vi.fn(), elements: vi.fn() }))
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: sdk.load }))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,qr') } }))
const pending = { id: 'order-uuid', status: 'PENDING', fulfillment_status: 'PENDING', amount_minor: 1999, currency: 'CNY', name: '会员', provider_key: 'stripe', client_secret: 'pi_secret', publishable_key: 'pk_test', payment_type: 'card' } as WriterPaymentOrder
beforeEach(() => { vi.resetAllMocks(); sdk.create.mockReturnValue({ mount: sdk.mount, destroy: sdk.destroy, on: sdk.on }); sdk.elements.mockReturnValue({ create: sdk.create }); sdk.load.mockResolvedValue({ elements: sdk.elements }) })
it('preserves the mounted Stripe payment element when polling returns the same pending order', async () => {
  const view = mount(AiWriterCheckout, { props: { order: pending }, global: { stubs: { RouterLink: true } } })
  await flushPromises()
  expect(sdk.mount).toHaveBeenCalledTimes(1)
  await view.setProps({ order: { ...pending, created_at: '2026-12-16T00:00:00Z' } }); await flushPromises()
  expect(sdk.mount).toHaveBeenCalledTimes(1)
  expect(sdk.destroy).not.toHaveBeenCalled()
  view.unmount()
  expect(sdk.destroy).toHaveBeenCalledTimes(1)
})
it('requires server fulfillment completion before displaying credit success', async () => {
  const view = mount(AiWriterCheckout, { props: { order: { ...pending, provider_key: 'easypay', client_secret: '', status: 'PAID', fulfillment_status: 'FAILED' } }, global: { stubs: { RouterLink: true } } })
  expect(view.text()).toContain('权益发放待重试')
  expect(view.text()).not.toContain('会员或积分权益已到账')
  await view.setProps({ order: { ...pending, status: 'PAID', fulfillment_status: 'COMPLETED' } })
  expect(view.text()).toContain('会员或积分权益已到账')
})
it('does not expose an executable payment link', () => {
  const view = mount(AiWriterCheckout, { props: { order: { ...pending, provider_key: 'easypay', client_secret: '', pay_url: 'javascript:alert(1)' } }, global: { stubs: { RouterLink: true } } })
  expect(view.find('a').exists()).toBe(false)
})
