<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { Stripe, StripeElements, StripePaymentElement } from '@stripe/stripe-js'
import QRCode from 'qrcode'
import { formatMinorAmount, isPaymentComplete, paymentMethodNames, paymentStatus, type WriterPaymentOrder } from '@/api/aiwriterPayment'

const props = defineProps<{ order: WriterPaymentOrder; busy?: boolean }>()
const emit = defineEmits<{ verify: []; cancel: [] }>()
const qrImage = ref(''), error = ref(''), sdkLoading = ref(false), submitting = ref(false), stripeReady = ref(false)
const stripeMount = ref<HTMLElement | null>(null)
let stripe: Stripe | null = null, elements: StripeElements | null = null, paymentElement: StripePaymentElement | null = null
let revision = 0, disposed = false
const complete = computed(() => isPaymentComplete(props.order))
const pending = computed(() => props.order.status === 'PENDING')
const safePayUrl = computed(() => { try { const url = new URL(props.order.pay_url || ''); return url.protocol === 'https:' ? url.href : '' } catch { return '' } })
function clearStripe() { paymentElement?.destroy(); paymentElement = null; stripe = null; elements = null; stripeReady.value = false }
watch([() => props.order.id, () => props.order.qr_code, () => props.order.client_secret, () => props.order.status], async () => {
  const current = ++revision
  clearStripe(); qrImage.value = ''; error.value = ''; sdkLoading.value = false
  if (props.order.qr_code && pending.value) {
    try { const image = await QRCode.toDataURL(props.order.qr_code, { width: 480, margin: 2 }); if (!disposed && current === revision) qrImage.value = image } catch { error.value = '二维码生成失败，请刷新订单' }
  }
  if (!pending.value || props.order.provider_key !== 'stripe' || !props.order.client_secret || !props.order.publishable_key) return
  sdkLoading.value = true
  try {
    const { loadStripe } = await import('@stripe/stripe-js/pure')
    const instance = await loadStripe(props.order.publishable_key)
    if (disposed || current !== revision) return
    if (!instance) throw new Error('Stripe 加载失败')
    stripe = instance
    elements = stripe.elements({ clientSecret: props.order.client_secret, appearance: { variables: { colorPrimary: '#b75b35', borderRadius: '6px' } } })
    sdkLoading.value = false
    await nextTick()
    if (disposed || current !== revision || !stripeMount.value) return
    paymentElement = elements.create('payment')
    paymentElement.on('ready', () => { if (!disposed && current === revision) stripeReady.value = true })
    paymentElement.mount(stripeMount.value)
  } catch (e: any) { if (current === revision) error.value = e?.message || '银行卡支付加载失败' } finally { if (current === revision) sdkLoading.value = false }
}, { immediate: true, flush: 'post' })
function resultUrl() { const url = new URL('/payment/result', window.location.origin); url.searchParams.set('order_id', props.order.id); return url.href }
async function confirmStripe() {
  if (!stripe || !elements || submitting.value || !stripeReady.value) return
  submitting.value = true; error.value = ''
  try {
    const result = await stripe.confirmPayment({ elements, confirmParams: { return_url: resultUrl() }, redirect: 'if_required' })
    if (disposed) return
    if (result.error) error.value = result.error.message || '支付未完成，请重试'
    else emit('verify')
  } catch (e: any) { if (!disposed) error.value = e?.message || '支付未完成，请重试' } finally { submitting.value = false }
}
async function openAirwallex() {
  if (submitting.value || !props.order.intent_id || !props.order.client_secret) return
  submitting.value = true; error.value = ''
  try {
    const sdk = await import('@airwallex/components-sdk')
    const instance = await sdk.init({ env: props.order.payment_env === 'prod' ? 'prod' : 'demo', enabledElements: ['payments'], locale: 'zh' })
    if (disposed) return
    if (!instance.payments) throw new Error('Airwallex 加载失败')
    const redirect = instance.payments.redirectToCheckout({ intent_id: props.order.intent_id, client_secret: props.order.client_secret, currency: props.order.currency, country_code: props.order.country_code || 'CN', successUrl: resultUrl() })
    if (typeof redirect === 'string') { const url = new URL(redirect); if (url.protocol !== 'https:') throw new Error('支付地址不可用'); window.location.assign(url.href) }
  } catch (e: any) { if (!disposed) error.value = e?.message || '收银台加载失败' } finally { submitting.value = false }
}
async function openWechat() {
  const bridge = (window as Window & { WeixinJSBridge?: { invoke(action: string, payload: Record<string, string>, callback: (result: { err_msg?: string }) => void): void } }).WeixinJSBridge
  if (!bridge || !props.order.jsapi) { error.value = '请在微信内打开此支付订单'; return }
  submitting.value = true; error.value = ''
  bridge.invoke('getBrandWCPayRequest', props.order.jsapi, result => {
    if (disposed) return
    submitting.value = false
    if (result.err_msg === 'get_brand_wcpay_request:ok') emit('verify')
    else error.value = result.err_msg === 'get_brand_wcpay_request:cancel' ? '已取消微信支付，可重新发起' : '微信支付未完成，请重试'
  })
}
onBeforeUnmount(() => { disposed = true; revision++; clearStripe() })
</script>
<template>
  <section class="payment-stack" aria-label="订单支付">
    <div class="payment-actions"><h2 :class="{ 'payment-success': complete }">{{ paymentStatus(order) }}</h2><strong class="payment-price">{{ formatMinorAmount(order.amount_minor, order.currency) }}</strong></div>
    <dl class="payment-details"><div><dt>订单号</dt><dd>{{ order.id }}</dd></div><div><dt>购买内容</dt><dd>{{ order.name }}</dd></div><div><dt>支付方式</dt><dd>{{ paymentMethodNames[order.payment_type] || order.payment_type }}</dd></div><div v-if="order.expires_at && pending"><dt>支付截止</dt><dd>{{ new Date(order.expires_at).toLocaleString('zh-CN') }}</dd></div></dl>
    <p v-if="complete" role="status">会员或积分权益已到账，可返回创作空间使用。</p>
    <p v-else-if="order.status === 'PAID'" role="status">已收到付款确认，权益状态以服务端处理结果为准。可以稍后刷新订单。</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="pending">
      <div v-if="qrImage" class="payment-code"><img :src="qrImage" alt="支付二维码"><p>请使用对应支付应用扫码，付款后可点击查单。</p></div>
      <a v-if="safePayUrl" :href="safePayUrl" target="_blank" rel="noopener noreferrer" class="btn btn-primary">打开支付收银台</a>
      <template v-if="order.provider_key === 'stripe' && order.client_secret"><p v-if="sdkLoading" role="status">正在加载 Stripe 支付</p><div ref="stripeMount"></div><button class="btn btn-primary" :disabled="!stripeReady || submitting" @click="confirmStripe">{{ submitting ? '正在确认支付' : '确认 Stripe 支付' }}</button></template>
      <button v-if="order.provider_key === 'airwallex' && order.intent_id && order.client_secret" class="btn btn-primary" :disabled="submitting" @click="openAirwallex">{{ submitting ? '正在打开收银台' : '打开 Airwallex 收银台' }}</button>
      <button v-if="order.jsapi" class="btn btn-primary" :disabled="submitting" @click="openWechat">{{ submitting ? '等待微信支付' : '在微信内支付' }}</button>
    </template>
    <div class="payment-actions"><button v-if="!['REFUNDED', 'CANCELLED', 'EXPIRED'].includes(order.status)" class="btn btn-secondary" :disabled="busy || submitting" @click="emit('verify')">查询支付结果</button><button v-if="pending" class="btn btn-secondary" :disabled="busy || submitting" @click="emit('cancel')">取消订单</button><RouterLink to="/orders" class="btn btn-secondary">查看我的订单</RouterLink></div>
  </section>
</template>
