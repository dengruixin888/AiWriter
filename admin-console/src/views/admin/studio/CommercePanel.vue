<script setup lang="ts">
import { computed,onMounted,ref } from 'vue'
import { apiClient } from '@/api/client'
import { change,date,get,money,useAccess,type Row } from '@/api/admin/studio'
import { useStudio } from './useStudio'
const props=defineProps<{page:string}>()
const access=useAccess(),{busy,error,run}=useStudio()
const modelData=ref<Row>(),billData=ref<Row>(),query=ref(''),form=ref<Row>({}),reason=ref(''),selected=ref<Row>()
const isModels=computed(()=>props.page==='models')
const canPrice=computed(()=>access.can('models.price.request')),canRoute=computed(()=>access.can('models.routing.change'))
const canAdjust=computed(()=>access.can('billing.points.adjust'))
const canProducts=computed(()=>access.can('billing.products'))
async function loadData(){if(isModels.value)modelData.value=await get('/admin/studio/models')
  else{billData.value=await get('/admin/studio/billing',{q:query.value});if(!selected.value?.id)selected.value=billData.value?.balances?.[0]}}
async function load(){await run(loadData)}
onMounted(load)
function changePrice(row?:Row){form.value=row?{action:'MODEL_PRICE',model:row.model_key,input:row.input_price_per_million,output:row.output_price_per_million,inputPoints:row.input_points,outputPoints:row.output_points}:{action:'PLAN_PRICE',priceMinor:billData.value?.plan.price_minor,points:billData.value?.plan.monthly_points};reason.value=''}
async function sendChange(){if(!reason.value.trim()){error.value='请写明调整原因';return}await run(async()=>{await change(form.value.action,{...form.value,reason:reason.value.trim()});form.value={};reason.value='';await loadData()},'申请已提交，等待另一位复核人确认')}
async function adjustPoints(){if(!selected.value||!Number(form.value.points)||!reason.value.trim()){error.value='选择账号，填写非零积分和原因';return}await run(async()=>{await change('POINT_ADJUST',{target:selected.value!.id,points:Number(form.value.points),reason:reason.value.trim()});form.value={};reason.value='';await loadData()},'积分调整申请已提交，等待复核')}
async function route(channel:string){if(!window.confirm('确定把新请求切换到 '+channel+' 线路？'))return;await run(async()=>{await apiClient.put('/admin/studio/route/'+channel);await loadData()},'默认线路已切换')}
async function requestTopup(){const f=form.value;if(!reason.value.trim()){error.value='请写明调整原因';return}await run(async()=>{await change('TOPUP_PRICE',{productKey:f.productKey,name:f.name,points:Number(f.points),priceMinor:Number(f.priceMinor),enabled:true,reason:reason.value.trim()});form.value={};reason.value='';await loadData()},'充值包调整已提交，等待复核')}
</script>
<template>
  <p v-if="error" role="alert">{{error}}</p>
  <template v-if="isModels && modelData">
    <section><header><div><h2>平台模型与线路</h2><small>显示平台托管渠道状态，不展示渠道密钥。</small></div><span class="tag">积分计费 {{modelData.metered?'已开启':'未开启'}}</span></header>
      <div class="cards"><article v-for="c in modelData.channels" :key="c.channel" class="pad stack"><div class="bar"><strong>{{c.channel==='primary'?'主线路':'备用线路'}}</strong><span class="tag">{{c.configured?'已配置':'未配置'}}</span></div><p>{{c.model}}</p><small>当前路由 {{modelData.preferred===c.channel?'默认':'备用'}}</small><button v-if="canRoute" :disabled="!c.configured||busy||modelData.preferred===c.channel" @click="route(c.channel)">设为默认</button></article></div>
      <small class="pad">只有有效用量和完整价格的请求计入估算成本。积分扣费需开启计费并配置模型单价。</small>
    </section>
    <section><header><div><h2>模型用量</h2><small>最近 30 天数据</small></div></header>
      <table><thead><tr><th>模型</th><th>渠道</th><th>请求</th><th>成功</th><th>延迟 ms</th><th>估算成本</th><th>积分</th></tr></thead><tbody><tr v-for="r in modelData.stats" :key="r.model+r.channel"><td>{{r.model}}</td><td>{{r.channel}}</td><td>{{r.requests}}</td><td>{{r.successes}}</td><td>{{r.latency}}</td><td>{{r.cost==null?'—':Number(r.cost).toFixed(6)+' 元 · '+r.unpriced+' 次待计价'}}</td><td>{{r.points??'—'}}</td></tr></tbody></table><p v-if="!modelData.stats.length" class="empty">暂无平台请求记录</p>
    </section>
    <section><header><div><h2>单价与点数</h2><small>调价通过后只影响后续请求，历史记录保留当时价格版本。</small></div></header>
      <table><thead><tr><th>模型</th><th>输入 元 / 百万</th><th>输出 元 / 百万</th><th>输入积分 / 百万</th><th>输出积分 / 百万</th><th>修订</th><th></th></tr></thead><tbody><tr v-for="r in modelData.prices" :key="r.model_key"><td>{{r.display_name}}</td><td>{{r.input_price_per_million??'—'}}</td><td>{{r.output_price_per_million??'—'}}</td><td>{{r.input_points??'—'}}</td><td>{{r.output_points??'—'}}</td><td>{{r.revision}}</td><td><button v-if="canPrice" @click="changePrice(r)">申请调价</button></td></tr></tbody></table><p v-if="!modelData.prices.length" class="empty">暂未配置平台模型价格</p>
    </section>
    <section><header><h2>最近异常</h2></header><table><thead><tr><th>时间</th><th>模型</th><th>渠道</th><th>状态</th></tr></thead><tbody><tr v-for="r in modelData.errors" :key="r.id"><td>{{date(r.created_at)}}</td><td>{{r.model}}</td><td>{{r.channel}}</td><td>{{r.status}}</td></tr></tbody></table><p v-if="!modelData.errors.length" class="empty">暂无异常记录</p></section>
  </template>
  <template v-else-if="!isModels&&billData">
    <section><header><div><h2>支付管理</h2><small>配置渠道、查看支付订单并跟进退款。</small></div><RouterLink to="/admin/payment">打开支付管理</RouterLink></header></section>
    <section><header><div><h2>会员与积分</h2><small>人工积分和资金相关操作要由另一人复核。</small></div><form class="row" @submit.prevent="load"><input v-model="query" placeholder="邮箱或账号"><button>查找作者</button></form></header>
      <div class="pad grid2">
        <article class="pad stack"><h3>作者积分余额</h3><label>选择账号<select v-model="selected"><option v-for="u in billData.balances" :key="u.id" :value="u">{{u.email}} · {{u.balance}} 分</option></select></label><label>积分变更，正数增加，负数扣除<input type="number" v-model.number="form.points" min="-100000000" max="100000000"></label><label>原因<textarea v-model.trim="reason" maxlength="500"/></label><button v-if="canAdjust" class="primary" :disabled="busy||!Number(form.points)||!reason.trim()" @click="adjustPoints">提交复核申请</button><p v-else class="muted">当前账号没有积分调整权限</p></article>
        <article class="pad stack"><h3>SVIP 月度权益</h3><p>{{money(billData.plan.price_minor,billData.plan.currency)}} · 每月 {{billData.plan.monthly_points}} 积分</p><button v-if="canProducts" @click="changePrice()">申请调整月卡</button>
          <form v-if="canProducts" class="stack" @submit.prevent="requestTopup"><h3>充值包</h3><label>商品标识<input v-model.trim="form.productKey" pattern="[a-z0-9_-]{1,64}" required></label><label>名称<input v-model.trim="form.name" maxlength="120" required></label><label>积分<input v-model.number="form.points" type="number" min="1" max="100000000" required></label><label>价格，人民币分<input v-model.number="form.priceMinor" type="number" min="1" required></label><label>调整原因<textarea v-model.trim="reason" maxlength="500" required/></label><button class="primary" :disabled="busy">新增或调整充值包</button></form>
        </article>
      </div>
      <table><thead><tr><th>作者</th><th>邮箱</th><th>当前积分</th></tr></thead><tbody><tr v-for="u in billData.balances" :key="u.id"><td>{{u.display_name}}</td><td>{{u.email}}</td><td>{{u.balance}}</td></tr></tbody></table>
      <table><thead><tr><th>充值包</th><th>积分</th><th>价格</th><th>状态</th></tr></thead><tbody><tr v-for="p in billData.products" :key="p.id"><td>{{p.name}}</td><td>{{p.points}}</td><td>{{money(p.price_minor)}}</td><td>{{p.enabled?'上架':'下架'}}</td></tr></tbody></table>
    </section>
  </template>
  <div v-if="form.action==='MODEL_PRICE'||form.action==='PLAN_PRICE'" class="shade" @click.self="form={}"><form class="drawer" @submit.prevent="sendChange"><header><h2>{{form.action==='MODEL_PRICE'?'申请调整模型价格':'申请调整月卡'}}</h2><button type="button" @click="form={}">关闭</button></header><div class="stack">
    <template v-if="form.action==='MODEL_PRICE'"><strong>{{form.model}}</strong><div class="grid2"><label>输入价格 元 / 百万<input type="number" step="0.00000001" min="0" v-model.number="form.input" required></label><label>输出价格 元 / 百万<input type="number" step="0.00000001" min="0" v-model.number="form.output" required></label><label>输入积分 / 百万<input type="number" step="0.0001" min="0" v-model.number="form.inputPoints" required></label><label>输出积分 / 百万<input type="number" step="0.0001" min="0" v-model.number="form.outputPoints" required></label></div></template>
    <template v-else><label>售价，人民币分<input type="number" min="0" v-model.number="form.priceMinor" required></label><label>月赠积分<input type="number" min="0" v-model.number="form.points" required></label></template>
    <label>申请原因<textarea maxlength="500" v-model.trim="reason" required/></label><button class="primary" :disabled="busy">提交复核</button></div></form></div>
</template>
<style scoped>.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));padding:14px;gap:12px}.cards article{align-content:start}</style>
