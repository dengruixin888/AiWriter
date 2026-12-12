<template>
  <AppLayout>
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ t('admin.models.title') }}</h1>
          <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">{{ t('admin.models.description') }}</p>
        </div>
        <button class="btn btn-secondary" :disabled="loading" :title="t('models.refresh')" @click="load">
          <Icon name="refresh" size="md" :class="loading ? 'animate-spin' : ''" />
          <span class="sr-only">{{ t('models.refresh') }}</span>
        </button>
      </div>

      <div v-if="error" class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300">
        {{ error }}
      </div>

      <section class="space-y-4">
        <div class="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-900">
          <label class="min-w-64 flex-1">
            <span class="input-label">{{ t('models.search') }}</span>
            <input v-model="search" class="input" :placeholder="t('models.searchPlaceholder')" />
          </label>
          <label class="min-w-44">
            <span class="input-label">{{ t('models.categoryFilter') }}</span>
            <select v-model="categoryFilter" class="input">
              <option value="">{{ t('models.allCategories') }}</option>
              <option v-for="category in categories" :key="category.categoryKey" :value="category.categoryKey">{{ category.displayName }}</option>
            </select>
          </label>
        </div>

        <form class="grid grid-cols-1 items-end gap-3 rounded-lg border border-gray-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-900 sm:grid-cols-2 xl:grid-cols-4" @submit.prevent="savePricing">
          <label><span class="input-label">{{ t('models.baselineInputPrice') }}</span><input v-model.number="pricingForm.baselineInputPricePerMillion" class="input" type="number" min="0.00000001" step="0.00000001" required /></label>
          <label><span class="input-label">{{ t('models.baselineOutputPrice') }}</span><input v-model.number="pricingForm.baselineOutputPricePerMillion" class="input" type="number" min="0.00000001" step="0.00000001" required /></label>
          <label><span class="input-label">{{ t('models.conversionMultiplier') }}</span><input v-model.number="pricingForm.conversionMultiplier" class="input" type="number" min="0.0001" max="1000000" step="0.0001" required /></label>
          <button class="btn btn-primary" type="submit" :disabled="savingPricing">{{ savingPricing ? t('models.saving') : t('models.savePricing') }}</button>
          <p class="text-xs text-gray-500 dark:text-dark-400 sm:col-span-2 xl:col-span-4">{{ t('models.currencyHint') }}</p>
        </form>

        <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
          <div class="border-b border-gray-100 px-5 py-3 text-sm text-gray-500 dark:border-dark-700 dark:text-dark-400">{{ t('models.modelCount', { count: filteredItems.length }) }}</div>
          <table class="min-w-full text-left text-sm">
            <thead class="bg-gray-50 text-xs text-gray-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                <th class="px-5 py-3 font-semibold">{{ t('models.model') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.category') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.officialPrices') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.multiplier') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.status') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.source') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.updatedAt') }}</th>
                <th class="px-5 py-3 font-semibold">{{ t('models.actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-dark-800">
              <tr v-if="loading"><td colspan="8" class="px-5 py-10 text-center text-gray-500 dark:text-dark-400">{{ t('models.loading') }}</td></tr>
              <tr v-else-if="!filteredItems.length"><td colspan="8" class="px-5 py-10 text-center text-gray-500 dark:text-dark-400">{{ t('models.empty') }}</td></tr>
              <tr v-for="item in filteredItems" v-else :key="item.modelKey" class="hover:bg-gray-50 dark:hover:bg-dark-800/50">
                <td class="px-5 py-3">
                  <div class="flex items-center gap-3">
                    <ModelIcon :item="item" :category="categoryByKey(item.categoryKey)" />
                    <div class="min-w-0">
                      <div class="flex min-w-0 items-center gap-2"><span class="truncate font-medium text-gray-900 dark:text-white">{{ item.displayName }}</span><span v-if="item.selected" class="shrink-0 text-xs font-medium text-primary-600 dark:text-primary-400">{{ t('models.selected') }}</span></div>
                      <div class="truncate font-mono text-xs text-gray-400" :title="item.modelKey">{{ item.modelKey }}</div>
                    </div>
                  </div>
                </td>
                <td class="px-5 py-3">{{ item.categoryName }}</td>
                <td class="px-5 py-3 text-xs text-gray-600 dark:text-dark-300"><div>{{ t('models.inputPriceShort') }} {{ formatPrice(item.inputPricePerMillion) }}</div><div>{{ t('models.outputPriceShort') }} {{ formatPrice(item.outputPricePerMillion) }}</div></td>
                <td class="px-5 py-3 font-mono">{{ Number(item.multiplier).toFixed(4) }}x</td>
                <td class="px-5 py-3">
                  <label class="inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" role="switch" :checked="item.enabled" :disabled="togglingKey === item.modelKey" :aria-label="t('models.toggleModel', { model: item.displayName })" @change="toggleModel(item)" />
                    <span class="text-xs text-gray-500 dark:text-dark-400">{{ item.enabled ? t('models.enabled') : t('models.disabled') }}</span>
                  </label>
                </td>
                <td class="px-5 py-3 text-xs text-gray-500 dark:text-dark-400">{{ item.configured ? t('models.sourceConfig') : t('models.sourceInferred') }}</td>
                <td class="px-5 py-3 text-gray-500 dark:text-dark-400">{{ formatDate(item.updatedAt) }}</td>
                <td class="px-5 py-3"><button class="btn btn-secondary btn-sm" @click="openModelEditor(item)"><Icon name="edit" size="sm" class="mr-1" />{{ t('models.editModel') }}</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="space-y-4">
        <div>
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white">{{ t('models.categoriesTitle') }}</h2>
          <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">{{ t('models.categoriesDescription') }}</p>
        </div>
        <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
          <table class="min-w-full text-left text-sm">
            <thead class="bg-gray-50 text-xs text-gray-500 dark:bg-dark-800 dark:text-dark-400">
              <tr><th class="px-5 py-3 font-semibold">{{ t('models.category') }}</th><th class="px-5 py-3 font-semibold">{{ t('models.icon') }}</th><th class="px-5 py-3 font-semibold">{{ t('models.sortOrder') }}</th><th class="px-5 py-3 font-semibold">{{ t('models.preview') }}</th><th class="px-5 py-3 font-semibold">{{ t('models.actions') }}</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-dark-800">
              <tr v-if="!categories.length"><td colspan="5" class="px-5 py-8 text-center text-gray-500">{{ t('models.noCategories') }}</td></tr>
              <tr v-for="category in categories" v-else :key="category.categoryKey" class="hover:bg-gray-50 dark:hover:bg-dark-800/50">
                <td class="px-5 py-3"><div class="font-medium text-gray-900 dark:text-white">{{ category.displayName }}</div><div class="font-mono text-xs text-gray-400">{{ category.categoryKey }}</div></td>
                <td class="px-5 py-3 font-mono text-xs">{{ category.iconKey }}</td>
                <td class="px-5 py-3">{{ category.sortOrder }}</td>
                <td class="px-5 py-3"><ModelIcon :category="category" /></td>
                <td class="px-5 py-3"><button class="btn btn-secondary btn-sm" @click="openCategoryEditor(category)"><Icon name="edit" size="sm" class="mr-1" />{{ t('models.editModel') }}</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <BaseDialog :show="showModelDialog" :title="t('models.editModel')" width="normal" @close="showModelDialog = false">
      <form class="space-y-4" @submit.prevent="saveModel">
        <div class="rounded-md bg-gray-50 p-3 font-mono text-sm text-gray-700 dark:bg-dark-800 dark:text-dark-200">{{ modelForm.modelKey }}</div>
        <label><span class="input-label">{{ t('models.displayName') }}</span><input v-model="modelForm.displayName" class="input" required maxlength="200" /></label>
        <label><span class="input-label">{{ t('models.category') }}</span><select v-model="modelForm.categoryKey" class="input" required><option v-for="category in categories" :key="category.categoryKey" :value="category.categoryKey">{{ category.displayName }}</option></select></label>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label><span class="input-label">{{ t('models.inputPrice') }}</span><input v-model="modelForm.inputPricePerMillion" class="input" type="number" min="0" step="0.00000001" :placeholder="t('models.useBaseline')" /></label>
          <label><span class="input-label">{{ t('models.outputPrice') }}</span><input v-model="modelForm.outputPricePerMillion" class="input" type="number" min="0" step="0.00000001" :placeholder="t('models.useBaseline')" /></label>
        </div>
        <label><span class="input-label">{{ t('models.multiplier') }}</span><input v-model.number="modelForm.multiplier" class="input" type="number" min="0.01" max="100" step="0.0001" required /></label>
        <label class="flex items-center gap-2 text-sm"><input v-model="modelForm.enabled" type="checkbox" />{{ t('models.enableModel') }}</label>
        <div class="flex justify-end gap-2"><button type="button" class="btn btn-secondary" @click="showModelDialog = false">{{ t('models.cancel') }}</button><button type="submit" class="btn btn-primary" :disabled="savingModel">{{ savingModel ? t('models.saving') : t('models.save') }}</button></div>
      </form>
    </BaseDialog>

    <BaseDialog :show="showCategoryDialog" :title="t('models.categoriesTitle')" width="normal" @close="showCategoryDialog = false">
      <form class="space-y-4" @submit.prevent="saveCategory">
        <div class="rounded-lg bg-gray-50 p-3 font-mono text-sm text-gray-600 dark:bg-dark-800 dark:text-dark-300">{{ categoryForm.categoryKey }}</div>
        <label><span class="input-label">{{ t('models.categoryName') }}</span><input v-model="categoryForm.displayName" class="input" required maxlength="100" /></label>
        <label><span class="input-label">{{ t('models.icon') }}</span><select v-model="categoryForm.iconKey" class="input"><option v-for="option in iconOptions" :key="option.key" :value="option.key">{{ option.label }}</option></select></label>
        <label><span class="input-label">{{ t('models.iconUrl') }}</span><input v-model="categoryForm.iconUrl" class="input" type="url" :placeholder="t('models.iconUrlPlaceholder')" /><span class="input-hint">{{ t('models.iconUrlHint') }}</span></label>
        <label><span class="input-label">{{ t('models.sortOrder') }}</span><input v-model.number="categoryForm.sortOrder" class="input" type="number" min="0" step="1" required /></label>
        <div class="flex items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-dark-700"><span class="text-xs text-gray-500">{{ t('models.preview') }}</span><ModelIcon :category="categoryFormPreview" /></div>
        <div class="flex justify-end gap-2"><button type="button" class="btn btn-secondary" @click="showCategoryDialog = false">{{ t('models.cancel') }}</button><button type="submit" class="btn btn-primary" :disabled="savingCategory">{{ savingCategory ? t('models.saving') : t('models.saveCategory') }}</button></div>
      </form>
    </BaseDialog>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppLayout from '@/components/layout/AppLayout.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Icon from '@/components/icons/Icon.vue'
import ModelIcon from '@/components/admin/ModelIcon.vue'
import { useAppStore } from '@/stores/app'
import modelManagementAPI, { type ModelCategoryConfig, type ModelManagementItem } from '@/api/admin/modelManagement'

const { t } = useI18n()
const appStore = useAppStore()
const loading = ref(false)
const error = ref('')
const search = ref('')
const categoryFilter = ref('')
const items = ref<ModelManagementItem[]>([])
const categories = ref<ModelCategoryConfig[]>([])
const showModelDialog = ref(false)
const showCategoryDialog = ref(false)
const editingModel = ref<ModelManagementItem | null>(null)
const savingModel = ref(false)
const savingPricing = ref(false)
const savingCategory = ref(false)
const togglingKey = ref('')
const modelForm = reactive({ modelKey: '', displayName: '', categoryKey: 'other', multiplier: 1, inputPricePerMillion: '', outputPricePerMillion: '', enabled: true })
const pricingForm = reactive({ baselineInputPricePerMillion: 1, baselineOutputPricePerMillion: 1, conversionMultiplier: 100 })
const categoryForm = reactive({ categoryKey: '', displayName: '', iconKey: 'default', iconUrl: '', sortOrder: 0 })

const iconOptions = computed(() => [
  { key: 'default', label: t('models.iconDefault') }, { key: 'openai', label: t('models.iconOpenai') },
  { key: 'claude', label: t('models.iconClaude') }, { key: 'grok', label: t('models.iconGrok') },
  { key: 'gemini', label: t('models.iconGemini') }, { key: 'deepseek', label: t('models.iconDeepseek') },
  { key: 'zhipu', label: t('models.iconZhipu') }, { key: 'qwen', label: t('models.iconQwen') },
  { key: 'kimi', label: t('models.iconKimi') }, { key: 'doubao', label: t('models.iconDoubao') },
  { key: 'minimax', label: t('models.iconMinimax') }, { key: 'xai', label: t('models.iconXai') }
])
const filteredItems = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return items.value.filter((item) => {
    if (categoryFilter.value && item.categoryKey !== categoryFilter.value) return false
    return !needle || item.modelKey.toLowerCase().includes(needle) || item.displayName.toLowerCase().includes(needle)
  }).sort((left, right) => Number(right.selected) - Number(left.selected))
})
const categoryFormPreview = computed<ModelCategoryConfig>(() => ({ categoryKey: categoryForm.categoryKey, displayName: categoryForm.displayName, iconKey: categoryForm.iconKey, iconUrl: categoryForm.iconUrl || null, sortOrder: categoryForm.sortOrder, updatedAt: null }))

function categoryByKey(key: string) { return categories.value.find((category) => category.categoryKey === key) }
function formatDate(value: unknown) { if (!value) return '—'; const date = new Date(String(value)); return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString() }
function formatPrice(value: number | null) { return value == null ? t('models.useBaseline') : Number(value).toLocaleString(undefined, { maximumFractionDigits: 8 }) }
function optionalPrice(value: string | number) { if (value === '' || (typeof value === 'string' && value.trim() === '')) return null; const parsed = Number(value); return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN }
async function load() {
  loading.value = true; error.value = ''
  try {
    const result = await modelManagementAPI.list()
    items.value = result.items
    categories.value = result.categories
    pricingForm.baselineInputPricePerMillion = result.pricing.baselineInputPricePerMillion
    pricingForm.baselineOutputPricePerMillion = result.pricing.baselineOutputPricePerMillion
    pricingForm.conversionMultiplier = result.pricing.conversionMultiplier
  }
  catch (cause) { error.value = cause instanceof Error ? cause.message : t('models.loadFailed') }
  finally { loading.value = false }
}
function openModelEditor(item: ModelManagementItem) {
  editingModel.value = item
  modelForm.modelKey = item?.modelKey || ''
  modelForm.displayName = item?.displayName || ''
  modelForm.categoryKey = item?.categoryKey || categories.value[0]?.categoryKey || 'other'
  modelForm.multiplier = item?.multiplier ?? 1
  modelForm.inputPricePerMillion = item?.inputPricePerMillion == null ? '' : String(item.inputPricePerMillion)
  modelForm.outputPricePerMillion = item?.outputPricePerMillion == null ? '' : String(item.outputPricePerMillion)
  modelForm.enabled = item?.enabled ?? true
  showModelDialog.value = true
}
async function saveModel() {
  const key = modelForm.modelKey.trim()
  const inputPrice = optionalPrice(modelForm.inputPricePerMillion)
  const outputPrice = optionalPrice(modelForm.outputPricePerMillion)
  if (!key || !Number.isFinite(modelForm.multiplier) || modelForm.multiplier < 0.01 || modelForm.multiplier > 100
    || Number.isNaN(inputPrice) || Number.isNaN(outputPrice)) { appStore.showError(t('models.invalidModel')); return }
  savingModel.value = true
  try { await modelManagementAPI.updateModel(key, { displayName: modelForm.displayName.trim() || key, categoryKey: modelForm.categoryKey, multiplier: modelForm.multiplier, inputPricePerMillion: inputPrice, outputPricePerMillion: outputPrice, enabled: modelForm.enabled }); appStore.showSuccess(t('models.saved')); showModelDialog.value = false; await load() }
  catch (cause) { appStore.showError(cause instanceof Error ? cause.message : t('models.saveFailed')) }
  finally { savingModel.value = false }
}
async function savePricing() {
  if (!Number.isFinite(pricingForm.baselineInputPricePerMillion) || pricingForm.baselineInputPricePerMillion <= 0
    || !Number.isFinite(pricingForm.baselineOutputPricePerMillion) || pricingForm.baselineOutputPricePerMillion <= 0
    || !Number.isFinite(pricingForm.conversionMultiplier) || pricingForm.conversionMultiplier <= 0) {
    appStore.showError(t('models.invalidPricing'))
    return
  }
  savingPricing.value = true
  try {
    const saved = await modelManagementAPI.updatePricing({
      baselineInputPricePerMillion: pricingForm.baselineInputPricePerMillion,
      baselineOutputPricePerMillion: pricingForm.baselineOutputPricePerMillion,
      conversionMultiplier: pricingForm.conversionMultiplier
    })
    pricingForm.baselineInputPricePerMillion = saved.baselineInputPricePerMillion
    pricingForm.baselineOutputPricePerMillion = saved.baselineOutputPricePerMillion
    pricingForm.conversionMultiplier = saved.conversionMultiplier
    appStore.showSuccess(t('models.pricingSaved'))
  } catch (cause) { appStore.showError(cause instanceof Error ? cause.message : t('models.saveFailed')) }
  finally { savingPricing.value = false }
}
async function toggleModel(item: ModelManagementItem) {
  if (togglingKey.value) return
  togglingKey.value = item.modelKey
  try {
    await modelManagementAPI.updateModel(item.modelKey, {
      displayName: item.displayName,
      categoryKey: item.categoryKey,
      multiplier: item.multiplier,
      inputPricePerMillion: item.inputPricePerMillion,
      outputPricePerMillion: item.outputPricePerMillion,
      enabled: !item.enabled
    })
    item.enabled = !item.enabled
    appStore.showSuccess(item.enabled ? t('models.saved') : t('models.disabledSaved'))
  } catch (cause) {
    appStore.showError(cause instanceof Error ? cause.message : t('models.saveFailed'))
  } finally {
    togglingKey.value = ''
  }
}
function openCategoryEditor(category: ModelCategoryConfig) { categoryForm.categoryKey = category.categoryKey; categoryForm.displayName = category.displayName; categoryForm.iconKey = category.iconKey; categoryForm.iconUrl = category.iconUrl || ''; categoryForm.sortOrder = category.sortOrder; showCategoryDialog.value = true }
async function saveCategory() {
  savingCategory.value = true
  try { await modelManagementAPI.updateCategory(categoryForm.categoryKey, { displayName: categoryForm.displayName.trim(), iconKey: categoryForm.iconKey, iconUrl: categoryForm.iconUrl.trim() || null, sortOrder: categoryForm.sortOrder }); appStore.showSuccess(t('models.categorySaved')); showCategoryDialog.value = false; await load() }
  catch (cause) { appStore.showError(cause instanceof Error ? cause.message : t('models.categorySaveFailed')) }
  finally { savingCategory.value = false }
}

onMounted(load)
</script>
