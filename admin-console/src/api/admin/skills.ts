import { apiClient } from '@/api/client'

export type SkillStatus = 'all' | 'published' | 'draft' | 'archived'
export type SkillPublicationStatus = Exclude<SkillStatus, 'all'>

export interface SkillListItem {
  id: string
  skillName: string
  title: string
  description: string
  builtin: boolean
  enabled: boolean
  archivedAt: string | null
  version: number
  projectCount: number
  bundleType: 'FLAT' | 'BUNDLE'
  sourcePath: string | null
  moduleCount: number
  resourceCount: number
  createdAt: string
  updatedAt: string
}

export interface SkillVersion {
  version: number
  instructions: string
  createdAt: string
}

export interface SkillDetail extends SkillListItem {
  instructions: string
  versions: SkillVersion[]
  modules: SkillModule[]
  assets: SkillAsset[]
}

export interface SkillModule {
  id: string
  modulePath: string
  title: string
  instructionChars: number
  resourceCount: number
  sortOrder: number
}

export interface SkillAsset {
  relativePath: string
  assetType: string
  mimeType: string | null
  byteSize: number
  sha256: string
  isText: boolean
}

export interface SkillModuleRequest {
  modulePath: string
  title: string
  instructionChars?: number
  resourceCount?: number
  sortOrder?: number
}

export interface SkillBundleRequest {
  bundleType: 'FLAT' | 'BUNDLE'
  sourcePath?: string | null
  modules: SkillModuleRequest[]
}

export interface SkillImportModule {
  modulePath: string
  title: string
  instructionChars: number
  resourceCount: number
  sortOrder: number
}

export interface SkillImportAsset {
  relativePath: string
  assetType: string
  mimeType: string
  byteSize: number
  sha256: string
  isText: boolean
}

export interface SkillImportPreview {
  id: string
  originalFilename: string
  candidateSkillName: string
  title: string
  description: string
  sourceVersion: string | null
  bundleType: 'FLAT' | 'BUNDLE'
  rootInstructions: string
  modules: SkillImportModule[]
  assets: SkillImportAsset[]
  excluded: Array<{ relativePath: string; reason: string }>
  totalBytes: number
  existingSkillId: string | null
  diff: { added: string[]; changed: string[]; removed: string[]; metadataChanged: boolean; unchanged: boolean }
  status: string
}

export interface SkillProject {
  id: string
  title: string
  enabled: boolean
  overridden: boolean
}

export interface SkillPage {
  items: SkillListItem[]
  total: number
  page: number
  pageSize: number
}

export interface SkillListQuery {
  q: string
  status: SkillStatus
  page: number
  pageSize: number
  sortBy: 'title' | 'skillName' | 'version' | 'createdAt' | 'updatedAt'
  sortDir: 'asc' | 'desc'
}

export interface SkillWriteRequest {
  skillName: string
  title: string
  description: string
  instructions: string
  bundleType?: 'FLAT' | 'BUNDLE'
  sourcePath?: string | null
  modules?: SkillModuleRequest[]
}

export interface SkillUpdateRequest extends Omit<SkillWriteRequest, 'skillName'> { }

const root = '/admin/skills'

export const skillsAdminApi = {
  async list(query: SkillListQuery): Promise<SkillPage> {
    const { data } = await apiClient.get<SkillPage>(root, { params: query })
    return data
  },
  async detail(id: string): Promise<SkillDetail> {
    const { data } = await apiClient.get<SkillDetail>(`${root}/${encodeURIComponent(id)}`)
    return data
  },
  async create(payload: SkillWriteRequest): Promise<SkillDetail> {
    const { data } = await apiClient.post<SkillDetail>(root, payload)
    return data
  },
  async update(id: string, payload: SkillUpdateRequest): Promise<SkillDetail> {
    const { data } = await apiClient.put<SkillDetail>(`${root}/${encodeURIComponent(id)}`, payload)
    return data
  },
  async updateBundle(id: string, payload: SkillBundleRequest): Promise<SkillDetail> {
    const { data } = await apiClient.put<SkillDetail>(`${root}/${encodeURIComponent(id)}/bundle`, payload)
    return data
  },
  async stageImport(file: File): Promise<SkillImportPreview> {
    const form = new FormData()
    form.append('file', file)
    const { data } = await apiClient.post<SkillImportPreview>(`${root}/imports`, form, {
      headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000,
    })
    return data
  },
  async importPreview(id: string): Promise<SkillImportPreview> {
    const { data } = await apiClient.get<SkillImportPreview>(`${root}/imports/${encodeURIComponent(id)}`)
    return data
  },
  async confirmImport(id: string, skillName: string): Promise<SkillDetail> {
    const { data } = await apiClient.post<SkillDetail>(`${root}/imports/${encodeURIComponent(id)}/confirm`, { skillName })
    return data
  },
  async cancelImport(id: string): Promise<void> {
    await apiClient.delete(`${root}/imports/${encodeURIComponent(id)}`)
  },
  async downloadAsset(id: string, path: string): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(`${root}/${encodeURIComponent(id)}/assets`, { params: { path }, responseType: 'blob' })
    return data
  },
  async setStatus(id: string, status: 'PUBLISHED' | 'DRAFT'): Promise<SkillDetail> {
    const { data } = await apiClient.patch<SkillDetail>(`${root}/${encodeURIComponent(id)}/status`, { status })
    return data
  },
  async archive(id: string): Promise<SkillDetail> {
    const { data } = await apiClient.post<SkillDetail>(`${root}/${encodeURIComponent(id)}/archive`)
    return data
  },
  async restore(id: string): Promise<SkillDetail> {
    const { data } = await apiClient.post<SkillDetail>(`${root}/${encodeURIComponent(id)}/restore`)
    return data
  },
  async projects(): Promise<SkillProject[]> {
    const { data } = await apiClient.get<SkillProject[]>(`${root}/projects`)
    return data
  },
  async skillProjects(id: string): Promise<SkillProject[]> {
    const { data } = await apiClient.get<SkillProject[]>(`${root}/${encodeURIComponent(id)}/projects`)
    return data
  },
  async setProjectEnabled(id: string, projectId: string, enabled: boolean): Promise<SkillProject> {
    const { data } = await apiClient.put<SkillProject>(
      `${root}/${encodeURIComponent(id)}/projects/${encodeURIComponent(projectId)}`,
      { enabled },
    )
    return data
  },
  async clearProjectEnabled(id: string, projectId: string): Promise<void> {
    await apiClient.delete(`${root}/${encodeURIComponent(id)}/projects/${encodeURIComponent(projectId)}`)
  },
}

export default skillsAdminApi
