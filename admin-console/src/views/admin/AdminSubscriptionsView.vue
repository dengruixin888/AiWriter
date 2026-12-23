<template>
  <AppLayout>
    <div class="membership-page">
      <ConsolePageHeading title="会员权益" eyebrow="MEMBERS / MEMBERSHIP" description="查看会员方案、设备额度与自定义服务资格。">
        <button class="btn btn-secondary" :disabled="loading" @click="loadPlan"><Icon name="refresh" size="sm" :class="{ 'animate-spin': loading }" />刷新方案</button>
      </ConsolePageHeading>
      <div v-if="error" class="plan-error" role="alert">{{ error }}</div>
      <div v-if="loading && !plans.length" class="plan-loading" role="status">正在加载会员方案…</div>
      <template v-else-if="plans.length">
        <div class="plan-grid">
          <article v-for="(item, index) in plans" :key="item.id || item.plan_key" class="plan-sheet" :class="{ 'plan-sheet-extended': item.custom_model_enabled }">
            <div class="plan-top"><span class="plan-number">0{{ index + 1 }}</span><span class="plan-state" :class="{ enabled: item.enabled }">{{ item.enabled ? '已启用' : '已停用' }}</span></div>
            <div class="plan-title"><span>{{ item.plan_key.toUpperCase() }}</span><h2>{{ item.name }}</h2><p>{{ item.custom_model_enabled ? '支持接入作者自己的模型服务。' : '提供基础写作与作品管理功能。' }}</p></div>
            <dl>
              <div><dt>设备数量</dt><dd>{{ item.max_devices }} <small>台</small></dd></div>
              <div><dt>自定义模型服务</dt><dd class="plan-feature"><Icon :name="item.custom_model_enabled ? 'check' : 'x'" size="sm" />{{ item.custom_model_enabled ? '支持' : '未启用' }}</dd></div>
            </dl>
            <footer><Icon name="shield" size="sm" /><span>以当前服务端权益配置为准</span></footer>
          </article>
        </div>
        <div class="plan-note"><span>关于模型服务</span><p>自定义服务使用作者配置的服务地址与密钥，会员权益决定该功能是否可用。</p></div>
      </template>
      <div v-else class="plan-loading">还没有可用的会员方案</div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import ConsolePageHeading from '@/components/layout/ConsolePageHeading.vue'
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

<style scoped>
.membership-page{display:grid;gap:24px;max-width:1400px;margin:auto;min-width:0}.plan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:22px;max-width:1080px}.plan-sheet{background:var(--console-surface);border:1px solid var(--console-line);border-radius:10px;overflow:hidden;min-width:0}.plan-top{display:flex;align-items:center;justify-content:space-between;padding:22px 26px 0}.plan-number{font-family:var(--console-serif);font-size:23px;color:#b6ad9e}.plan-state{font-size:11px;border:1px solid var(--console-line);border-radius:4px;padding:3px 8px;color:var(--console-muted)}.plan-state.enabled{color:#51705b;background:#edf2ec;border-color:#dce5d8}.plan-title{padding:24px 26px 28px}.plan-title>span{font-size:10px;letter-spacing:.16em;color:var(--console-accent);font-weight:600}.plan-title h2{margin-top:12px;font-family:var(--console-serif);font-size:29px;font-weight:500;line-height:1.4}.plan-title p{color:var(--console-muted);font-size:12px;margin-top:10px;line-height:1.8}.plan-sheet dl{margin:0 26px;border-top:1px solid var(--console-line)}.plan-sheet dl>div{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--console-line);padding:18px 0;gap:10px}.plan-sheet dt{font-size:12px;color:var(--console-muted)}.plan-sheet dd{font-size:24px;font-variant-numeric:tabular-nums}.plan-sheet dd small{font-size:12px;color:var(--console-muted)}.plan-sheet dd.plan-feature{display:flex;align-items:center;gap:6px;font-size:13px}.plan-sheet footer{display:flex;align-items:center;gap:8px;color:var(--console-muted);font-size:11px;padding:22px 26px}.plan-sheet-extended{border-top:3px solid var(--console-accent)}.plan-note{border-left:2px solid var(--console-accent);padding:4px 0 4px 18px;max-width:750px}.plan-note>span{font-size:12px;font-weight:600}.plan-note p{color:var(--console-muted);font-size:12px;margin-top:5px;line-height:1.8}.plan-loading{padding:65px 24px;border:1px dashed var(--console-line);color:var(--console-muted);text-align:center;border-radius:8px}.plan-error{padding:14px 18px;border:1px solid #d9a89e;background:#fcf1ed;color:#9b4835;border-radius:8px;font-size:13px}.dark .plan-state.enabled{background:#29382d;border-color:#3a5040;color:#a7c2a6}
</style>
