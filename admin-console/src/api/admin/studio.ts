import { defineStore } from 'pinia'
import { ref } from 'vue'
import { apiClient } from '../client'

export type Row = Record<string, any>
export interface Access {
  userId: string
  permissions: string[]
  catalog: { key: string; label: string; scope: string }[]
  metrics: { metricKey: string; scopeKey: string }[]
}
export const get = async <T = Row[]>(url: string, params?: Row): Promise<T> =>
  (await apiClient.get<T>(url, { params })).data
export const post = (url: string, body: Row) => apiClient.post(url, body)
export const put = (url: string, body: Row) => apiClient.put(url, body)
export const change = (action: string, body: Row) => post('/admin/access/changes', { ...body, action })
export const date = (value: string) => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—'
export const money = (minor: number, currency = 'CNY') => new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(minor / 100)
export const metrics: Record<string,string> = { members: '有效付费会员', points: '实际消耗积分', cost: '模型估算成本 (元)', requests: '平台请求', revenue: '收款总额 (元)' }
export const scopes: Record<string,string> = { team: '团队', support: '客服', ai_service: 'AI 服务', community: '作者社区', membership: '会员与积分', skills: '技能', prompts: '提示词', '*': '全部业务线' }
export const actions: Record<string,string> = { ROLE_SAVE:'角色权限', ROLE_ASSIGN:'人员授权', REFUND_REQUEST:'整笔退款', POINT_ADJUST:'积分调整', MODEL_PRICE:'模型调价', SUPPORT_COMPENSATE:'工单补偿', COMMUNITY_RECOMMEND:'官方推荐', PLAN_PRICE:'月卡调整', TOPUP_PRICE:'充值包调整' }
export const labels: Record<string,string> = { OPEN:'待回复',ANSWERED:'已回复',CLOSED:'已关闭',APPROVED:'已通过',REJECTED:'已驳回',PENDING:'待复核',FAILED:'失败',CANCELLED:'已取消',PAID:'已支付',REFUNDED:'已退款',INTERRUPTED:'已中断',RUNNING:'执行中',COMPLETED:'已完成',PARTIAL:'部分交付',EMPTY:'无交付',QUEUED:'排队中',KEEP:'保留',HIDE:'已下架',POST:'交流帖',SKILL:'技能',PROMPT:'提示词' }
export const pages = [
  ['ops','工作台',''],['support','客服工单','support.view'],['community','社区推荐','community.recommend'],
  ['reports','举报处理','community.moderate'],['models','AI 服务','models.view'],['billing','会员与积分','billing.view'],
  ['reviews','复核中心',''],['team','团队与权限','roles.manage'],['users','用户管理','users.view'],
  ['subscriptions','会员权益','membership.view'],['plugins','技能广场','skills.view'],['prompts','提示词广场','prompts.view'],
  ['audit-logs','操作审计','audit.view'],['proxies','系统诊断','diagnostics.view'],['settings','系统设置','diagnostics.view'],
  ['payment','支付管理','billing.view']
]
export const useAccess = defineStore('studio-access', () => {
  const data = ref<Access>()
  const error = ref('')
  function can(key:string) {
    return !key || !!data.value?.permissions.some(p => p==='*' || p===key)
  }
  async function load(user:string) {
    if(data.value?.userId!==user) data.value=undefined
    error.value=''
    try {
      data.value=await get<Access>('/admin/access/me')
    } catch {
      data.value=undefined
      error.value='权限加载失败，请刷新页面或重新登录。'
    }
  }
  return {data,error,can,load}
})
