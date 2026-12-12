import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: client }))

import { skillsAdminApi } from '../admin/skills'

describe('Skills admin API', () => {
  beforeEach(() => Object.values(client).forEach((mock) => mock.mockReset()))

  it('sends search, state, paging and sorting through the list contract', async () => {
    const page = { items: [], total: 0, page: 2, pageSize: 20 }
    client.get.mockResolvedValue({ data: page })
    const result = await skillsAdminApi.list({ q: 'hook', status: 'draft', page: 2, pageSize: 20, sortBy: 'updatedAt', sortDir: 'desc' })
    expect(client.get).toHaveBeenCalledWith('/admin/skills', {
      params: { q: 'hook', status: 'draft', page: 2, pageSize: 20, sortBy: 'updatedAt', sortDir: 'desc' },
    })
    expect(result).toEqual(page)
  })

  it('uses separate create, immutable-version update, lifecycle and project override endpoints', async () => {
    client.post.mockResolvedValue({ data: { id: 'skill-1' } })
    client.put.mockResolvedValue({ data: { id: 'skill-1', version: 2 } })
    client.patch.mockResolvedValue({ data: { id: 'skill-1', enabled: true } })
    await skillsAdminApi.create({ skillName: 'skill_hook', title: 'Hook', description: 'Description', instructions: 'v1' })
    await skillsAdminApi.update('skill-1', { title: 'Hook', description: 'Description', instructions: 'v2' })
    await skillsAdminApi.setStatus('skill-1', 'PUBLISHED')
    await skillsAdminApi.archive('skill-1')
    await skillsAdminApi.restore('skill-1')
    await skillsAdminApi.setProjectEnabled('skill-1', 'project-1', false)
    await skillsAdminApi.clearProjectEnabled('skill-1', 'project-1')

    expect(client.post).toHaveBeenNthCalledWith(1, '/admin/skills', {
      skillName: 'skill_hook', title: 'Hook', description: 'Description', instructions: 'v1',
    })
    expect(client.put).toHaveBeenCalledWith('/admin/skills/skill-1', { title: 'Hook', description: 'Description', instructions: 'v2' })
    expect(client.patch).toHaveBeenCalledWith('/admin/skills/skill-1/status', { status: 'PUBLISHED' })
    expect(client.post).toHaveBeenNthCalledWith(2, '/admin/skills/skill-1/archive')
    expect(client.post).toHaveBeenNthCalledWith(3, '/admin/skills/skill-1/restore')
    expect(client.put).toHaveBeenLastCalledWith('/admin/skills/skill-1/projects/project-1', { enabled: false })
    expect(client.delete).toHaveBeenCalledWith('/admin/skills/skill-1/projects/project-1')
  })
})
