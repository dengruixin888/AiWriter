import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatMinorAmount, isPaymentComplete, paymentStatus, writerPaymentAPI, writerAdminPaymentAPI, type WriterPaymentOrder } from '../aiwriterPayment'
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('../client', () => ({ apiClient: client }))
beforeEach(() => { vi.resetAllMocks(); client.post.mockResolvedValue({ data: {} }); client.get.mockResolvedValue({ data: {} }) })
describe('AiWriter payment contract', () => {
  it('preserves UUIDs and passes the same idempotency key to the server', async () => {
    const input = { plan_key: 'svip', provider_id: 'f3af72b8-8c9c-4cd3-a723-9ee5cc9fd835', method: 'alipay' }
    await writerPaymentAPI.create(input, 'attempt-one')
    expect(client.post).toHaveBeenCalledWith('/payment/orders', input, { headers: { 'Idempotency-Key': 'attempt-one' } })
    await writerPaymentAPI.order(input.provider_id)
    expect(client.get).toHaveBeenCalledWith('/payment/orders/' + input.provider_id)
  })
  it('only displays completion after both money and entitlement are confirmed', () => {
    const order = { status: 'PAID', fulfillment_status: 'FAILED' } as WriterPaymentOrder
    expect(isPaymentComplete(order)).toBe(false)
    expect(paymentStatus(order)).toContain('待重试')
    expect(isPaymentComplete({ ...order, fulfillment_status: 'COMPLETED' })).toBe(true)
    expect(paymentStatus({ ...order, refund_status: 'SUCCEEDED' })).toBe('已退款')
  })
  it('formats smallest-unit amounts for two-digit and zero-digit currencies', () => {
    expect(formatMinorAmount(1999, 'CNY')).toContain('19.99')
    expect(formatMinorAmount(200, 'JPY')).toContain('200')
    expect(formatMinorAmount(200, 'JPY')).not.toContain('2.00')
  })
  it('uses an explicit action on the selected UUID for refund confirmation', async () => {
    await writerAdminPaymentAPI.act('uuid-order', 'refund/query')
    expect(client.post).toHaveBeenCalledWith('/admin/payment/orders/uuid-order/refund/query')
  })
})
