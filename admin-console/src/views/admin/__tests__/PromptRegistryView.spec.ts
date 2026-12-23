import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

const api = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  setStatus: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
}))
vi.mock('@/api/admin/prompts', () => ({ promptsAdminApi: api }))
import PromptRegistryView from '../PromptRegistryView.vue'

const row = {
  id: 'prompt-1',
  promptKey: 'prompt_scene_polish',
  title: '场景润色',
  description: '优化场景表达。',
  builtin: true,
  enabled: false,
  archivedAt: null,
  version: 1,
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
}
const detail = {
  ...row,
  content: '请保留因果并优化节奏。',
  versions: [{ version: 1, content: '请保留因果并优化节奏。', createdAt: '2026-10-01T00:00:00Z' }],
}

async function mountView(path = '/admin/prompts') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/admin/prompts', component: PromptRegistryView }],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(PromptRegistryView, {
    global: {
      stubs: { AppLayout: { template: '<main><slot /></main>' } },
      plugins: [router],
    },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('PromptRegistryView', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset())
    api.list.mockImplementation((query: { page: number; pageSize: number }) => ({
      items: [row],
      total: 21,
      page: query.page || 1,
      pageSize: query.pageSize || 20,
    }))
    api.detail.mockResolvedValue(detail)
    api.create.mockResolvedValue({ ...detail, id: 'prompt-new', promptKey: 'prompt_new' })
    api.update.mockResolvedValue({ ...detail, version: 2, content: '更新后的提示词内容', versions: [] })
    api.setStatus.mockImplementation((_id: string, status: 'PUBLISHED' | 'DRAFT') =>
      Promise.resolve({ ...detail, enabled: status === 'PUBLISHED' }),
    )
    api.archive.mockResolvedValue({ ...detail, archivedAt: '2026-10-02T00:00:00Z', enabled: false })
    api.restore.mockResolvedValue({ ...detail, archivedAt: null, enabled: false })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads the prompt list and keeps list context in the URL while opening a detail', async () => {
    const { wrapper, router } = await mountView('/admin/prompts?q=scene&status=draft&page=2&pageSize=10')
    expect(wrapper.find('h1').text()).toBe('提示词广场')
    expect(wrapper.text()).not.toContain('Skill')
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'scene', status: 'draft', page: 2, pageSize: 10 }))

    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()

    expect(api.detail).toHaveBeenCalledWith('prompt-1')
    expect(router.currentRoute.value.query).toMatchObject({ q: 'scene', status: 'draft', page: '2', prompt: 'prompt-1' })
    const drawer = wrapper.get('aside[aria-label="提示词详情"]')
    expect(drawer.get('.registry-status').text()).toBe('草稿 / 已停用')
    expect(drawer.find('pre').text()).toBe(detail.content)
    expect(drawer.text()).toContain('当前内容 · v1')
    expect(drawer.text()).toContain('版本历史')
  })

  it('creates prompt content as a draft through the API', async () => {
    const { wrapper } = await mountView()
    await wrapper.findAll('button').find((button) => button.text() === '新建提示词')!.trigger('click')
    const editor = wrapper.find('[role="dialog"]')
    const inputs = editor.findAll('input')
    await inputs[0].setValue('prompt_new')
    await inputs[1].setValue('新提示词')
    const areas = editor.findAll('textarea')
    await areas[0].setValue('用于回归验证的提示词说明')
    await areas[1].setValue('请按以下规范生成正文。')
    await editor.find('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({
      promptKey: 'prompt_new',
      title: '新提示词',
      description: '用于回归验证的提示词说明',
      content: '请按以下规范生成正文。',
    })
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('提示词已保存为草稿。')
  })

  it('preserves editor values when a version update fails', async () => {
    api.update.mockRejectedValue(new Error('提示词版本保存失败'))
    const { wrapper } = await mountView('/admin/prompts?status=all')
    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()

    await wrapper.findAll('button').find((button) => button.text() === '编辑')!.trigger('click')
    const editor = wrapper.find('[role="dialog"]')
    await editor.findAll('textarea')[1].setValue('待保存的版本内容')
    await editor.find('form').trigger('submit')
    await flushPromises()

    expect(editor.findAll('textarea')[1].element.value).toBe('待保存的版本内容')
    expect(wrapper.text()).toContain('提示词版本保存失败')
  })

  it('keeps the draft available for retry when publishing fails', async () => {
    api.setStatus.mockRejectedValue(new Error('提示词发布失败'))
    const { wrapper } = await mountView('/admin/prompts?prompt=prompt-1')
    const drawer = wrapper.get('aside[aria-label="提示词详情"]')

    await drawer.findAll('button').find((button) => button.text() === '发布')!.trigger('click')
    await flushPromises()

    expect(api.setStatus).toHaveBeenCalledWith('prompt-1', 'PUBLISHED')
    expect(api.list).toHaveBeenCalledTimes(1)
    expect(drawer.get('[role="alert"]').text()).toBe('提示词发布失败')
    expect(drawer.get('.registry-status').text()).toBe('草稿 / 已停用')
    expect(drawer.findAll('button').some((button) => button.text() === '发布' && button.attributes('disabled') === undefined)).toBe(true)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('leaves a published prompt unchanged when disabling or archiving is cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    api.detail.mockResolvedValue({ ...detail, enabled: true })
    const { wrapper } = await mountView('/admin/prompts?prompt=prompt-1')
    const drawer = wrapper.get('aside[aria-label="提示词详情"]')

    await drawer.findAll('button').find((button) => button.text() === '停用')!.trigger('click')
    await drawer.findAll('button').find((button) => button.text() === '归档')!.trigger('click')
    await flushPromises()

    expect(confirm).toHaveBeenCalledTimes(2)
    expect(api.setStatus).not.toHaveBeenCalled()
    expect(api.archive).not.toHaveBeenCalled()
    expect(api.list).toHaveBeenCalledTimes(1)
    expect(drawer.get('.registry-status').text()).toBe('已发布')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('handles publishing, disabling, archiving and restoring', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { wrapper } = await mountView('/admin/prompts?prompt=prompt-1')
    const drawer = wrapper.get('aside[aria-label="提示词详情"]')

    await drawer.findAll('button').find((button) => button.text() === '发布')!.trigger('click')
    await flushPromises()
    expect(api.setStatus).toHaveBeenNthCalledWith(1, 'prompt-1', 'PUBLISHED')
    expect(drawer.get('.registry-status').text()).toBe('已发布')
    expect(wrapper.text()).toContain('提示词已发布。')
    expect(api.list).toHaveBeenCalledTimes(2)

    await drawer.findAll('button').find((button) => button.text() === '停用')!.trigger('click')
    await flushPromises()
    expect(api.setStatus).toHaveBeenNthCalledWith(2, 'prompt-1', 'DRAFT')
    expect(drawer.get('.registry-status').text()).toBe('草稿 / 已停用')
    expect(wrapper.text()).toContain('提示词已停用。')
    expect(api.list).toHaveBeenCalledTimes(3)

    await drawer.findAll('button').find((button) => button.text() === '归档')!.trigger('click')
    await flushPromises()
    expect(api.archive).toHaveBeenCalledWith('prompt-1')
    expect(drawer.get('.registry-status').text()).toBe('已归档')
    expect(wrapper.text()).toContain('提示词已归档。')
    expect(api.list).toHaveBeenCalledTimes(4)
    expect(drawer.findAll('button').some((button) => button.text() === '发布')).toBe(false)

    await drawer.findAll('button').find((button) => button.text() === '恢复')!.trigger('click')
    await flushPromises()
    expect(api.restore).toHaveBeenCalledWith('prompt-1')
    expect(drawer.get('.registry-status').text()).toBe('草稿 / 已停用')
    expect(wrapper.text()).toContain('提示词已恢复为草稿。')
    expect(api.list).toHaveBeenCalledTimes(5)
    expect(drawer.findAll('button').some((button) => button.text() === '发布')).toBe(true)
    expect(confirm).toHaveBeenCalledTimes(2)
  })
})
