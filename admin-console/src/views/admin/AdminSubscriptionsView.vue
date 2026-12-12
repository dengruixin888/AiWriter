<template>
  <AppLayout>
    <div class="space-y-5">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h1 class="text-xl font-semibold text-gray-900 dark:text-white">会员与自定义服务</h1>
          <p class="mt-1 text-sm text-gray-500 dark:text-dark-400">免费会员提供基础功能，SVIP会员开启自定义服务；模型请求始终直连用户配置的服务。</p>
        </div>
        <button class="btn btn-secondary" :disabled="loading" title="刷新" @click="loadPlan">
          <Icon name="refresh" size="md" :class="loading ? 'animate-spin' : ''" />
        </button>
      </div>

      <div v-if="error" class="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300">
        {{ error }}
      </div>

      <div v-if="loading && !plans.length" class="py-10 text-center text-sm text-gray-500">加载中…</div>
      <div v-else-if="plans.length" class="overflow-x-auto border-y border-gray-200 dark:border-dark-700">
        <table class="min-w-full text-left text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th class="px-4 py-3 font-semibold">会员</th>
              <th class="px-4 py-3 font-semibold">自定义服务</th>
              <th class="px-4 py-3 font-semibold">设备数</th>
              <th class="px-4 py-3 font-semibold">状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in plans" :key="item.plan_key" class="text-gray-800 dark:text-gray-200">
              <td class="px-4 py-3 font-medium">{{ item.name }}</td>
              <td class="px-4 py-3">{{ item.custom_model_enabled ? '已启用' : '未启用' }}</td>
              <td class="px-4 py-3">{{ item.max_devices }}</td>
              <td class="px-4 py-3">{{ item.enabled ? '启用' : '停用' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="py-10 text-center text-sm text-gray-500">没有可用的会员方案</div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import Icon from '@/components/icons/Icon.vue'
import { aiwriterAdminAPI, type AiWriterPlan } from '@/api/admin/aiwriter'

const plans = ref<AiWriterPlan[]>([])
const loading = ref(false)
const error = ref('')

async function loadPlan() {
  loading.value = true
  error.value = ''
  try {
    const result = await aiwriterAdminAPI.plans()
    plans.value = result.items
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '会员信息加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(loadPlan)
</script>
