<script setup lang="ts">
import { computed } from 'vue'
import type { Row } from '@/api/admin/studio'

const props = defineProps<{ row: Row; staff?: Row[]; busy: boolean }>()
const emit = defineEmits<{ change: [value: string | null] }>()
const current = computed(() => props.row.assignee ?? props.row.assignee_user_id ?? '')
const name = computed(() => props.row.assignee_name || (current.value ? '已分派' : '未分派'))

function change(event: Event) {
  const select = event.target as HTMLSelectElement
  const value = select.value
  // Keep the previous selection until the server confirms the change.
  select.value = current.value
  emit('change', value || null)
}
</script>
<template>
  <select v-if="staff" aria-label="负责人" :disabled="busy" :value="current" @change="change">
    <option value="">未分派</option>
    <option v-if="current && !staff.some(s => s.id === current)" :value="current">{{name}}</option>
    <option v-for="s in staff" :key="s.id" :value="s.id">{{s.display_name || s.id}}</option>
  </select>
  <span v-else>{{name}}</span>
</template>
