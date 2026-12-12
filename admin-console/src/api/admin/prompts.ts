import { apiClient } from '@/api/client'

export type PromptStatus = 'all' | 'published' | 'draft' | 'archived'

export interface PromptListItem {
  id: string
  promptKey: string
  title: string
  description: string
  builtin: boolean
  enabled: boolean
  archivedAt: string | null
  version: number
  projectCount: number
  createdAt: string
  updatedAt: string
}
export interface PromptVersion { version: number; content: string; createdAt: string }
export interface PromptDetail extends PromptListItem { content: string; versions: PromptVersion[] }
export interface PromptProject { id: string; title: string; enabled: boolean; overridden: boolean }
export interface PromptPage { items: PromptListItem[]; total: number; page: number; pageSize: number }
export interface PromptListQuery {
  q: string
  status: PromptStatus
  page: number
  pageSize: number
  sortBy: 'title' | 'promptKey' | 'version' | 'createdAt' | 'updatedAt'
  sortDir: 'asc' | 'desc'
}
export interface PromptCreateRequest { promptKey: string; title: string; description: string; content: string }
export interface PromptUpdateRequest { title: string; description: string; content: string }

const root = '/admin/prompts'

export const promptsAdminApi = {
  async list(query: PromptListQuery): Promise<PromptPage> { return (await apiClient.get<PromptPage>(root, { params: query })).data },
  async detail(id: string): Promise<PromptDetail> { return (await apiClient.get<PromptDetail>(`${root}/${encodeURIComponent(id)}`)).data },
  async create(payload: PromptCreateRequest): Promise<PromptDetail> { return (await apiClient.post<PromptDetail>(root, payload)).data },
  async update(id: string, payload: PromptUpdateRequest): Promise<PromptDetail> { return (await apiClient.put<PromptDetail>(`${root}/${encodeURIComponent(id)}`, payload)).data },
  async setStatus(id: string, status: 'PUBLISHED' | 'DRAFT'): Promise<PromptDetail> { return (await apiClient.patch<PromptDetail>(`${root}/${encodeURIComponent(id)}/status`, { status })).data },
  async archive(id: string): Promise<PromptDetail> { return (await apiClient.post<PromptDetail>(`${root}/${encodeURIComponent(id)}/archive`)).data },
  async restore(id: string): Promise<PromptDetail> { return (await apiClient.post<PromptDetail>(`${root}/${encodeURIComponent(id)}/restore`)).data },
  async projects(id: string): Promise<PromptProject[]> { return (await apiClient.get<PromptProject[]>(`${root}/${encodeURIComponent(id)}/projects`)).data },
  async setProjectEnabled(id: string, projectId: string, enabled: boolean): Promise<PromptProject> {
    return (await apiClient.put<PromptProject>(`${root}/${encodeURIComponent(id)}/projects/${encodeURIComponent(projectId)}`, { enabled })).data
  },
  async clearProjectEnabled(id: string, projectId: string): Promise<void> {
    await apiClient.delete(`${root}/${encodeURIComponent(id)}/projects/${encodeURIComponent(projectId)}`)
  },
}

export default promptsAdminApi
