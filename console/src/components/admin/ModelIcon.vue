<template>
  <span class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-xs font-semibold text-gray-500 dark:bg-dark-800 dark:text-dark-300">
    <img v-if="activeImage" :src="activeImage" :alt="label" class="h-6 w-6 object-contain" @error="onImageError" />
    <span v-else>{{ label.slice(0, 1).toUpperCase() || '?' }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ModelCategoryConfig, ModelManagementItem } from '@/api/admin/modelManagement'

const props = defineProps<{ item?: ModelManagementItem | null; category?: ModelCategoryConfig | null }>()
const activeImage = ref('')
const label = computed(() => props.category?.displayName || props.item?.displayName || props.item?.categoryName || '?')
const iconKey = computed(() => props.category?.iconKey || props.item?.iconKey || 'default')
const localImage = computed(() => {
  if (iconKey.value === 'default') return ''
  const assetKey = iconKey.value === 'grok' ? 'xai' : iconKey.value
  return `/model-icons/${encodeURIComponent(assetKey)}.svg`
})
const imageSrc = computed(() => {
  if (props.category?.iconUrl || props.item?.iconUrl) return props.category?.iconUrl || props.item?.iconUrl || ''
  return localImage.value
})
watch(imageSrc, (value) => { activeImage.value = value }, { immediate: true })
function onImageError(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  if (localImage.value && image.src !== new URL(localImage.value, window.location.href).href) {
    activeImage.value = localImage.value
    return
  }
  activeImage.value = ''
}
</script>
