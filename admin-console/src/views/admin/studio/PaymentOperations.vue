<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { change, useAccess } from '@/api/admin/studio'
import { writerAdminPaymentAPI, formatMinorAmount, paymentStatus, type WriterPaymentConfig, type WriterProvider, type WriterProviderInput, type PaymentOrderPage, type WriterPaymentOrder } from '@/api/aiwriterPayment'
import { PROVIDER_CONFIG_FIELDS, PROVIDER_SUPPORTED_TYPES } from '@/components/payment/providerConfig'
import { useConsoleModal } from '@/components/layout/useConsoleModal'
import { useStudio } from './useStudio'

const access = useAccess(), { busy, error, run } = useStudio()
const config = ref<WriterPaymentConfig>(), providers = ref<WriterProvider[]>([])
const orders = ref<PaymentOrderPage>({ items: [], total: 0, page: 1, page_size: 20 })
const query = ref(''), editing = ref(false), editingId = ref(''), storedSecrets = ref<string[]>([])
const drawerShade = ref<HTMLElement | null>(null), drawer = ref<HTMLElement | null>(null)
let previousFocus: HTMLElement | null = null
useConsoleModal(editing, [drawerShade])
const form = ref<WriterProviderInput>({ key: 'easypay', name: '', currency: 'CNY', methods: ['alipay', 'wxpay'], enabled: false, config: {} })
const canConfigure = computed(() => config.value?.adminsCanConfigure === true)
const canRefund = computed(() => access.can('billing.refund.request')), canRetry = computed(() => access.can('billing.products'))
const fields = computed(() => (PROVIDER_CONFIG_FIELDS[form.value.key] || []).filter(field => field.key !== 'currency'))
const methods = computed(() => PROVIDER_SUPPORTED_TYPES[form.value.key] || [])
const stableWebhook = computed(() => ['stripe', 'airwallex'].includes(form.value.key))
const copied = ref('')
const names: Record<string, string> = { easypay: '易支付', alipay: '支付宝官方', wxpay: '微信支付官方', stripe: 'Stripe', airwallex: 'Airwallex' }
const fieldNames: Record<string, string> = { pid: '商户 PID', pkey: '商户密钥', apiBase: '接口地址', cidAlipay: '支付宝渠道 ID', cidWxpay: '微信渠道 ID', appId: '应用 App ID', privateKey: '商户私钥 PEM', publicKey: '平台公钥 PEM', mchId: '商户号', apiV3Key: 'API V3 密钥', certSerial: '商户证书序列号', publicKeyId: '平台公钥 ID', secretKey: '服务端 Secret Key', publishableKey: '客户端 Publishable Key', webhookSecret: '回调验签密钥', clientId: 'Client ID', apiKey: 'API Key', countryCode: '国家或地区代码', currency: '支付币种', accountId: '关联账户 ID' }
async function loadOrders(page = orders.value.page) { orders.value = await writerAdminPaymentAPI.orders(page, query.value.trim()) }
async function loadData() {
  config.value = await writerAdminPaymentAPI.config()
  if (config.value.adminsCanConfigure) providers.value = await writerAdminPaymentAPI.providers()
  await loadOrders()
}
function edit(provider?: WriterProvider) {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  editingId.value = provider?.id || ''
  storedSecrets.value = provider?.secret_fields || []
  form.value = provider ? { key: provider.key, name: provider.name, currency: provider.currency, methods: [...provider.methods], enabled: provider.enabled, config: { ...provider.config } } : { key: 'easypay', name: '', currency: 'CNY', methods: ['alipay', 'wxpay'], enabled: false, config: {} }
  for (const field of fields.value) if (field.defaultValue && !form.value.config[field.key]) form.value.config[field.key] = field.defaultValue
  editing.value = true
}
watch(editing, async active => {
  await nextTick()
  if (active) drawer.value?.querySelector<HTMLInputElement>('input')?.focus()
  else if (previousFocus?.isConnected) previousFocus.focus()
})
function closeEditor() { if (!busy.value) editing.value = false }
function handleDrawerKey(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape') { event.preventDefault(); closeEditor(); return }
  if (event.key !== 'Tab' || !drawer.value) return
  const nodes = [...drawer.value.querySelectorAll<HTMLElement>('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href],[tabindex]')].filter(node => node.tabIndex >= 0 && !node.hidden)
  const first = nodes[0], last = nodes[nodes.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function refundState(order: WriterPaymentOrder) {
  if (order.refund_pending) return '待复核'
  if (order.refund_status === 'FAILED') return '渠道退款失败'
  if (order.refund_status === 'PENDING') return '退款处理中'
  if (order.refund_status === 'SUCCEEDED') return '已退款'
  return order.refund_requested_at ? '已复核，待执行' : '—'
}
function changeProviderType() { form.value.methods = [...methods.value]; form.value.config = Object.fromEntries(fields.value.filter(field => field.defaultValue).map(field => [field.key, field.defaultValue!])); storedSecrets.value = [] }
async function save() {
  if (!form.value.methods.length) { error.value = '至少选择一种支付方式'; return }
  await run(async () => {
    const input = { ...form.value, config: Object.fromEntries(Object.entries(form.value.config).filter(([key, value]) => value.trim() || !storedSecrets.value.includes(key))) }
    await writerAdminPaymentAPI.saveProvider(input, editingId.value || undefined)
    editing.value = false
    await loadData()
  }, '渠道配置已保存')
}
async function deleteProvider(provider: WriterProvider) {
  if (!window.confirm('停用渠道“' + provider.name + '”？已有订单仍可查询和处理。')) return
  await run(async () => { await writerAdminPaymentAPI.deleteProvider(provider.id); await loadData() }, '渠道已停用')
}
async function toggleEnabled() {
  const enabled = !config.value?.configured_enabled
  if (!window.confirm(enabled ? '保存支付配置为启用？是否对外开放仍由服务器环境开关控制。' : '关闭新支付订单？已有订单仍可查询和处理。')) return
  await run(async () => { await writerAdminPaymentAPI.setEnabled(enabled); await loadData() }, '支付开关已保存')
}
async function orderAction(order: WriterPaymentOrder, action: 'verify' | 'retry' | 'refund' | 'refund/query') {
  if (action === 'refund' && !window.confirm('确认执行已复核订单的整笔原路退款 ' + formatMinorAmount(order.amount_minor, order.currency) + '？')) return
  await run(async () => { await writerAdminPaymentAPI.act(order.id, action); await loadOrders() }, action === 'refund' ? '退款已提交，请跟进渠道结果' : '订单状态已更新')
}
async function requestRefund(order: WriterPaymentOrder) {
  if (!window.confirm('申请整笔原路退款 ' + formatMinorAmount(order.amount_minor, order.currency) + '？申请需要另一人复核。')) return
  await run(async () => { await change('REFUND_REQUEST', { target: order.id, reason: '管理员申请整笔原路退款' }); await loadOrders() }, '退款申请已提交，等待复核')
}
async function copyWebhook(provider: WriterProvider) {
  if (!provider.webhook_url) return
  try { await navigator.clipboard.writeText(provider.webhook_url); copied.value = provider.id } catch { error.value = '复制失败，请选中回调地址后复制' }
}
onMounted(() => void run(loadData))
</script>
<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <section aria-label="支付渠道管理"><header><div><h2>支付渠道</h2><small>渠道密钥由服务端加密保存，已保存的密钥不会返回页面。</small></div><button v-if="canConfigure" :disabled="busy" @click="edit()">新增渠道</button></header>
    <div v-if="config" class="pad stack"><div class="row"><span class="tag">用户下单 {{ config.enabled ? '已开放' : '已关闭' }}</span><span class="tag">服务器开关 {{ config.environment_enabled ? '已开启' : '已关闭' }}</span><span class="tag">支付配置 {{ config.configured_enabled ? '已启用' : '未启用' }}</span><button v-if="canConfigure" :disabled="busy" @click="toggleEnabled">{{ config.configured_enabled ? '关闭支付配置' : '启用支付配置' }}</button></div><p v-if="!config.environment_enabled">服务器付费开关关闭，保存渠道后用户仍无法创建支付订单。</p><p v-if="!canConfigure">当前账号可以查看订单，渠道配置仅限所有者管理员。</p></div>
    <table v-if="canConfigure"><thead><tr><th>渠道</th><th>类型</th><th>币种</th><th>支付方式</th><th>状态</th><th>回调地址</th><th>操作</th></tr></thead><tbody><tr v-for="provider in providers" :key="provider.id"><td>{{ provider.name }}</td><td>{{ names[provider.key] || provider.key }}</td><td>{{ provider.currency }}</td><td>{{ provider.methods.join(' / ') }}</td><td>{{ provider.enabled ? '已启用' : '已停用' }}</td><td><input v-if="provider.webhook_url" :value="provider.webhook_url" :aria-label="provider.name + '回调地址'" readonly><button v-if="provider.webhook_url" @click="copyWebhook(provider)">{{ copied === provider.id ? '已复制' : '复制回调地址' }}</button></td><td><div class="row"><button :disabled="busy" @click="edit(provider)">编辑渠道</button><button :disabled="busy" @click="deleteProvider(provider)">停用渠道</button></div></td></tr></tbody></table><p v-if="canConfigure && !providers.length" class="empty">尚未配置支付渠道</p>
  </section>
  <section aria-label="支付订单管理"><header><div><h2>支付订单</h2><small>付款确认后继续跟进权益发放，退款执行前须完成复核。</small></div><form class="row" @submit.prevent="run(() => loadOrders(1))"><input v-model="query" aria-label="查询支付订单" placeholder="完整订单号"><button :disabled="busy">查找订单</button></form></header>
    <table><thead><tr><th>作者</th><th>订单</th><th>内容</th><th>金额</th><th>状态</th><th>退款</th><th>操作</th></tr></thead><tbody><tr v-for="order in orders.items" :key="order.id"><td>{{ order.email || order.user_id?.slice(0, 12) || '—' }}</td><td :title="order.id">{{ order.id.slice(0, 12) }}</td><td>{{ order.name }}</td><td>{{ formatMinorAmount(order.amount_minor, order.currency) }}</td><td>{{ paymentStatus(order) }}</td><td>{{ refundState(order) }}</td><td><div class="row"><button :disabled="busy" @click="orderAction(order, 'verify')">主动查单</button><button v-if="canRetry && order.status === 'PAID' && order.fulfillment_status === 'FAILED'" :disabled="busy" @click="orderAction(order, 'retry')">重试发放</button><button v-if="canRefund && order.status === 'PAID' && !order.refund_pending && !order.refund_requested_at && (!order.refund_status || order.refund_status === 'NONE')" :disabled="busy" @click="requestRefund(order)">申请退款</button><button v-if="canRefund && order.status === 'PAID' && !order.refund_pending && order.refund_requested_at && (!order.refund_status || order.refund_status === 'NONE')" :disabled="busy" @click="orderAction(order, 'refund')">执行已复核退款</button><button v-if="canRefund && ['PENDING', 'FAILED'].includes(order.refund_status || '')" :disabled="busy" @click="orderAction(order, 'refund/query')">查询退款</button></div></td></tr></tbody></table><p v-if="!orders.items.length" class="empty">暂无支付订单</p>
    <footer v-if="orders.total" class="bar pad"><button :disabled="busy || orders.page <= 1" @click="run(() => loadOrders(orders.page - 1))">上一页</button><small>第 {{ orders.page }} 页 · 共 {{ orders.total }} 笔</small><button :disabled="busy || orders.page * orders.page_size >= orders.total" @click="run(() => loadOrders(orders.page + 1))">下一页</button></footer>
  </section>
  <div v-if="editing" ref="drawerShade" class="shade" @click.self="closeEditor"><form ref="drawer" class="drawer" role="dialog" aria-modal="true" aria-label="支付渠道配置" @keydown.stop="handleDrawerKey" @submit.prevent="save"><header><h2>{{ editingId ? '编辑支付渠道' : '新增支付渠道' }}</h2><button type="button" :disabled="busy" @click="closeEditor">关闭</button></header><div class="stack"><label>名称<input v-model.trim="form.name" maxlength="100" required></label><label>渠道类型<select v-model="form.key" :disabled="!!editingId" @change="changeProviderType"><option v-for="(name, key) in names" :key="key" :value="key">{{ name }}</option></select></label><label>结算币种<select v-model="form.currency"><option v-for="currency in ['CNY', 'USD', 'HKD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY']" :key="currency">{{ currency }}</option></select></label><fieldset><legend>支付方式</legend><label v-for="m in methods" :key="m" class="row"><input v-model="form.methods" type="checkbox" :value="m">{{ m }}</label></fieldset><label class="row"><input v-model="form.enabled" type="checkbox">启用此渠道</label><label v-for="field in fields" :key="field.key">{{ fieldNames[field.key] || field.label || field.key }}<textarea v-if="['privateKey', 'publicKey'].includes(field.key)" v-model="form.config[field.key]" :placeholder="storedSecrets.includes(field.key) ? '已配置，留空保留原值' : '粘贴 PEM 内容'" autocomplete="off" spellcheck="false"/><input v-else v-model="form.config[field.key]" :type="field.sensitive ? 'password' : 'text'" :placeholder="storedSecrets.includes(field.key) ? '已配置，留空保留原值' : field.defaultValue || ''" autocomplete="off" spellcheck="false"></label><p>留空的已配置密钥会保留原值。</p><p v-if="stableWebhook">此渠道使用固定回调地址。在商户后台配置一次即可，更新渠道配置后无需更换地址。</p><p v-else>此渠道使用版本回调地址。保存后请复制新的回调地址到商户后台，已有订单继续使用原版本。</p><p v-if="error" role="alert">{{ error }}</p><button class="primary" :disabled="busy">保存渠道</button></div></form></div>
</template>
