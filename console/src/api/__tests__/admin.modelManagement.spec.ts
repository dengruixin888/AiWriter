import { beforeEach, describe, expect, it, vi } from 'vitest'

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('../client', () => ({ apiClient: { get, put } }))

import { modelManagementAPI } from '../admin/modelManagement'

describe('model management admin API', () => {
  beforeEach(() => { get.mockReset(); put.mockReset() })

  it('normalizes snake_case catalog responses', async () => {
    get.mockResolvedValue({ data: {
      models: [{ model_key: 'gemini-2.5-pro', display_name: 'Gemini Pro', category_key: 'gemini', category_name: 'Gemini', icon_key: 'gemini', multiplier: '1.25', enabled: 1, configured: 1 }],
      categories: [{ category_key: 'gemini', display_name: 'Gemini', icon_key: 'gemini', sort_order: 2 }]
    } })
    const result = await modelManagementAPI.list()
    expect(get).toHaveBeenCalledWith('/admin/model-management')
    expect(result.items[0]).toMatchObject({ modelKey: 'gemini-2.5-pro', multiplier: 1.25, enabled: true, configured: true })
    expect(result.categories[0]).toMatchObject({ categoryKey: 'gemini', sortOrder: 2 })
  })

  it('accepts the public catalog id/name shape for admin model rows', async () => {
    get.mockResolvedValue({ data: {
      models: [{ id: 'Gemini-Pro', name: 'Gemini Pro', categoryKey: 'gemini', categoryName: 'Gemini', iconKey: 'gemini', enabled: true }],
      categories: []
    } })
    const result = await modelManagementAPI.list()
    expect(result.items[0]).toMatchObject({ modelKey: 'Gemini-Pro', displayName: 'Gemini Pro', categoryKey: 'gemini' })
  })

  it('normalizes per-million prices, selected state, and global pricing settings', async () => {
    get.mockResolvedValue({ data: {
      models: [{ id: 'gpt-5', name: 'GPT 5', selected: true, inputPricePerMillion: '2.25', outputPricePerMillion: '8.5' }],
      categories: [],
      pricing: { baselineInputPricePerMillion: '0.5', baselineOutputPricePerMillion: '1.25', conversionMultiplier: '100' }
    } })
    const result = await modelManagementAPI.list()
    expect(result.items[0]).toMatchObject({ selected: true, inputPricePerMillion: 2.25, outputPricePerMillion: 8.5 })
    expect(result.pricing).toEqual({ baselineInputPricePerMillion: 0.5, baselineOutputPricePerMillion: 1.25, conversionMultiplier: 100 })
  })

  it('updates model and category using encoded keys', async () => {
    put.mockResolvedValueOnce({ data: { modelKey: 'my/model', displayName: 'My Model', categoryKey: 'other', multiplier: 2, enabled: false } })
    put.mockResolvedValueOnce({ data: { categoryKey: 'my category', displayName: 'Custom', iconKey: 'default', iconUrl: null, sortOrder: 4 } })
    await modelManagementAPI.updateModel('my/model', { displayName: 'My Model', categoryKey: 'other', multiplier: 2, inputPricePerMillion: null, outputPricePerMillion: null, enabled: false })
    await modelManagementAPI.updateCategory('my category', { displayName: 'Custom', iconKey: 'default', iconUrl: null, sortOrder: 4 })
    expect(put).toHaveBeenNthCalledWith(1, '/admin/model-management/models/my%2Fmodel', { displayName: 'My Model', categoryKey: 'other', multiplier: 2, inputPricePerMillion: null, outputPricePerMillion: null, enabled: false })
    expect(put).toHaveBeenNthCalledWith(2, '/admin/model-management/categories/my%20category', { displayName: 'Custom', iconKey: 'default', iconUrl: null, sortOrder: 4 })
  })

  it('saves model prices and global pricing settings', async () => {
    put.mockResolvedValueOnce({ data: {} })
    put.mockResolvedValueOnce({ data: {} })
    await modelManagementAPI.updateModel('gpt-5', { displayName: 'GPT 5', categoryKey: 'openai', multiplier: 1.25, inputPricePerMillion: 2, outputPricePerMillion: 8, enabled: true })
    await modelManagementAPI.updatePricing({ baselineInputPricePerMillion: 0.5, baselineOutputPricePerMillion: 1, conversionMultiplier: 100 })
    expect(put).toHaveBeenNthCalledWith(1, '/admin/model-management/models/gpt-5', { displayName: 'GPT 5', categoryKey: 'openai', multiplier: 1.25, inputPricePerMillion: 2, outputPricePerMillion: 8, enabled: true })
    expect(put).toHaveBeenNthCalledWith(2, '/admin/model-management/pricing', { baselineInputPricePerMillion: 0.5, baselineOutputPricePerMillion: 1, conversionMultiplier: 100 })
  })
})
