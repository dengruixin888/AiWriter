import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ModelManagementView from '@/views/admin/ModelManagementView.vue'

const { list, updateModel, updatePricing, updateCategory, showSuccess, showError } = vi.hoisted(() => ({
  list: vi.fn(),
  updateModel: vi.fn(),
  updatePricing: vi.fn(),
  updateCategory: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn()
}))

vi.mock('@/api/admin/modelManagement', () => ({
  default: { list, updateModel, updatePricing, updateCategory }
}))

vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showSuccess, showError }) }))

vi.mock('vue-i18n', async () => ({
  ...await vi.importActual<typeof import('vue-i18n')>('vue-i18n'),
  useI18n: () => ({ t: (key: string) => key })
}))

const categories = [{ categoryKey: 'openai', displayName: 'OpenAI', iconKey: 'openai', iconUrl: null, sortOrder: 1, updatedAt: null }]
const selectedModel = { modelKey: 'z-model', displayName: 'Z Model', categoryKey: 'openai', categoryName: 'OpenAI', iconKey: 'openai', iconUrl: null, multiplier: 1.25, inputPricePerMillion: 2, outputPricePerMillion: 8, enabled: true, selected: true, source: 'provider', configured: true, updatedAt: null }
const otherModel = { ...selectedModel, modelKey: 'a-model', displayName: 'A Model', multiplier: 1, inputPricePerMillion: null, outputPricePerMillion: null, selected: false }
const pricing = { baselineInputPricePerMillion: 0.5, baselineOutputPricePerMillion: 1, conversionMultiplier: 100 }

function mountView() {
  return mount(ModelManagementView, {
    global: {
      stubs: {
        AppLayout: defineComponent({ template: '<main><slot /></main>' }),
        BaseDialog: defineComponent({ props: ['show'], template: '<section v-if="show"><slot /></section>' }),
        Icon: true,
        ModelIcon: true
      }
    }
  })
}

describe('ModelManagementView pricing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    list.mockResolvedValue({ items: [otherModel, selectedModel], categories, pricing })
    updateModel.mockResolvedValue(selectedModel)
    updatePricing.mockResolvedValue(pricing)
    updateCategory.mockResolvedValue(categories[0])
  })

  it('keeps the selected model first and refreshes from the live catalog', async () => {
    const wrapper = mountView()
    await flushPromises()
    const modelRows = wrapper.findAll('tbody').at(0)!.findAll('tr')
    expect(modelRows[0].text()).toContain('z-model')
    expect(modelRows[0].text()).toContain('models.selected')

    list.mockResolvedValueOnce({ items: [selectedModel], categories, pricing })
    await wrapper.find('button[title="models.refresh"]').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('tbody').at(0)!.findAll('tr')).toHaveLength(1)
    wrapper.unmount()
  })

  it('saves fractional model multipliers and nullable official prices from the model editor', async () => {
    const wrapper = mountView()
    await flushPromises()
    await wrapper.findAll('tbody').at(0)!.find('button').trigger('click')
    await flushPromises()
    await wrapper.find('input[placeholder="models.useBaseline"]').setValue('2.125')
    await wrapper.findAll('input[placeholder="models.useBaseline"]').at(1)!.setValue('8.75')
    await wrapper.find('input[min="0.01"]').setValue('1.1255')
    await wrapper.findAll('form').at(1)!.trigger('submit')
    await flushPromises()

    expect(updateModel).toHaveBeenCalledWith('z-model', {
      displayName: 'Z Model', categoryKey: 'openai', multiplier: 1.1255,
      inputPricePerMillion: 2.125, outputPricePerMillion: 8.75, enabled: true
    })
    wrapper.unmount()
  })

  it('saves baseline prices and the conversion multiplier', async () => {
    const wrapper = mountView()
    await flushPromises()
    const pricingForm = wrapper.findAll('form').at(0)!
    await pricingForm.findAll('input[type="number"]')[0].setValue('0.25')
    await pricingForm.findAll('input[type="number"]')[1].setValue('1.5')
    await pricingForm.findAll('input[type="number"]')[2].setValue('100')
    await pricingForm.trigger('submit')
    await flushPromises()

    expect(updatePricing).toHaveBeenCalledWith({ baselineInputPricePerMillion: 0.25, baselineOutputPricePerMillion: 1.5, conversionMultiplier: 100 })
    expect(showSuccess).toHaveBeenCalledWith('models.pricingSaved')
    wrapper.unmount()
  })
})
