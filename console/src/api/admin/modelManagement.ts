import { apiClient } from '../client'

export interface ModelCategoryConfig {
  categoryKey: string
  displayName: string
  iconKey: string
  iconUrl: string | null
  sortOrder: number
  updatedAt: string | null
}

export interface ModelManagementItem {
  modelKey: string
  displayName: string
  categoryKey: string
  categoryName: string
  iconKey: string
  iconUrl: string | null
  multiplier: number
  inputPricePerMillion: number | null
  outputPricePerMillion: number | null
  enabled: boolean
  selected: boolean
  source: string
  configured: boolean
  updatedAt: string | null
}

export interface ModelManagementResponse {
  items: ModelManagementItem[]
  categories: ModelCategoryConfig[]
  pricing: ModelManagementPricing
  version?: string | null
}

export interface ModelManagementPricing {
  baselineInputPricePerMillion: number
  baselineOutputPricePerMillion: number
  conversionMultiplier: number
}

export interface UpdateModelManagementPayload {
  displayName: string
  categoryKey: string
  multiplier: number
  inputPricePerMillion: number | null
  outputPricePerMillion: number | null
  enabled: boolean
}

export interface UpdateModelManagementPricingPayload extends ModelManagementPricing {}

export interface UpdateCategoryPayload {
  displayName: string
  iconKey: string
  iconUrl: string | null
  sortOrder: number
}

type RawModelManagementResponse = Partial<ModelManagementResponse> & {
  models?: ModelManagementItem[]
  data?: Partial<ModelManagementResponse> & { models?: ModelManagementItem[] }
}

function normalizeCategory(value: Partial<ModelCategoryConfig> & Record<string, unknown>): ModelCategoryConfig {
  return {
    categoryKey: String(value.categoryKey ?? value.category_key ?? ''),
    displayName: String(value.displayName ?? value.display_name ?? value.categoryKey ?? value.category_key ?? ''),
    iconKey: String(value.iconKey ?? value.icon_key ?? 'default'),
    iconUrl: value.iconUrl == null ? (value.icon_url == null ? null : String(value.icon_url)) : String(value.iconUrl),
    sortOrder: Number(value.sortOrder ?? value.sort_order ?? 0),
    updatedAt: value.updatedAt == null
      ? (value.updated_at == null
        ? (value.configurationUpdatedAt == null ? (value.configuration_updated_at == null ? null : String(value.configuration_updated_at)) : String(value.configurationUpdatedAt))
        : String(value.updated_at))
      : String(value.updatedAt)
  }
}

function normalizeItem(value: Partial<ModelManagementItem> & Record<string, unknown>): ModelManagementItem {
  return {
    modelKey: String(value.modelKey ?? value.model_key ?? value.id ?? ''),
    displayName: String(value.displayName ?? value.display_name ?? value.name ?? value.modelKey ?? value.model_key ?? value.id ?? ''),
    categoryKey: String(value.categoryKey ?? value.category_key ?? 'other'),
    categoryName: String(value.categoryName ?? value.category_name ?? value.categoryKey ?? value.category_key ?? 'Other'),
    iconKey: String(value.iconKey ?? value.icon_key ?? 'default'),
    iconUrl: value.iconUrl == null ? (value.icon_url == null ? null : String(value.icon_url)) : String(value.iconUrl),
    multiplier: Number(value.multiplier ?? 1),
    inputPricePerMillion: value.inputPricePerMillion == null
      ? (value.input_price_per_million == null ? null : Number(value.input_price_per_million))
      : Number(value.inputPricePerMillion),
    outputPricePerMillion: value.outputPricePerMillion == null
      ? (value.output_price_per_million == null ? null : Number(value.output_price_per_million))
      : Number(value.outputPricePerMillion),
    enabled: Boolean(value.enabled ?? true),
    selected: Boolean(value.selected ?? false),
    source: String(value.source ?? 'inferred'),
    configured: Boolean(value.configured ?? false),
    updatedAt: value.updatedAt == null
      ? (value.updated_at == null
        ? (value.configurationUpdatedAt == null ? (value.configuration_updated_at == null ? null : String(value.configuration_updated_at)) : String(value.configurationUpdatedAt))
        : String(value.updated_at))
      : String(value.updatedAt)
  }
}

function normalizePricing(value: Partial<ModelManagementPricing> & Record<string, unknown> = {}): ModelManagementPricing {
  return {
    baselineInputPricePerMillion: Number(value.baselineInputPricePerMillion ?? value.baseline_input_price_per_million ?? 1),
    baselineOutputPricePerMillion: Number(value.baselineOutputPricePerMillion ?? value.baseline_output_price_per_million ?? 1),
    conversionMultiplier: Number(value.conversionMultiplier ?? value.conversion_multiplier ?? 100)
  }
}

function normalizeResponse(raw: RawModelManagementResponse): ModelManagementResponse {
  const body = raw?.data && typeof raw.data === 'object' ? raw.data : raw
  const items = (body.items || body.models || []).map((item) => normalizeItem(item as Partial<ModelManagementItem> & Record<string, unknown>)).filter((item) => item.modelKey)
  const categories = (body.categories || []).map((category) => normalizeCategory(category as Partial<ModelCategoryConfig> & Record<string, unknown>)).filter((category) => category.categoryKey)
  return {
    items,
    categories: categories.sort((a, b) => a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName)),
    pricing: normalizePricing((body.pricing || {}) as Partial<ModelManagementPricing> & Record<string, unknown>),
    version: body.version ?? null
  }
}

export const modelManagementAPI = {
  async list(): Promise<ModelManagementResponse> {
    const { data } = await apiClient.get<RawModelManagementResponse>('/admin/model-management')
    return normalizeResponse(data)
  },
  async updateModel(modelKey: string, payload: UpdateModelManagementPayload): Promise<ModelManagementItem> {
    const { data } = await apiClient.put<Partial<ModelManagementItem> & Record<string, unknown>>(`/admin/model-management/models/${encodeURIComponent(modelKey)}`, payload)
    return normalizeItem(data)
  },
  async updatePricing(payload: UpdateModelManagementPricingPayload): Promise<ModelManagementPricing> {
    const { data } = await apiClient.put<Partial<ModelManagementPricing> & Record<string, unknown>>('/admin/model-management/pricing', payload)
    return normalizePricing(data)
  },
  async updateCategory(categoryKey: string, payload: UpdateCategoryPayload): Promise<ModelCategoryConfig> {
    const { data } = await apiClient.put<Partial<ModelCategoryConfig> & Record<string, unknown>>(`/admin/model-management/categories/${encodeURIComponent(categoryKey)}`, payload)
    return normalizeCategory(data)
  }
}

export default modelManagementAPI
