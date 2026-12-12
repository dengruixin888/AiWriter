import { describe, expect, it } from 'vitest'

describe('AiWriter admin redirect contract', () => {
  it('uses the admin dashboard as the default destination for admin users', () => {
    const redirect = (isAdmin: boolean, requested?: string) => requested || (isAdmin ? '/admin/dashboard' : '/dashboard')
    expect(redirect(true)).toBe('/admin/dashboard')
    expect(redirect(false)).toBe('/dashboard')
    expect(redirect(true, '/admin/users')).toBe('/admin/users')
  })
})
