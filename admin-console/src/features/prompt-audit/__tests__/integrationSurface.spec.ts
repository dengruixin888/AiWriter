import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en'
import zh from '@/i18n/locales/zh'

const here = dirname(fileURLToPath(import.meta.url))
const read = (path: string) => readFileSync(resolve(here, path), 'utf8')

describe('Prompt Audit integration surface', () => {
  it('keeps disabled risk-control routes behind authentication and admin guards', () => {
    const router = read('../../../router/index.ts')
    for (const path of ['/admin/risk-control', '/admin/prompt-audit']) {
      const start = router.indexOf("path: '" + path + "'")
      expect(start).toBeGreaterThanOrEqual(0)
      const route = router.slice(start, router.indexOf('\n  },', start))
      expect(route).toContain("import('@/views/admin/FeatureUnavailableView.vue')")
      expect(route).toContain('requiresAuth: true')
      expect(route).toContain('requiresAdmin: true')
      expect(route).toContain('requiresRiskControl: true')
    }
  })

  it('omits disabled risk-control pages from the business navigation registry', () => {
    const sidebar = read('../../../components/layout/AppSidebar.vue')
    const studio = read('../../../api/admin/studio.ts')
    const pages = studio.slice(studio.indexOf('export const pages ='), studio.indexOf('export const useAccess ='))
    expect(sidebar).toContain("from '@/api/admin/studio'")
    expect(pages).toMatch(/\[\s*'reports'\s*,\s*'举报处理'\s*,\s*'community\.moderate'\s*\]/)
    for (const path of ['security-audit', 'risk-control', 'prompt-audit']) {
      expect(pages).not.toContain("'" + path + "'")
      expect(sidebar).not.toContain("'/admin/" + path + "'")
    }
  })

  it('keeps Prompt Audit locale trees symmetric and all operational controls named', () => {
    expect(Object.keys(zh.admin.promptAudit)).toEqual(Object.keys(en.admin.promptAudit))
    expect(zh.nav.securityAudit).toBeTruthy()
    expect(en.nav.securityAudit).toBeTruthy()
    const endpoint = read('../components/EndpointPool.vue')
    const events = read('../components/EventWorkspace.vue')
    expect(endpoint).toContain('aria-label')
    expect(events).toContain('aria-label')
    expect(events).toContain('overflow-x-auto')
    expect(events).toContain('sm:grid-cols-2')
  })
})
