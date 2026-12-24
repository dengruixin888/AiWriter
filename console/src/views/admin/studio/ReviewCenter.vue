<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { actions, date, get, labels, metrics, post, scopes, useAccess, type Row } from '@/api/admin/studio'
import { useStudio } from './useStudio'

const {busy,error,run}=useStudio()
const access = useAccess()
const canReview = computed(() => access.can('approvals.review'))
const rows=ref<Row[]>([]),status=ref('PENDING'),mine=ref(!canReview.value),note=ref<Record<string,string>>({})
async function load() {
  rows.value = []
  rows.value = await get('/admin/access/approvals', { status: status.value, mine: mine.value })
}
onMounted(() => run(load))
function canDecide(row: Row) {
  return canReview.value && !mine.value && row.status === 'PENDING' && row.requestedBy !== access.data?.userId
}
function permission(key: string) {
  return access.data?.catalog.find(p => p.key === key)?.label || key
}
function summary(row:Row){
  const p=row.payload||{}
  if(row.actionType==='ROLE_SAVE')return `${p.name} · ${(p.permissions||[]).length} 权限 · ${(p.metrics||[]).length} 指标`
  if(row.actionType==='ROLE_ASSIGN')return `${p.account||p.userId} → ${p.name||'移除后台权限'}`
  if(['SUPPORT_COMPENSATE','POINT_ADJUST'].includes(row.actionType))return `${p.account} · ${p.points} 积分`
  if(row.actionType==='REFUND_REQUEST')return `${p.account} · ${(Number(p.amount_minor||0)/100).toFixed(2)} ${p.currency} · 原路退款`
  if(row.actionType==='MODEL_PRICE')return `${p.model} · 每百万输入 ${p.input} 元 / ${p.inputPoints} 积分 · 每百万输出 ${p.output} 元 / ${p.outputPoints} 积分`
  if(row.actionType==='COMMUNITY_RECOMMEND')return `${p.title} · ${p.kind} · v${p.version}`
  if(row.actionType==='PLAN_PRICE')return `月度权益 · ${(p.priceMinor/100).toFixed(2)} 元 · ${p.points} 积分`
  if(row.actionType==='TOPUP_PRICE')return `${p.name} · ${(p.priceMinor/100).toFixed(2)} 元 · ${p.points} 积分`
  return JSON.stringify(p)
}
async function decide(row:Row,decision:string){
  if(!canDecide(row))return
  if(decision==='REJECT'&&!note.value[row.id]?.trim()){error.value='驳回申请需要填写原因';return}
  await run(async()=>{await post(`/admin/access/approvals/${row.id}/decision`,{decision,note:note.value[row.id]||''});await load()},decision==='APPROVE'?'已通过申请':'已驳回申请')
}
</script>
<template>
  <section><header><div><h2>申请复核</h2><small>申请人不能复核自己的申请。退款获批后等待支付渠道确认。</small></div><div class="row">
    <button v-for="s in ['PENDING','APPROVED','REJECTED','ALL']" :key="s" :disabled="busy" :class="{active:status===s}" @click="status=s;run(load)">{{s==='ALL'?'全部':labels[s]}}</button>
    <button v-if="canReview" :disabled="busy" :class="{active:!mine}" @click="mine=false;run(load)">复核队列</button>
    <button :disabled="busy" :class="{active:mine}" @click="mine=true;run(load)">我的申请</button>
  </div></header>
    <p v-if="error" role="alert">{{error}}</p>
    <div class="stack pad">
      <article v-for="r in rows" :key="r.id" class="pad stack">
        <div class="bar"><div><strong>{{actions[r.actionType]||r.actionType}}</strong><span class="tag">{{labels[r.status]||r.status}}</span></div><small>{{date(r.createdAt)}}</small></div>
        <p>{{summary(r)}}</p><p class="muted">申请人 {{r.requesterName}} · {{r.requesterEmail}}</p><p>原因 · {{r.reason}}</p>
        <div v-if="r.actionType==='ROLE_SAVE'" class="row">
          <span v-for="p in r.payload.permissions" :key="p.permissionKey+'-'+p.scopeKey" class="tag">{{permission(p.permissionKey)}} · {{scopes[p.scopeKey] || p.scopeKey}}</span>
          <span v-for="m in r.payload.metrics" :key="m.metricKey+'-'+m.scopeKey" class="tag">{{metrics[m.metricKey] || m.metricKey}} · {{scopes[m.scopeKey] || m.scopeKey}}</span>
        </div>
        <small v-if="r.actionType==='REFUND_REQUEST'">订单号 {{r.targetId}}</small>
        <small v-if="r.actionType==='SUPPORT_COMPENSATE'">工单号 {{r.targetId}}</small>
        <small v-if="r.status!=='PENDING'">复核人 {{r.reviewerName||'—'}} · {{r.reviewNote||'—'}} · {{date(r.reviewedAt)}}</small>
        <template v-if="canDecide(r)">
          <small v-if="r.actionType==='REFUND_REQUEST'" role="note">通过后记录待渠道退款。只有支付渠道发来成功通知，订单和会员权益才会更新。</small>
          <label>复核说明<textarea v-model="note[r.id]" maxlength="500" placeholder="驳回时必填"/></label>
          <div class="row"><button class="primary" :disabled="busy" @click="decide(r,'APPROVE')">通过</button><button :disabled="busy||!note[r.id]?.trim()" @click="decide(r,'REJECT')">驳回</button></div>
        </template>
      </article>
    </div>
    <p v-if="!rows.length && !error" class="empty">{{busy?'正在加载…':'暂无相关申请'}}</p>
  </section>
</template>
