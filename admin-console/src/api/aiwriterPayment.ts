import { apiClient } from './client'

export interface PaymentProviderSummary { id: string; key: string; name: string; currency: string; methods: string[] }
export interface PaymentPlan { id: string; plan_key: string; name: string; price_minor: number; currency: string; monthly_points: number; days: number }
export interface PointProduct { id: string; product_key: string; name: string; price_minor: number; currency: string; points: number }
export interface WriterPaymentConfig {
  enabled: boolean
  environment_enabled: boolean
  configured: boolean
  configured_enabled?: boolean
  adminsCanConfigure?: boolean
  providers: PaymentProviderSummary[]
  plans: PaymentPlan[]
  products: PointProduct[]
}
export interface WriterPaymentOrder {
  id: string
  order_id: string
  order_type: 'subscription' | 'topup'
  name: string
  email?: string
  user_id?: string
  plan_key?: string
  product_key?: string
  provider_id: string
  provider_key: string
  payment_type: string
  amount_minor: number
  currency: string
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED'
  fulfillment_status: 'PENDING' | 'COMPLETED' | 'FAILED'
  pay_url?: string
  qr_code?: string
  client_secret?: string
  intent_id?: string
  publishable_key?: string
  payment_env?: string
  country_code?: string
  jsapi?: Record<string, string>
  created_at?: string
  expires_at?: string
  refund_status?: string
  refund_pending?: boolean
  refund_requested_at?: string
}
export interface WriterProvider extends PaymentProviderSummary { enabled: boolean; config: Record<string, string>; secret_fields: string[]; webhook_url?: string }
export interface WriterProviderInput { key: string; name: string; currency: string; methods: string[]; enabled: boolean; config: Record<string, string> }
export interface PaymentOrderPage { items: WriterPaymentOrder[]; total: number; page: number; page_size: number }
export type NewPaymentOrder = ({ plan_key: string; product_key?: never } | { product_key: string; plan_key?: never }) & { provider_id: string; method: string; mobile?: boolean; open_id?: string }

const segment = (id: string) => encodeURIComponent(id)
export const writerPaymentAPI = {
  async config() { return (await apiClient.get<WriterPaymentConfig>('/payment/config')).data },
  async create(input: NewPaymentOrder, retryKey: string) { return (await apiClient.post<WriterPaymentOrder>('/payment/orders', input, { headers: { 'Idempotency-Key': retryKey } })).data },
  async orders(page = 1) { return (await apiClient.get<PaymentOrderPage>('/payment/orders/my', { params: { page, page_size: 20 } })).data },
  async order(id: string) { return (await apiClient.get<WriterPaymentOrder>('/payment/orders/' + segment(id))).data },
  async verify(id: string) { return (await apiClient.post<WriterPaymentOrder>('/payment/orders/' + segment(id) + '/verify')).data },
  async cancel(id: string) { await apiClient.post('/payment/orders/' + segment(id) + '/cancel') },
}
export const writerAdminPaymentAPI = {
  async config() { return (await apiClient.get<WriterPaymentConfig>('/admin/payment/config')).data },
  async setEnabled(enabled: boolean) { await apiClient.put('/admin/payment/config', { enabled }) },
  async providers() { return (await apiClient.get<WriterProvider[]>('/admin/payment/providers')).data },
  async saveProvider(input: WriterProviderInput, id?: string) {
    return (id ? await apiClient.put<WriterProvider>('/admin/payment/providers/' + segment(id), input) : await apiClient.post<WriterProvider>('/admin/payment/providers', input)).data
  },
  async deleteProvider(id: string) { await apiClient.delete('/admin/payment/providers/' + segment(id)) },
  async orders(page = 1, q = '') {
    if (q.trim()) {
      const order = (await apiClient.get<WriterPaymentOrder>('/admin/payment/orders/' + segment(q.trim()))).data
      return { items: [order], total: 1, page: 1, page_size: 20 }
    }
    return (await apiClient.get<PaymentOrderPage>('/admin/payment/orders', { params: { page, page_size: 20 } })).data
  },
  async act(id: string, action: 'verify' | 'retry' | 'refund' | 'refund/query') { return (await apiClient.post<WriterPaymentOrder>('/admin/payment/orders/' + segment(id) + '/' + action)).data },
}

export const paymentMethodNames: Record<string, string> = { alipay: '支付宝', wxpay: '微信支付', card: '银行卡', link: 'Link', stripe: 'Stripe', airwallex: 'Airwallex' }
export function isPaymentComplete(order: WriterPaymentOrder) { return order.status === 'PAID' && order.fulfillment_status === 'COMPLETED' && !['PENDING', 'SUCCEEDED'].includes(order.refund_status || '') }
export function paymentStatus(order: WriterPaymentOrder) {
  if (order.status === 'REFUNDED') return '已退款'
  if (order.refund_status === 'SUCCEEDED') return '已退款'
  if (order.refund_status === 'PENDING') return '退款处理中'
  if (order.status === 'PAID') return order.fulfillment_status === 'COMPLETED' ? '已到账' : order.fulfillment_status === 'FAILED' ? '已付款，权益发放待重试' : '已付款，正在发放权益'
  return ({ PENDING: '待付款', FAILED: '支付失败', CANCELLED: '已取消', EXPIRED: '已过期' } as Record<string, string>)[order.status] || order.status
}
export function formatMinorAmount(minor: number, currency = 'CNY') {
  const digits = new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(minor / 10 ** digits)
}
