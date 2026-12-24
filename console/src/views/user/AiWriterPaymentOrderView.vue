<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import ConsolePageHeading from '@/components/layout/ConsolePageHeading.vue'
import AiWriterCheckout from '@/components/payment/AiWriterCheckout.vue'
import { writerPaymentAPI, isPaymentComplete, type WriterPaymentOrder } from '@/api/aiwriterPayment'
import './writerPayment.css'

const route = useRoute()
const order = ref<WriterPaymentOrder>(), error = ref(''), busy = ref(false), loading = ref(true)
let disposed = false, timer: ReturnType<typeof setTimeout> | undefined
const orderId = computed(() => String(route.query.order_id || ''))
function schedule() {
  if (timer) clearTimeout(timer)
  if (!disposed && order.value && !isPaymentComplete(order.value) && ['PENDING', 'PAID'].includes(order.value.status)) timer = setTimeout(() => void load(false), 5000)
}
async function load(visible = true) {
  const id = orderId.value
  if (!id) { loading.value = false; error.value = '缺少订单号，请从订单列表打开'; return }
  if (visible) loading.value = true
  try { const result = await writerPaymentAPI.order(id); if (!disposed && id === orderId.value) { order.value = result; error.value = '' } } catch (e: any) { if (!disposed && id === orderId.value) error.value = e?.message || '订单加载失败' } finally { if (!disposed && id === orderId.value) { loading.value = false; schedule() } }
}
async function verify() {
  if (!order.value || busy.value) return
  busy.value = true; error.value = ''
  try { const result = await writerPaymentAPI.verify(order.value.id); if (!disposed) order.value = result } catch (e: any) { error.value = e?.message || '查询失败，请稍后重试' } finally { busy.value = false; schedule() }
}
async function cancel() {
  if (!order.value || busy.value || !window.confirm('确认取消这笔待支付订单？')) return
  busy.value = true; error.value = ''
  try { await writerPaymentAPI.cancel(order.value.id); await load(false) } catch (e: any) { error.value = e?.message || '取消失败，请刷新订单' } finally { busy.value = false }
}
watch(orderId, () => { order.value = undefined; if (timer) clearTimeout(timer); void load() }, { immediate: true })
onBeforeUnmount(() => { disposed = true; if (timer) clearTimeout(timer) })
</script>
<template><AppLayout><div class="writer-payment"><ConsolePageHeading title="支付订单" eyebrow="MEMBERSHIP / CHECKOUT" description="付款结果与权益到账均以订单记录为准。"/><p v-if="error" role="alert">{{ error }}</p><section v-if="loading" role="status">正在读取订单</section><AiWriterCheckout v-else-if="order" :order="order" :busy="busy" @verify="verify" @cancel="cancel"/><button v-else class="btn btn-secondary" @click="load()">重新加载</button></div></AppLayout></template>
