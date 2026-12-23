<script setup lang="ts">
defineProps<{ title: string; description?: string; eyebrow?: string; count?: number }>()
</script>

<template>
  <header class="console-page-heading">
    <div class="heading-copy">
      <span v-if="eyebrow" class="heading-eyebrow">{{ eyebrow }}</span>
      <div class="heading-title-row"><h1>{{ title }}</h1><span v-if="count !== undefined" class="heading-count">{{ count.toLocaleString() }}</span></div>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="heading-actions"><slot /></div>
  </header>
</template>

<style scoped>
.console-page-heading { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-bottom: 8px; padding: 3px 0 22px; border-bottom: 1px solid var(--console-line); }
.heading-copy { min-width: 0; }
.heading-eyebrow { display: block; font-size: 10px; font-weight: 600; letter-spacing: .16em; color: var(--console-accent); margin-bottom: 10px; text-transform: uppercase; }
.heading-title-row { display: flex; align-items: center; gap: 12px; }
h1 { font-family: var(--console-serif); font-size: clamp(26px, 2.4vw, 34px); font-weight: 500; line-height: 1.35; letter-spacing: -.6px; color: var(--console-ink); }
.heading-count { padding: 2px 9px; border: 1px solid var(--console-line); border-radius: 5px; font-size: 12px; color: var(--console-muted); font-variant-numeric: tabular-nums; }
p { margin-top: 8px; max-width: 68ch; font-size: 12px; color: var(--console-muted); line-height: 1.8; }
.heading-actions { display: flex; flex-wrap: wrap; gap: 8px; flex-shrink: 0; }
@media(max-width: 640px) { .console-page-heading { align-items: flex-start; flex-direction: column; gap: 14px; padding-bottom: 18px; } }
</style>
