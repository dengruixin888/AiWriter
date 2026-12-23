import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/client', () => ({ apiClient: client }))

import { promptsAdminApi } from '../admin/prompts'

describe('Prompts admin API', () => {
  beforeEach(() => Object.values(client).forEach((mock) => mock.mockReset()))

  it('sends prompt search and pagination parameters', async () => {
    const page = { items: [], total: 0, page: 1, pageSize: 20 }
    client.get.mockResolvedValue({ data: page })
    await promptsAdminApi.list({ q: 'scene', status: 'draft', page: 1, pageSize: 20, sortBy: 'updatedAt', sortDir: 'desc' })
    expect(client.get).toHaveBeenCalledWith('/admin/prompts', { params: { q: 'scene', status: 'draft', page: 1, pageSize: 20, sortBy: 'updatedAt', sortDir: 'desc' } })
  })

  it('keeps prompt mutations on prompt-specific endpoints', async () => {
    client.post.mockResolvedValue({ data: {} }); client.put.mockResolvedValue({ data: {} }); client.patch.mockResolvedValue({ data: {} }); client.delete.mockResolvedValue({ data: {} })
    await promptsAdminApi.create({ promptKey: 'prompt_scene', title: 'Scene', description: 'desc', content: 'content' })
    await promptsAdminApi.update('p-1', { title: 'Scene 2', description: 'desc', content: 'content 2' })
    await promptsAdminApi.setStatus('p-1', 'PUBLISHED')
    await promptsAdminApi.archive('p-1')
    await promptsAdminApi.restore('p-1')
    expect(client.post).toHaveBeenNthCalledWith(1, '/admin/prompts', { promptKey: 'prompt_scene', title: 'Scene', description: 'desc', content: 'content' })
    expect(client.put).toHaveBeenNthCalledWith(1, '/admin/prompts/p-1', { title: 'Scene 2', description: 'desc', content: 'content 2' })
    expect(client.put).toHaveBeenCalledTimes(1)
    expect(client.post).toHaveBeenNthCalledWith(2, '/admin/prompts/p-1/archive')
    expect(client.post).toHaveBeenNthCalledWith(3, '/admin/prompts/p-1/restore')
    expect(client.delete).not.toHaveBeenCalled()
    expect(client.patch).toHaveBeenCalledWith('/admin/prompts/p-1/status', { status: 'PUBLISHED' })
  })

  it('keeps private project access outside the admin API', () => {
    for (const method of ['projects', 'setProjectEnabled', 'clearProjectEnabled']) {
      expect(promptsAdminApi).not.toHaveProperty(method)
    }
  })
})
