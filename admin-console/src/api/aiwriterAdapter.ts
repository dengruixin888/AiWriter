export type AiWriterUser = {
  id?: string | number
  userId?: string | number
  email?: string
  display_name?: string
  displayName?: string
  role?: string
  balance?: number | string | null
  concurrency?: number | string | null
  current_concurrency?: number | string | null
  rpm_limit?: number | string | null
  notes?: string | null
  account_status?: string | null
  status?: string | null
  plan_status?: string | null
  plan_key?: string | null
  custom_model_enabled?: boolean | null
  created_at?: string | null
  updated_at?: string | null
}

export function unwrapAiWriterResponse<T>(value: unknown): T {
  if (value && typeof value === 'object' && 'code' in value) {
    const envelope = value as { code?: unknown; data?: T; message?: string }
    if (envelope.code === 0) return envelope.data as T
  }
  return value as T
}

export function normalizeAiWriterUser(value: AiWriterUser | null | undefined) {
  const source = value || {}
  return {
    id: String(source.userId || source.id || ''),
    email: source.email || '',
    username: source.displayName || source.display_name || source.email || 'AiWriter',
    display_name: source.displayName || source.display_name || source.email || 'AiWriter',
    role: String(source.role || 'USER').toLowerCase(),
  }
}

export function normalizeAiWriterAdminUser(value: AiWriterUser | null | undefined) {
  const source = value || {}
  return {
    ...source,
    id: String(source.userId || source.id || ''),
    email: source.email || '',
    username: source.displayName || source.display_name || source.email || 'AiWriter',
    display_name: source.displayName || source.display_name || source.email || 'AiWriter',
    role: String(source.role || 'USER').toLowerCase(),
    balance: Number(source.balance ?? 0),
    concurrency: Number(source.concurrency ?? 0),
    current_concurrency: Number(source.current_concurrency ?? 0),
    rpm_limit: Number(source.rpm_limit ?? 0),
    allowed_groups: null,
    balance_notify_enabled: false,
    balance_notify_threshold: null,
    balance_notify_extra_emails: [],
    notes: String(source.notes ?? ''),
    subscriptions: [],
    last_active_at: null,
    last_used_at: null,
    created_at: source.created_at || '',
    updated_at: source.updated_at || source.created_at || '',
    status: String(source.account_status || 'active').toLowerCase(),
    plan_status: source.plan_status || source.status || 'TRIAL',
    plan_key: source.plan_key || 'free',
    custom_service_enabled: Boolean(source.custom_model_enabled),
  }
}

export function normalizeAiWriterAuth(value: any) {
  const raw = unwrapAiWriterResponse<any>(value) || {}
  const user = normalizeAiWriterUser(raw.user || raw)
  return {
    access_token: raw.accessToken || raw.access_token || '',
    refresh_token: raw.refreshToken || raw.refresh_token || '',
    expires_in: raw.expiresIn || raw.expires_in || 1800,
    user,
  }
}

export function normalizeAiWriterOverview(value: any) {
  const raw = unwrapAiWriterResponse<any>(value) || {}
  const stats = {
    total_users: Number(raw.users || raw.total_users || 0),
    today_new_users: 0,
    total_api_keys: 0,
    active_api_keys: 0,
    total_accounts: 0,
    normal_accounts: 0,
    error_accounts: 0,
    today_requests: 0,
    total_requests: Number(raw.tasks || 0),
    today_tokens: 0,
    total_tokens: 0,
    today_actual_cost: 0,
    total_actual_cost: 0,
    today_account_cost: 0,
    total_account_cost: 0,
    today_cost: 0,
    total_cost: 0,
    rpm: 0,
    tpm: 0,
    average_duration_ms: 0,
    active_users: 0,
    projects: Number(raw.projects || 0),
    backups: Number(raw.backups || 0),
  }
  return { ...stats, stats, trend: [], models: [], groups: [], users_trend: [] }
}

export function normalizeAiWriterUsers(value: any) {
  const rows = Array.isArray(value) ? value : (value?.items || value?.data || [])
  const items = rows.map((row: any) => ({
    ...normalizeAiWriterAdminUser(row),
    subscriptions: Array.isArray(row.subscriptions) ? row.subscriptions : [],
    allowed_groups: row.allowed_groups ?? null,
    balance_notify_enabled: Boolean(row.balance_notify_enabled ?? false),
    balance_notify_threshold: row.balance_notify_threshold ?? null,
    balance_notify_extra_emails: row.balance_notify_extra_emails ?? [],
    last_active_at: row.last_active_at ?? null,
    last_used_at: row.last_used_at ?? null,
  }))
  return { items, total: items.length, page: 1, page_size: items.length }
}

export function normalizeAiWriterPlans(value: any) {
  const rows = Array.isArray(value) ? value : (value?.items || value?.data || [])
  const items = rows.map((row: any) => ({
    ...row,
    id: String(row.id || row.plan_key || row.planKey || ''),
    plan_key: row.plan_key || row.planKey || '',
    name: row.name || row.plan_key || row.planKey || 'AiWriter Plan',
    max_devices: Number(row.max_devices ?? row.maxDevices ?? 0),
    enabled: row.enabled !== false,
    status: row.status || 'ACTIVE',
  }))
  return { items, total: items.length, page: 1, page_size: items.length }
}

export function normalizeAiWriterAudit(value: any) {
  const rows = Array.isArray(value) ? value : (value?.items || value?.data || [])
  const items = rows.map((row: any) => ({
    ...row,
    id: String(row.id || ''),
    actor_user_id: row.actor_id ? String(row.actor_id) : '',
    actor_email: row.actor_email || row.actor_id || '',
    action: row.action || '',
    method: row.method || 'SYSTEM',
    path: row.path || '',
    created_at: row.created_at || '',
    status_code: row.status_code || 200,
  }))
  return { items, total: items.length, page: 1, page_size: items.length }
}

export function featureUnavailable(feature: string): never {
  const error = new Error(`${feature} is not enabled in this AiWriter build`) as Error & { code?: string; status?: number }
  error.code = 'FEATURE_UNAVAILABLE'
  error.status = 501
  throw error
}
