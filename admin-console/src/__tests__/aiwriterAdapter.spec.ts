import { describe, expect, it } from 'vitest'
import {
  normalizeAiWriterAuth,
  normalizeAiWriterAdminUser,
  normalizeAiWriterOverview,
  normalizeAiWriterUsers,
  unwrapAiWriterResponse,
} from '../api/aiwriterAdapter'

describe('AiWriter adapter', () => {
  it('unwraps AiWriter-compatible envelopes and raw payloads', () => {
    expect(unwrapAiWriterResponse({ code: 0, data: { ok: true } })).toEqual({ ok: true })
    expect(unwrapAiWriterResponse({ ok: true })).toEqual({ ok: true })
  })

  it('normalizes camelCase auth fields and admin role', () => {
    const result = normalizeAiWriterAuth({ accessToken: 'A', refreshToken: 'R', userId: 'u-1', email: 'admin@example.com', displayName: 'Admin', role: 'ADMIN' })
    expect(result.access_token).toBe('A')
    expect(result.refresh_token).toBe('R')
    expect(result.user.id).toBe('u-1')
    expect(result.user.role).toBe('admin')
    expect(result.user.email).toBe('admin@example.com')
  })

  it('keeps overview totals while excluding private project and backup counts', () => {
    const result = normalizeAiWriterOverview({ users: 3, projects: 4, tasks: 5, backups: 6 })
    expect(result.stats).toMatchObject({ total_users: 3, total_requests: 5, projects: 0, backups: 0 })
    expect(result.projects).toBe(0)
    expect(result.backups).toBe(0)
    expect(result.trend).toEqual([])
  })

  it('keeps UUID user ids as strings', () => {
    const result = normalizeAiWriterUsers([{ id: '9c5a', email: 'a@aiwriter.local' }])
    expect(result.items[0].id).toBe('9c5a')
  })

  it('fills the legacy users table fields omitted by AiWriter rows', () => {
    const result = normalizeAiWriterUsers([{
      id: '9c5a',
      email: 'a@aiwriter.local',
      display_name: 'A Writer',
      role: 'ADMIN',
      plan_key: 'pro',
      status: 'ACTIVE',
      created_at: '2026-10-16T00:00:00Z',
    }])

    expect(result.items[0]).toMatchObject({
      id: '9c5a',
      username: 'A Writer',
      role: 'admin',
      status: 'active',
      plan_key: 'pro',
      plan_status: 'ACTIVE',
      balance: 0,
      concurrency: 0,
      allowed_groups: null,
      subscriptions: [],
    })
  })

  it('normalizes a single create-user response separately from list responses', () => {
    const result = normalizeAiWriterAdminUser({
      id: 'u-2', email: 'new@example.com', display_name: 'New User', role: 'USER',
      balance: '12.50', concurrency: 3, rpm_limit: 10, plan_key: 'free', plan_status: 'TRIAL',
    })
    expect(result).toMatchObject({
      id: 'u-2', email: 'new@example.com', role: 'user', balance: 12.5,
      concurrency: 3, rpm_limit: 10, plan_key: 'free', plan_status: 'TRIAL', status: 'active',
    })
  })
})
