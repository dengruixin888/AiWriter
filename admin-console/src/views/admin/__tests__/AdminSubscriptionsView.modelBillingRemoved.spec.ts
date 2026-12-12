import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminSubscriptionsView from '@/views/admin/AdminSubscriptionsView.vue'

const { plans } = vi.hoisted(() => ({
  plans: vi.fn(),
}))

vi.mock('@/api/admin/aiwriter', () => ({
  aiwriterAdminAPI: { plans },
  default: { plans }
}))

vi.mock('@/stores/app', () => ({}))

function mountView() {
  return mount(AdminSubscriptionsView, {
    global: {
      stubs: {
        AppLayout: defineComponent({ template: '<main><slot /></main>' }),
        Icon: true
      }
    }
  })
}

describe('AdminSubscriptionsView model billing removal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    plans.mockResolvedValue({ items: [
      { id: 'free', plan_key: 'free', name: '免费会员', custom_model_enabled: false, max_devices: 2, enabled: true },
      { id: 'svip', plan_key: 'svip', name: 'SVIP会员', custom_model_enabled: true, max_devices: 5, enabled: true }
    ] })
  })

  it('shows the single free membership and custom-service entitlement without billing controls', async () => {
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.text()).toContain('免费会员')
    expect(wrapper.text()).toContain('SVIP会员')
    expect(wrapper.text()).toContain('自定义服务')
    expect(wrapper.text()).toContain('未启用')
    expect(wrapper.text()).toContain('已启用')
    expect(wrapper.text()).not.toMatch(/充值|点数|订单|价格/)
    wrapper.unmount()
  })
})
