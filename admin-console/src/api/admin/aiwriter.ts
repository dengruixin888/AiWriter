import { apiClient } from '../client'
import { normalizeAiWriterAudit, normalizeAiWriterOverview, normalizeAiWriterPlans, normalizeAiWriterUsers } from '../aiwriterAdapter'

export interface AiWriterPlan {
  id: string
  plan_key: string
  name: string
  custom_model_enabled: boolean
  max_devices: number
  enabled: boolean
}

export const aiwriterAdminAPI = {
  async overview() { const { data } = await apiClient.get('/admin/overview'); return normalizeAiWriterOverview(data) },
  async users() { const { data } = await apiClient.get('/admin/users'); return normalizeAiWriterUsers(data) },
  async audit() { const { data } = await apiClient.get('/admin/audit'); return normalizeAiWriterAudit(data) },
  async plans() { const { data } = await apiClient.get('/admin/plans'); return normalizeAiWriterPlans(data) as { items: AiWriterPlan[]; total: number; page: number; page_size: number } },
  async changeUserPlan(userId: string, planKey: string) { return apiClient.patch(`/admin/users/${encodeURIComponent(userId)}/plan`, { planKey, status: 'ACTIVE' }) },
}

export default aiwriterAdminAPI
