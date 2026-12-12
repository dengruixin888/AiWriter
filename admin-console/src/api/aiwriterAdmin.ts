import { apiClient } from './client'

export type AiWriterResource = 'projects' | 'skills' | 'tasks' | 'backups' | 'settings' | 'diagnostics' | 'plans'

export async function fetchAiWriterResource(resource: AiWriterResource): Promise<any> {
  const { data } = await apiClient.get(`/admin/${resource}`)
  return data
}

export default { fetchAiWriterResource }
