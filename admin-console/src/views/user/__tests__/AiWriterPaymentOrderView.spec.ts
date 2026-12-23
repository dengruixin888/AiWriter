import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiWriterPaymentOrderView from '../AiWriterPaymentOrderView.vue'
const api = vi.hoisted(() => ({ order: vi.fn(), verify: vi.fn(), cancel: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: { order_id: 'order-uuid' } }) }))
vi.mock('@/api/aiwriterPayment', async original => ({ ...(await original<typeof import('@/api/aiwriterPayment')>()), writerPaymentAPI: api }))
beforeEach(() => { vi.resetAllMocks(); vi.useFakeTimers(); api.order.mockResolvedValue({ id: 'order-uuid', status: 'PENDING', fulfillment_status: 'PENDING' }) })
afterEach(() => vi.useRealTimers())
it('loads a UUID return order and stops polling when its view is closed', async () => {
  const view = mount(AiWriterPaymentOrderView, { global: { stubs: { AppLayout: { template: '<main><slot /></main>' }, ConsolePageHeading: true, AiWriterCheckout: true } } })
  await flushPromises()
  expect(api.order).toHaveBeenCalledWith('order-uuid')
  await vi.advanceTimersByTimeAsync(5000); await flushPromises()
  expect(api.order).toHaveBeenCalledTimes(2)
  view.unmount()
  await vi.advanceTimersByTimeAsync(10000)
  expect(api.order).toHaveBeenCalledTimes(2)
})
