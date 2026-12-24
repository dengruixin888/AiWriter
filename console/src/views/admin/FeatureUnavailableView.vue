<template>
  <AppLayout>
  <div class="mx-auto max-w-3xl rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center shadow-sm dark:border-dark-700 dark:bg-dark-900">
    <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-300">W</div>
    <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ title }}</h1>
    <p class="mx-auto mt-3 max-w-xl text-sm leading-6 text-gray-500 dark:text-dark-400">{{ message }}</p>
    <router-link to="/admin/ops" class="btn btn-primary mt-6 inline-flex">返回管理控制台</router-link>
  </div>
  </AppLayout>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
const route = useRoute()
const title = computed(() => String(route.meta.title || '功能模块'))
const message = computed(() => String(route.meta.description || '该模块属于原管理台的专属功能，AiWriter 当前版本未启用。核心用户、作品、模型、技能、任务、订阅和审计能力已迁移。'))
</script>
