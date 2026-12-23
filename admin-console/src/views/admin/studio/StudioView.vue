<script setup lang="ts">
import { computed,ref } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useAccess } from '@/api/admin/studio'
import Icon from '@/components/icons/Icon.vue'
import WorkQueue from './WorkQueue.vue'
import TeamAccess from './TeamAccess.vue'
import ReviewCenter from './ReviewCenter.vue'
import CommercePanel from './CommercePanel.vue'
import PaymentOperations from './PaymentOperations.vue'
import './studio.css'

const route=useRoute()
const access=useAccess()
const page=computed(()=>String(route.meta.studio))
const revision=ref(0)
const today = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())
const descriptions: Record<string, string> = {
  ops: '让每一次创作，都得到妥善的支持。',
  support: '跟进作者的每一个问题，记录完整的处理过程。',
  community: '发现值得分享的创作方法，让好内容被更多作者看见。',
  reports: '核实公开内容，维护有序、友好的作者社区。',
  models: '管理模型线路、用量与价格，了解每一次调用。',
  billing: '在这里管理会员权益、订单与积分记录。',
  payment: '配置支付渠道，跟进订单、权益发放与退款进度。',
  reviews: '查看业务申请，并在操作生效前完成复核。',
  team: '分配清晰的职责，让团队协作有据可循。'
}
const description = computed(() => descriptions[page.value] || '管理创作服务与日常运营。')
</script>
<template>
  <AppLayout>
    <div class="studio" :class="{ 'studio-dashboard': page === 'ops' }">
      <header class="studio-page-heading">
        <div class="studio-heading-copy">
          <div class="studio-eyebrow">{{ page === 'ops' ? 'YOUR DAILY WORKSPACE' : 'AIWRITER CONSOLE' }}<span></span>{{ today }}</div>
          <h1>{{ page === 'ops' ? '工作台' : route.meta.title }}</h1>
          <p>{{ description }}</p>
        </div>
        <button class="studio-refresh" @click="access.error ? $router.go(0) : revision++"><Icon name="refresh" size="sm"/>刷新数据</button>
      </header>
      <p v-if="access.error" role="alert">{{access.error}}</p>
      <component v-else-if="access.data" :is="page==='team'?TeamAccess:page==='reviews'?ReviewCenter:page==='payment'?PaymentOperations:['models','billing'].includes(page)?CommercePanel:WorkQueue" :key="page+revision+route.fullPath" v-bind="['team','reviews','payment'].includes(page) ? {} : { page }"/>
      <div v-else class="studio-loading" role="status"><span></span>正在准备你的工作空间</div>
    </div>
  </AppLayout>
</template>
