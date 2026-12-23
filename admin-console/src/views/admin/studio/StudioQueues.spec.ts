import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { useAccess } from '@/api/admin/studio'
import WorkQueue from './WorkQueue.vue'
import ReviewCenter from './ReviewCenter.vue'
import CommercePanel from './CommercePanel.vue'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: api }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }))

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
})

function role(...permissions: string[]) {
  useAccess().data = { userId: 'me', permissions, catalog: [], metrics: [] }
}

async function queue(page: string) {
  const view = mount(WorkQueue, { props: { page }, global: { stubs: { TrendsPanel: true, RouterLink: true } } })
  await flushPromises()
  return view
}

async function click(view: VueWrapper, text: string) {
  const button = view.findAll('button').find(b => b.text() === text)
  expect(button, text).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}

const ticket = { id: 't', assignee: 'me', subject: '积分', status: 'OPEN' }
const thread = { messages: [{ id: 1, body: '请帮忙处理' }], calls: [], ledger: [] }

it('allows assigned staff to reply and close without querying the supervisor directory', async () => {
  role('support.view', 'support.reply')
  api.get.mockResolvedValueOnce({ data: [ticket] }).mockResolvedValueOnce({ data: thread })
    .mockResolvedValueOnce({ data: [{ ...ticket, status: 'CLOSED' }] }).mockResolvedValueOnce({ data: thread })
  const view = await queue('support')
  await click(view, '打开')
  expect(api.get).toHaveBeenCalledTimes(2)
  expect(view.text()).not.toContain('申请补偿')
  await view.get('textarea').setValue('处理完成')
  await click(view, '回复并关闭工单')
  expect(api.post).toHaveBeenCalledWith('/admin/studio/support/t', { body: '处理完成', close: true })
  expect(view.get('tbody').text()).toContain('已关闭')
  expect(view.find('textarea').exists()).toBe(false)
})

it('prevents duplicate compensation and works with independent permissions', async () => {
  role('support.view', 'support.compensate')
  api.get.mockResolvedValueOnce({ data: [ticket] }).mockResolvedValueOnce({ data: thread })
    .mockResolvedValueOnce({ data: [{ ...ticket, compensation: 'PENDING' }] })
  const view = await queue('support')
  await click(view, '打开')
  expect(view.text()).not.toContain('发送回复')
  await view.get('input').setValue(50)
  await view.get('textarea').setValue('扣费错误')
  await click(view, '提交复核申请')
  expect(api.post).toHaveBeenCalledWith('/admin/access/changes', {
    target: 't', action: 'SUPPORT_COMPENSATE', points: 50, reason: '扣费错误'
  })
  expect(view.text()).toContain('待复核')
  expect(view.find('input').exists()).toBe(false)
})

it('loads separate staff lists, rolls back failed assignment and keeps other tickets read-only', async () => {
  role('support.view', 'support.assign', 'support.reply', 'support.compensate', 'community.assign', 'community.moderate')
  const routes: Record<string, unknown> = {
    '/admin/studio/support': [{ ...ticket, assignee: 'other' }],
    '/admin/studio/staff/support': [{ id: 'other', display_name: '另一客服' }],
    '/admin/studio/reports': [{ id: 'r', assignee: 'mod' }],
    '/admin/studio/staff/community': [{ id: 'mod', display_name: '审核员' }],
    '/admin/studio/support/t': thread
  }
  api.get.mockImplementation(async (url: string) => ({ data: routes[url] }))
  api.put.mockRejectedValueOnce({ message: '转派失败' })
  const view = await queue('ops')
  const [support, reports] = view.findAll('select')
  expect(support.text()).toContain('另一客服')
  expect(support.text()).not.toContain('审核员')
  expect(reports.text()).toContain('审核员')
  await support.setValue('')
  await flushPromises()
  expect(api.put).toHaveBeenCalledWith('/admin/studio/support/t/assignment', { user: null })
  expect(support.element.value).toBe('other')
  await click(view, '打开')
  expect(view.get('.drawer').text()).toContain('请帮忙处理')
  expect(view.find('textarea').exists()).toBe(false)
})

it('enables report moderation after the supervisor assigns the report to themselves', async () => {
  role('community.assign', 'community.moderate')
  const report = { id: 'r', title: '帖子', kind: 'SKILL', version: 2, assignee: null }
  api.get.mockResolvedValueOnce({ data: [report] })
    .mockResolvedValueOnce({ data: [{ id: 'me', display_name: '本人' }] })
    .mockResolvedValueOnce({ data: [{ ...report, assignee: 'me' }] })
  const view = await queue('reports')
  await click(view, '查看')
  expect(view.find('textarea').exists()).toBe(false)
  await click(view, '关闭')
  await view.get('select').setValue('me')
  await flushPromises()
  expect(api.put).toHaveBeenCalledWith('/admin/studio/community/r/assignment', { user: 'me' })
  expect(view.get('select').element.value).toBe('me')
  await click(view, '处理')
  expect(view.get('.drawer').text()).toContain('技能 · v2')
  expect(view.find('textarea').exists()).toBe(true)
})

it('resolves only an assigned, open report and refreshes its decision', async () => {
  role('community.moderate')
  const report = { id: 'r', title: '帖子', version: 2, assignee: 'me' }
  api.get.mockResolvedValueOnce({ data: [report] })
    .mockResolvedValueOnce({ data: [{ ...report, decision: 'KEEP', note: '核实无误' }] })
  const view = await queue('reports')
  await click(view, '处理')
  expect(api.get).toHaveBeenCalledTimes(1)
  await view.get('textarea').setValue('核实无误')
  await click(view, '保留内容')
  expect(api.post).toHaveBeenCalledWith('/admin/studio/reports/r', { decision: 'KEEP', note: '核实无误' })
  expect(api.get).toHaveBeenCalledTimes(2)
  await click(view, '查看')
  expect(view.text()).toContain('核实无误')
  expect(view.find('textarea').exists()).toBe(false)
})

it('shows only own requests for a user without approval permissions', async () => {
  role('support.view')
  api.get.mockResolvedValue({ data: [] })
  const view = mount(ReviewCenter)
  await flushPromises()
  expect(api.get).toHaveBeenCalledWith('/admin/access/approvals', { params: { status: 'PENDING', mine: true } })
  expect(view.text()).not.toContain('复核队列')
})

it('hides self approval and reloads the pending queue after a decision', async () => {
  role('approvals.review')
  const own = { id: 'own', status: 'PENDING', requestedBy: 'me', actionType: 'POINT_ADJUST' }
  api.get.mockResolvedValueOnce({ data: [own, { ...own, id: 'other', requestedBy: 'colleague' }] })
    .mockResolvedValueOnce({ data: [own] })
  const view = mount(ReviewCenter)
  await flushPromises()
  expect(view.findAll('textarea')).toHaveLength(1)
  await click(view, '通过')
  expect(api.post).toHaveBeenCalledWith('/admin/access/approvals/other/decision', { decision: 'APPROVE', note: '' })
  expect(view.findAll('article')).toHaveLength(1)
  expect(view.find('textarea').exists()).toBe(false)
})

it('retains membership balances and review requests with a direct payment management link', async () => {
  role('billing.view', 'billing.points.adjust')
  const account = { id: 'u', email: 'author@example.invalid', balance: 100 }
  api.get.mockResolvedValue({ data: { balances: [account], products: [], plan: { price_minor: 1000, monthly_points: 100, currency: 'CNY' } } })
  const view = mount(CommercePanel, { props: { page: 'billing' }, global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } })
  await flushPromises()
  expect(view.get('a[href="/admin/payment"]').text()).toBe('打开支付管理')
  await view.get('input[type=number]').setValue(20)
  await view.get('textarea').setValue('人工补偿')
  await click(view, '提交复核申请')
  expect(api.post).toHaveBeenCalledWith('/admin/access/changes', { action: 'POINT_ADJUST', target: 'u', points: 20, reason: '人工补偿' })
})
