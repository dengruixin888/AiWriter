<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {get,post,useAccess,metrics,scopes,type Row} from '@/api/admin/studio'
import {useStudio} from './useStudio'
const {busy,error,run}=useStudio(), access=useAccess()
const roles=ref<Row[]>([]),members=ref<Row[]>([]),q=ref(''),draft=ref<Row>(),reason=ref('')
const grants=ref<string[]>([]),indicators=ref<string[]>([]),reviews=ref<string[]>([])
const root='/admin/access/'
async function search(){members.value=await get(root+'members',{q:q.value})}
onMounted(()=>run(async()=>{roles.value=await get(root+'roles');await search()}))
function edit(role?:Row,person?:Row){
  draft.value=person?{userId:person.id,email:person.email,roleId:person.roleId||''}:{roleId:role?.id,roleKey:role?.roleKey||'',name:role?.name||''}
  grants.value=(role?.permissions||[]).filter((p:Row)=>p.permissionKey!=='approvals.review').map((p:Row)=>p.permissionKey)
  reviews.value=(role?.permissions||[]).filter((p:Row)=>p.permissionKey==='approvals.review').map((p:Row)=>p.scopeKey)
  indicators.value=(role?.metrics||[]).map((p:Row)=>p.metricKey)
  reason.value=''
}
function submit(){
  const d=draft.value!
  const permissions=access.data!.catalog.filter(p=>grants.value.includes(p.key)).map(p=>({permissionKey:p.key,scopeKey:p.scope}))
  for(const scopeKey of reviews.value)permissions.push({permissionKey:'approvals.review',scopeKey})
  const data=d.userId?{userId:d.userId,roleId:d.roleId||null}:{...d,permissions,metrics:indicators.value.map(metricKey=>({metricKey,scopeKey:['members','revenue'].includes(metricKey)?'membership':'ai_service'}))}
  run(async()=>{await post(root+(d.userId?'assignment':'role')+'-requests',{...data,reason:reason.value});draft.value=undefined},'已提交，等待另一位复核人确认')
}
</script>
<template>
  <p v-if="error" role="alert">{{error}}</p>
  <section>
    <header><div><h2>自定义角色</h2><small>同一角色可跨业务线兼岗。变更需另一位有权限的人员复核。</small></div><button class="primary" @click="edit()">新建角色</button></header>
    <table><thead><tr><th>角色</th><th>人员</th><th>操作授权</th><th>经营指标</th><th></th></tr></thead>
      <tbody><tr v-for="r in roles" :key="r.id"><td>{{r.name}}<small>{{r.roleKey}}</small></td><td>{{r.members.length}} 人</td><td>{{r.permissions.length}} 项</td><td>{{r.metrics.map((m:Row)=>metrics[m.metricKey]).join('、')||'—'}}</td><td><button @click="edit(r)">编辑权限</button></td></tr></tbody>
    </table><p v-if="!roles.length" class="empty">暂无自定义角色</p>
  </section>
  <section>
    <header><h2>人员授权</h2><form class="row" @submit.prevent="run(search)"><input v-model="q" placeholder="姓名或邮箱"><button>查询</button></form></header>
    <table><thead><tr><th>成员</th><th>邮箱</th><th>当前角色</th><th></th></tr></thead><tbody>
      <tr v-for="m in members" :key="m.id"><td>{{m.displayName}}</td><td>{{m.email}}</td><td>{{m.adminRoleName||(m.accountRole==='ADMIN'?'主管理员':'普通用户')}}</td><td><button @click="edit(undefined,m)">调整角色</button></td></tr>
    </tbody></table>
  </section>
  <div class="shade" v-if="draft" @click.self="draft=undefined">
    <form class="drawer" @submit.prevent="submit">
      <header><h2>{{draft.userId?'调整人员授权':'编辑角色'}}</h2><button type="button" @click="draft=undefined">关闭</button></header>
      <div class="stack">
        <template v-if="draft.userId">
          <strong>{{draft.email}}</strong><label>复核后生效的角色<select v-model="draft.roleId"><option value="">普通用户 · 移除后台权限</option><option v-for="r in roles" :key="r.id" :value="r.id">{{r.name}}</option></select></label>
        </template>
        <template v-else>
          <div class="grid2"><label>角色名称<input v-model.trim="draft.name" required maxlength="120"></label><label>标识 · 小写字母开头<input v-model="draft.roleKey" required pattern="[a-z][a-z0-9_]{1,63}"></label></div>
          <div v-for="s in Object.keys(scopes).filter(k=>k!=='*')" :key="s" class="stack">
            <h3>{{scopes[s]}}</h3><div class="grid2">
              <label v-for="p in access.data?.catalog.filter(item=>item.scope===s&&item.key!=='approvals.review')" :key="p.key"><input type="checkbox" v-model="grants" :value="p.key">{{p.label}}</label>
            </div>
          </div>
          <h3>复核范围</h3><div class="row"><label v-for="s in ['*','team','membership','ai_service','support','community']" :key="s"><input type="checkbox" v-model="reviews" :value="s">{{scopes[s]}}</label></div>
          <h3>经营指标</h3><div class="grid2"><label v-for="(label,k) in metrics" :key="k"><input type="checkbox" v-model="indicators" :value="k">{{label}} · {{['members','revenue'].includes(k)?'会员':'AI 服务'}}</label></div>
        </template>
        <label>变更原因<textarea required maxlength="500" v-model.trim="reason"/></label>
        <button class="primary" :disabled="busy||!reason">提交复核</button>
      </div>
    </form>
  </div>
</template>
