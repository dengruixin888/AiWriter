import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

const api = vi.hoisted(() => ({
  list: vi.fn(), detail: vi.fn(), create: vi.fn(), update: vi.fn(), updateBundle: vi.fn(), setStatus: vi.fn(), archive: vi.fn(), restore: vi.fn(),
  projects: vi.fn(), skillProjects: vi.fn(), setProjectEnabled: vi.fn(),
}))
vi.mock('@/api/admin/skills', () => ({ skillsAdminApi: api }))

import SkillsRegistryView from '../SkillsRegistryView.vue'

const row = {
  id: 'skill-1', skillName: 'skill_hook_design', title: '章末钩子设计', description: '帮助设计章末钩子。', builtin: true,
  enabled: false, archivedAt: null, version: 1, projectCount: 0, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z',
}
const detail = { ...row, instructions: '建立本章因果，再留下下一步悬念。', versions: [{ version: 1, instructions: '建立本章因果，再留下下一步悬念。', createdAt: '2026-10-01T00:00:00Z' }] }

async function mountView(path = '/admin/plugins') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/admin/plugins', component: SkillsRegistryView }],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(SkillsRegistryView, {
    global: { stubs: { AppLayout: { template: '<main><slot /></main>' } }, plugins: [router] },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('SkillsRegistryView', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset())
    api.list.mockImplementation((query: { page: number; pageSize: number }) => ({ items: [row], total: 21, page: query.page, pageSize: query.pageSize }))
    api.detail.mockResolvedValue(detail)
    api.skillProjects.mockResolvedValue([])
    api.create.mockResolvedValue({ ...detail, id: 'skill-new', skillName: 'skill_new' })
    api.update.mockResolvedValue({ ...detail, version: 2, instructions: '更新后的指令', versions: [] })
    api.updateBundle.mockImplementation((id: string) => Promise.resolve({ ...detail, id, bundleType: 'FLAT', sourcePath: null, moduleCount: 0, resourceCount: 0, modules: [] }))
  })

  it('loads the list and keeps list context in the URL while opening a detail', async () => {
    const { wrapper, router } = await mountView('/admin/plugins?q=hook&status=draft&page=2&pageSize=10')
    expect(wrapper.find('h1').text()).toBe('技能广场')
    expect(wrapper.text()).not.toContain('提示词')
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ q: 'hook', status: 'draft', page: 2, pageSize: 10 }))
    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()
    expect(api.detail).toHaveBeenCalledWith('skill-1')
    expect(router.currentRoute.value.query).toMatchObject({ q: 'hook', status: 'draft', page: '2', skill: 'skill-1' })
    expect(wrapper.text()).toContain('版本历史')
    expect(wrapper.text()).toContain('作品启用')
  })

  it('creates a validated draft through the API and refreshes the list', async () => {
    const { wrapper } = await mountView()
    await wrapper.findAll('button').find((button) => button.text() === '新建 Skill')!.trigger('click')
    const editor = wrapper.find('[role="dialog"]')
    const inputs = editor.findAll('input')
    await inputs[0].setValue('skill_new')
    await inputs[1].setValue('新技能')
    const textareas = editor.findAll('textarea')
    await textareas[0].setValue('用于回归验证的技能说明')
    await textareas[1].setValue('当需要时执行此指令。')
    await editor.find('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith({
      skillName: 'skill_new', title: '新技能', description: '用于回归验证的技能说明', instructions: '当需要时执行此指令。',
      bundleType: 'FLAT', sourcePath: null, modules: [],
    })
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Skill 已保存为草稿。')
  })

  it('preserves editor values when a version update fails', async () => {
    api.update.mockRejectedValue(new Error('版本保存失败'))
    const { wrapper } = await mountView('/admin/plugins?status=all')
    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text() === '编辑')!.trigger('click')
    const editor = wrapper.find('[role="dialog"]')
    await editor.findAll('textarea')[1].setValue('待保存的版本文本')
    await editor.find('form').trigger('submit')
    await flushPromises()

    expect(editor.findAll('textarea')[1].element.value).toBe('待保存的版本文本')
    expect(wrapper.text()).toContain('版本保存失败')
  })

  it('renders Bundle metadata and its module manifest in the detail drawer', async () => {
    const bundleDetail = {
      ...detail,
      bundleType: 'BUNDLE',
      sourcePath: 'E:\\UserData\\Documents\\skills\\闪耀迪迦',
      moduleCount: 2,
      resourceCount: 18,
      modules: [
        { id: 'module-1', modulePath: '写作核心引擎/MODULE.md', title: '写作核心引擎', instructionChars: 12000, resourceCount: 10, sortOrder: 0 },
        { id: 'module-2', modulePath: '质量控制引擎/MODULE.md', title: '质量控制引擎', instructionChars: 9000, resourceCount: 8, sortOrder: 1 },
      ],
    }
    api.detail.mockResolvedValue(bundleDetail)
    const { wrapper } = await mountView()
    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Bundle 资源')
    expect(wrapper.text()).toContain('2 个模块 · 18 个资源')
    expect(wrapper.text()).toContain('写作核心引擎/MODULE.md')
    expect(wrapper.text()).toContain('E:\\UserData\\Documents\\skills\\闪耀迪迦')
  })

  it('renders imported files for a flat Skill without MODULE.md', async () => {
    api.detail.mockResolvedValue({
      ...detail,
      bundleType: 'FLAT',
      moduleCount: 0,
      resourceCount: 3,
      modules: [],
      assets: [
        { relativePath: 'SKILL.md', assetType: 'ROOT', mimeType: 'text/plain', byteSize: 128, sha256: 'root', isText: true },
        { relativePath: 'references/style-guide.md', assetType: 'REFERENCE', mimeType: 'text/plain', byteSize: 512, sha256: 'reference', isText: true },
        { relativePath: 'scripts/check.py', assetType: 'SCRIPT', mimeType: 'text/plain', byteSize: 256, sha256: 'script', isText: true },
      ],
    })
    const { wrapper } = await mountView()
    await wrapper.findAll('button').find((button) => button.text() === '管理')!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Skill 文件')
    expect(wrapper.text()).toContain('references/style-guide.md')
    expect(wrapper.text()).toContain('scripts/check.py')
    expect(wrapper.text()).toContain('3 个文件')
  })

  it('submits Bundle metadata with a new Skill atomically', async () => {
    const { wrapper } = await mountView()
    await wrapper.findAll('button').find((button) => button.text() === '新建 Skill')!.trigger('click')
    const editor = wrapper.find('[role="dialog"]')
    await editor.findAll('input')[0].setValue('skill_bundle')
    await editor.findAll('input')[1].setValue('组合技能')
    await editor.findAll('textarea')[0].setValue('用于组合技能测试')
    await editor.findAll('textarea')[1].setValue('加载总控指令')
    await editor.find('select').setValue('BUNDLE')
    const inputs = editor.findAll('input')
    await inputs[2].setValue('E:\\UserData\\Documents\\skills\\闪耀迪迦')
    await editor.findAll('textarea')[2].setValue('写作核心引擎\t写作核心引擎/MODULE.md\t12000\t18')
    await editor.find('form').trigger('submit')
    await flushPromises()

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      bundleType: 'BUNDLE',
      sourcePath: 'E:\\UserData\\Documents\\skills\\闪耀迪迦',
      modules: [{ modulePath: '写作核心引擎/MODULE.md', title: '写作核心引擎', instructionChars: 12000, resourceCount: 18, sortOrder: 0 }],
    }))
  })
})
