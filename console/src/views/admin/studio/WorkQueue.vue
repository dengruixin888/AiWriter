<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { apiClient } from '@/api/client'
import { date,get,labels,post,useAccess,type Row } from '@/api/admin/studio'
import { useStudio } from './useStudio'
import AssigneeSelect from './AssigneeSelect.vue'
import TrendsPanel from './TrendsPanel.vue'
import Icon from '@/components/icons/Icon.vue'
const props=defineProps<{page:string}>()
const access=useAccess(),{busy,error,run}=useStudio()
const tasks=ref<Row[]>([]),tickets=ref<Row[]>([]),reports=ref<Row[]>([]),posts=ref<Row[]>([])
const detail=ref<Row>(),detailKind=ref(''),reply=ref(''),points=ref(0),reason=ref('')
const isRoot=computed(()=>props.page==='ops'),showSupport=computed(()=>props.page==='support'||isRoot.value)
const showReports=computed(()=>props.page==='reports'||isRoot.value)
const canTasks=computed(()=>access.can('tasks.view')),canSupport=computed(()=>access.can('support.view'))
const canReports=computed(()=>access.can('community.moderate')),canAssignSupport=computed(()=>access.can('support.assign'))
const canAssignReports=computed(()=>access.can('community.assign')),canAssignTasks=computed(()=>access.can('tasks.assign'))
const canRecommend=computed(()=>access.can('community.recommend'))
const supportPending = computed(() => tickets.value.filter(row => row.status === 'OPEN').length)
const taskPending = computed(() => tasks.value.filter(row => ['QUEUED', 'RUNNING'].includes(row.status)).length)
const reportPending = computed(() => reports.value.filter(row => !row.decision).length)
const shortcuts = computed(() => ([
  { path: 'users', title: '用户管理', description: '查看作者与账号', permission: 'users.view', icon: 'users' },
  { path: 'models', title: 'AI 服务', description: '模型线路与调用', permission: 'models.view', icon: 'cpu' },
  { path: 'plugins', title: '技能分发', description: '管理写作技能', permission: 'skills.view', icon: 'sparkles' },
  { path: 'team', title: '团队与权限', description: '管理成员与角色', permission: 'roles.manage', icon: 'shield' }
] as const).filter(item => access.can(item.permission)))

type Scope = 'support' | 'community' | 'ai_service'
const staff = ref<Partial<Record<Scope, Row[]>>>({})
const owned = computed(() => !!detail.value?.assignee && detail.value.assignee === access.data?.userId)
const writable = computed(() => owned.value && detail.value?.status !== 'CLOSED')
const canReply = computed(() => writable.value && access.can('support.reply'))
const canCompensate = computed(() => writable.value && access.can('support.compensate')
  && !['APPROVED', 'PENDING'].includes(detail.value?.compensation))
const validPoints = computed(() => Number.isInteger(points.value) && points.value > 0 && points.value <= 100000000)

async function loadQueue(scope: Scope) {
  if (scope === 'support') tickets.value = await get('/admin/studio/support')
  if (scope === 'community') reports.value = await get('/admin/studio/reports')
  if (scope === 'ai_service') tasks.value = await get('/admin/tasks')
}

async function load() {
  const jobs: Promise<unknown>[] = []
  function queue(scope: Scope, canAssign: boolean) {
    jobs.push(loadQueue(scope))
    if (canAssign) jobs.push(get('/admin/studio/staff/' + scope).then(rows => staff.value[scope] = rows))
  }
  if (canTasks.value && isRoot.value) queue('ai_service', canAssignTasks.value)
  if (showSupport.value && canSupport.value) queue('support', canAssignSupport.value)
  if (showReports.value && canReports.value) queue('community', canAssignReports.value)
  if (props.page === 'community' && canRecommend.value)
    jobs.push(get('/community').then(rows => posts.value = rows.filter(r => r.kind !== 'POST')))
  await Promise.all(jobs)
}
onMounted(() => run(load))

function assign(scope: Scope, row: Row, value: string | null) {
  return run(async () => {
    if (scope === 'ai_service') {
      await apiClient.put('/admin/tasks/' + row.id + '/assignment', { assigneeUserId: value })
      row.assignee_user_id = value
    } else {
      await apiClient.put('/admin/studio/' + scope + '/' + row.id + '/assignment', { user: value })
      row.assignee = value
    }
    await loadQueue(scope)
  }, '已更新负责人')
}

function openTicket(row: Row) {
  return run(async () => {
    const thread = await get<Row>('/admin/studio/support/' + row.id)
    detail.value = { ...row, ...thread }
    detailKind.value = 'support'
    reply.value = ''
    points.value = 0
    reason.value = ''
  })
}

function answer(close: boolean) {
  if (!detail.value || !canReply.value || !reply.value.trim()) return
  const ticket = detail.value
  return run(async () => {
    const path = '/admin/studio/support/' + ticket.id
    await post(path, { body: reply.value, close })
    reply.value = ''
    ticket.status = close ? 'CLOSED' : 'ANSWERED'
    await loadQueue('support')
    const updated = tickets.value.find(r => r.id === ticket.id)
    if (!updated) { detail.value = undefined; return }
    Object.assign(ticket, updated, await get<Row>(path))
  }, close ? '已回复并关闭工单' : '回复已发送')
}

function compensate() {
  if (!detail.value || !canCompensate.value || !validPoints.value || !reason.value.trim()) return
  const ticket = detail.value
  return run(async () => {
    await post('/admin/access/changes', { action: 'SUPPORT_COMPENSATE', target: ticket.id, points: points.value, reason: reason.value })
    ticket.compensation = 'PENDING'
    reason.value = ''
    await loadQueue('support')
  }, '补偿申请已提交，等待复核')
}

function openReport(row: Row) {
  detail.value = row
  detailKind.value = 'report'
  reason.value = ''
  error.value = ''
}

function reportDecision(decision: 'KEEP' | 'HIDE') {
  if (!detail.value || !owned.value || detail.value.decision || !reason.value.trim()) return
  const report = detail.value
  const note = reason.value
  return run(async () => {
    await post('/admin/studio/reports/' + report.id, { decision, note })
    Object.assign(report, { decision, note })
    detail.value = undefined
    await loadQueue('community')
  }, decision === 'HIDE' ? '内容已下架' : '举报已结案')
}
async function recommend(row:Row){const why=window.prompt('申请推荐「'+row.title+'」v'+row.version+'。请填写原因');if(!why?.trim())return;await run(async()=>{await post('/admin/access/changes',{action:'COMMUNITY_RECOMMEND',target:row.id,version:row.version,reason:why.trim()});row.pending=true},'推荐申请已提交，等待复核')}
</script>
<template>
  <div class="stack">
    <template v-if="isRoot">
      <div v-if="canSupport || canTasks || canReports" class="queue-summary" aria-label="当前工作队列">
        <article v-if="canSupport" class="queue-summary-card"><div class="bar"><span class="summary-label">待回复工单</span><Icon name="inbox" size="md"/></div><strong>{{ busy || error ? '—' : supportPending }}</strong><div class="summary-foot"><span>当前可见的作者请求</span><router-link to="/admin/support" aria-label="查看客服工单"><Icon name="arrowRight" size="sm"/></router-link></div></article>
        <article v-if="canTasks" class="queue-summary-card"><div class="bar"><span class="summary-label">进行中任务</span><Icon name="cpu" size="md"/></div><strong>{{ busy || error ? '—' : taskPending }}</strong><div class="summary-foot"><span>当前队列中的 AI 任务</span><a href="#studio-tasks" aria-label="查看 AI 任务"><Icon name="arrowRight" size="sm"/></a></div></article>
        <article v-if="canReports" class="queue-summary-card"><div class="bar"><span class="summary-label">待处理举报</span><Icon name="shield" size="md"/></div><strong>{{ busy || error ? '—' : reportPending }}</strong><div class="summary-foot"><span>当前可见的待核实内容</span><router-link to="/admin/reports" aria-label="查看社区举报"><Icon name="arrowRight" size="sm"/></router-link></div></article>
      </div>
      <div class="dashboard-middle" :class="{ 'without-shortcuts': !shortcuts.length }">
        <TrendsPanel/>
        <section v-if="shortcuts.length" class="studio-shortcuts"><header><div><span class="panel-eyebrow">QUICK ACCESS</span><h2>常用入口</h2></div><Icon name="grid" size="sm"/></header><div class="shortcut-list"><router-link v-for="item in shortcuts" :key="item.path" :to="'/admin/'+item.path"><span class="shortcut-icon"><Icon :name="item.icon" size="md"/></span><span><strong>{{ item.title }}</strong><small>{{ item.description }}</small></span><Icon name="chevronRight" size="sm"/></router-link></div><div class="shortcuts-note"><span class="shortcuts-rule"></span><p>专注创作，<br>让日常运营井然有序。</p><small>AIWRITER WORKSPACE</small></div></section>
      </div>
      <div v-if="canSupport || canTasks || canReports" class="queue-section-heading"><div><span class="panel-eyebrow">WORK QUEUES</span><h2>待办与动态</h2></div><span>按你的业务权限显示</span></div>
    </template>
    <div v-if="(showSupport && canSupport) || (isRoot && canTasks) || (showReports && canReports)" class="queue-panels" :class="{ 'dashboard-queues': isRoot }">
    <section v-if="showSupport&&canSupport" class="queue-panel"><header><div><h2><Icon name="chat" size="sm"/>客服工单 <span class="panel-count">{{ tickets.length }}</span></h2><small>作者主动提交的材料、请求状态与积分流水。</small></div></header>
      <table><thead><tr><th>工单</th><th>状态</th><th>负责人</th><th>更新时间</th><th></th></tr></thead><tbody>
        <tr v-for="r in tickets" :key="r.id"><td>{{r.subject}}</td><td><span class="status-pill" :data-state="r.status">{{labels[r.status]||r.status}}</span></td><td><AssigneeSelect :row="r" :busy="busy" :staff="r.status!=='CLOSED' ? staff.support : undefined" @change="assign('support',r,$event)"/></td><td>{{date(r.updated_at)}}</td><td><button :disabled="busy" @click="openTicket(r)">打开</button></td></tr>
      </tbody></table><div v-if="!tickets.length" class="empty queue-empty"><Icon name="inbox" size="lg"/><strong>{{ busy ? '正在加载工单' : '暂无可处理工单' }}</strong><small>新的作者服务请求会显示在这里。</small></div>
    </section>
    <section v-if="page==='ops'&&canTasks" id="studio-tasks" class="queue-panel"><header><div><h2><Icon name="cpu" size="sm"/>AI 任务 <span class="panel-count">{{ tasks.length }}</span></h2><small>查看任务的执行状态与负责人。</small></div></header>
      <table><thead><tr><th>类型</th><th>状态</th><th>错误码</th><th>开始时间</th><th>负责人</th></tr></thead><tbody>
        <tr v-for="r in tasks" :key="r.id"><td>{{r.task_type}}</td><td><span class="status-pill" :data-state="r.status">{{labels[r.status]||r.status}}</span></td><td>{{r.error_code||'—'}}</td><td>{{date(r.created_at)}}</td><td><AssigneeSelect :row="r" :busy="busy" :staff="staff.ai_service" @change="assign('ai_service',r,$event)"/></td></tr>
      </tbody></table><div v-if="!tasks.length" class="empty queue-empty"><Icon name="cpu" size="lg"/><strong>{{ busy ? '正在加载任务' : '暂无任务' }}</strong><small>作者发起任务后，可在这里跟进进度。</small></div>
    </section>
    <section v-if="showReports&&canReports" class="queue-panel report-queue"><header><div><h2><Icon name="shield" size="sm"/>社区举报 <span class="panel-count">{{ reports.length }}</span></h2><small>审核公开的写作交流、技能和提示词。</small></div></header>
      <table><thead><tr><th>内容</th><th>版本</th><th>举报原因</th><th>状态</th><th>负责人</th><th></th></tr></thead><tbody>
        <tr v-for="r in reports" :key="r.id"><td>{{r.title}}</td><td>v{{r.version}}</td><td>{{r.reason}}</td><td>{{r.decision?labels[r.decision]:'待处理'}}</td><td><AssigneeSelect :row="r" :busy="busy" :staff="!r.decision ? staff.community : undefined" @change="assign('community',r,$event)"/></td><td><button :disabled="busy" @click="openReport(r)">{{!r.decision && r.assignee===access.data?.userId ? '处理' : '查看'}}</button></td></tr>
      </tbody></table><div v-if="!reports.length" class="empty queue-empty"><Icon name="shield" size="lg"/><strong>{{ busy ? '正在加载举报' : '暂无社区举报' }}</strong><small>等待核实的公开内容会显示在这里。</small></div>
    </section>
    </div>
    <section v-if="page==='community'&&canRecommend"><header><div><h2>作者公开的技能与提示词</h2><small>官方推荐锁定所选版本，作者改版后不会自动替换。</small></div></header>
      <table><thead><tr><th>类型</th><th>内容</th><th>版本</th><th>状态</th><th></th></tr></thead><tbody><tr v-for="r in posts" :key="r.id"><td>{{labels[r.kind]||r.kind}}</td><td>{{r.title}}</td><td>v{{r.version}}</td><td>{{r.recommended===r.version?'官方推荐':'公开'}}</td><td><button :disabled="busy || r.pending || r.recommended===r.version" @click="recommend(r)">{{r.pending ? '待复核' : '申请推荐'}}</button></td></tr></tbody></table><p v-if="!posts.length" class="empty">暂无技能或提示词投稿</p>
    </section>
    <p v-if="error && !detail" role="alert">{{error}}</p>
  </div>
  <div v-if="detail&&detailKind==='support'" class="shade" @click.self="detail=undefined"><section class="drawer wide"><header><div><small>作者主动提交的工单</small><h2>{{detail.subject}}</h2></div><button @click="detail=undefined">关闭</button></header><p v-if="error" role="alert">{{error}}</p>
    <div class="grid2"><article class="pad stack"><h3>对话</h3><div v-for="m in detail.messages" :key="m.id" class="message" :class="{'reply':m.staff}"><small>{{m.staff?'客服':'作者'}} · {{date(m.created_at)}}</small><div>{{m.body}}</div></div>
        <template v-if="canReply">
          <label>回复作者<textarea v-model="reply" :disabled="busy" maxlength="3000"/></label>
          <div class="row">
            <button class="primary" :disabled="busy || !reply.trim()" @click="answer(false)">发送回复</button>
            <button :disabled="busy || !reply.trim()" @click="answer(true)">回复并关闭工单</button>
          </div>
        </template>
        <p v-else class="muted">{{detail.status==='CLOSED' ? '工单已关闭' : '只有获授权的工单负责人可以回复。'}}</p>
      </article>
      <article class="pad stack"><h3>请求状态</h3><table><thead><tr><th>时间</th><th>模型</th><th>状态</th><th>积分</th></tr></thead><tbody><tr v-for="r in detail.calls" :key="r.requestId"><td>{{date(r.createdAt)}}</td><td>{{r.model}}</td><td>{{labels[r.status]||r.status}}</td><td>{{r.chargedPoints}}</td></tr></tbody></table><h3>积分流水</h3><table><thead><tr><th>类型</th><th>变更</th><th>时间</th></tr></thead><tbody><tr v-for="r in detail.ledger" :key="r.id"><td>{{r.kind}}</td><td>{{r.delta}}</td><td>{{date(r.created_at)}}</td></tr></tbody></table>
        <p v-if="detail.compensation">工单补偿 · {{labels[detail.compensation] || detail.compensation}}</p>
        <template v-if="canCompensate"><h3>申请补偿</h3><label>积分数量<input type="number" min="1" max="100000000" v-model.number="points"></label><label>原因<textarea maxlength="500" v-model.trim="reason"/></label><button class="primary" :disabled="busy||!validPoints||!reason.trim()" @click="compensate">提交复核申请</button></template></article></div>
  </section></div>
  <div v-if="detail&&detailKind==='report'" class="shade" @click.self="detail=undefined"><section class="drawer"><header><h2>处理社区举报</h2><button @click="detail=undefined">关闭</button></header><p v-if="error" role="alert">{{error}}</p><div class="stack"><div class="tag">{{detail.kind ? (labels[detail.kind] || detail.kind) + ' · ' : ''}}v{{detail.version}}</div><h3>{{detail.title}}</h3><div class="message wrap">{{detail.body}}</div><p>举报原因 · {{detail.reason}}</p>
        <p v-if="detail.decision">{{labels[detail.decision]}} · {{detail.note}}</p>
        <p v-else-if="!owned" class="muted">只有举报负责人可以处理。</p>
        <template v-else>
          <small>下架会隐藏该投稿的所有版本，并取消官方推荐。</small>
          <label>处理记录<textarea maxlength="500" v-model.trim="reason"/></label><div class="row"><button :disabled="busy||!reason" @click="reportDecision('KEEP')">保留内容</button><button class="primary" :disabled="busy||!reason" @click="reportDecision('HIDE')">下架内容</button></div></template></div></section></div>
</template>
