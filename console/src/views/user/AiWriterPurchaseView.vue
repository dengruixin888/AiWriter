<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ConsolePageHeading from '@/components/layout/ConsolePageHeading.vue'
import { writerPaymentAPI, formatMinorAmount, paymentMethodNames, type WriterPaymentConfig, type NewPaymentOrder } from '@/api/aiwriterPayment'
import './writerPayment.css'

const router = useRouter()
const config = ref<WriterPaymentConfig>()
const loading = ref(true), busy = ref(false), error = ref('')
const providerId = ref(''), method = ref(''), selection = ref<{ kind: 'subscription' | 'topup'; key: string; name: string; currency: string; price: number }>()
const retryKey = ref('')
const providers = computed(() => (config.value?.providers || []).filter(p => !selection.value || p.currency === selection.value.currency))
const provider = computed(() => providers.value.find(p => p.id === providerId.value))
function newAttempt() { retryKey.value = crypto.randomUUID() }
function defaultMethod() { return provider.value?.key === 'stripe' && provider.value.methods.includes('card') ? 'card' : provider.value?.methods[0] || '' }
function choose(kind: 'subscription' | 'topup', key: string, name: string, currency: string, price: number) {
  selection.value = { kind, key, name, currency, price }
  providerId.value = providers.value[0]?.id || ''
  method.value = defaultMethod()
  newAttempt()
  error.value = ''
}
function selectProvider() { method.value = defaultMethod(); newAttempt() }
async function load() {
  loading.value = true; error.value = ''
  try { config.value = await writerPaymentAPI.config() } catch (e: any) { error.value = e?.message || '购买信息加载失败' } finally { loading.value = false }
}
async function purchase() {
  if (busy.value || !config.value?.enabled || !selection.value || !provider.value || !method.value) return
  busy.value = true; error.value = ''
  try {
    const item = selection.value
    const input: NewPaymentOrder = { ...(item.kind === 'subscription' ? { plan_key: item.key } : { product_key: item.key }), provider_id: providerId.value, method: method.value, mobile: window.matchMedia('(max-width: 767px)').matches }
    const order = await writerPaymentAPI.create(input, retryKey.value)
    await router.push({ path: '/payment/qrcode', query: { order_id: order.id } })
  } catch (e: any) { error.value = e?.message || '创建订单失败，请重试' } finally { busy.value = false }
}
onMounted(load)
</script>
<template>
  <AppLayout><div class="writer-payment">
    <ConsolePageHeading title="会员与积分" eyebrow="MEMBERSHIP / PURCHASE" description="选择 SVIP 会员或积分充值包，查看每份权益的有效期与到账积分。"><RouterLink to="/orders" class="btn btn-secondary">我的订单</RouterLink></ConsolePageHeading>
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-if="loading" role="status">正在读取购买信息</section>
    <template v-else-if="config">
      <p v-if="!config.enabled" class="payment-notice">付费功能暂未开放，当前无法创建支付订单。</p>
      <div v-if="config.plans.length" class="payment-stack"><h2>SVIP 会员</h2><div class="payment-grid"><article v-for="plan in config.plans" :key="plan.id"><h3>{{ plan.name }}</h3><strong class="payment-price">{{ formatMinorAmount(plan.price_minor, plan.currency) }}</strong><p>{{ plan.days }} 天会员权益 · 每月 {{ plan.monthly_points.toLocaleString() }} 积分</p><button class="btn btn-primary" :disabled="!config.enabled" @click="choose('subscription', plan.plan_key, plan.name, plan.currency, plan.price_minor)">选择会员</button></article></div></div>
      <div v-if="config.products.length" class="payment-stack"><h2>积分充值包</h2><div class="payment-grid"><article v-for="product in config.products" :key="product.id"><h3>{{ product.name }}</h3><strong class="payment-price">{{ formatMinorAmount(product.price_minor, product.currency) }}</strong><p>到账 {{ product.points.toLocaleString() }} 积分</p><button class="btn btn-secondary" :disabled="!config.enabled" @click="choose('topup', product.product_key, product.name, product.currency, product.price_minor)">选择充值包</button></article></div></div>
      <section v-if="!config.plans.length && !config.products.length" class="payment-empty"><h2>暂无可购买的权益</h2><p>会员与积分商品开放后会显示在这里。</p></section>
      <section v-if="selection" class="payment-stack" aria-label="确认购买"><h2>确认购买</h2><p>{{ selection.name }} · {{ formatMinorAmount(selection.price, selection.currency) }}</p><label>支付渠道<select v-model="providerId" @change="selectProvider"><option v-for="p in providers" :key="p.id" :value="p.id">{{ p.name }}</option></select></label><label>支付方式<select v-model="method" @change="newAttempt"><option v-for="m in provider?.methods || []" :key="m" :value="m">{{ paymentMethodNames[m] || m }}</option></select></label><p v-if="!providers.length">该币种暂无可用支付渠道。</p><div class="payment-actions"><button class="btn btn-primary" :disabled="busy || !config.enabled || !provider || !method" @click="purchase">{{ busy ? '正在创建订单' : '创建支付订单' }}</button><button class="btn btn-secondary" :disabled="busy" @click="selection = undefined">取消选择</button></div></section>
    </template>
    <button v-else class="btn btn-secondary" @click="load">重新加载</button>
  </div></AppLayout>
</template>
