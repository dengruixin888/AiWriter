<template>
  <div class="console-app" :class="{ 'sidebar-is-collapsed': sidebarCollapsed }">
    <a href="#console-main" class="console-skip-link">跳到主要内容</a>
    <AppSidebar />
    <div class="console-shell">
      <AppHeader />
      <main id="console-main" class="console-content" tabindex="-1"><slot /></main>
    </div>
  </div>
</template>

<script setup lang="ts">
import '@/styles/onboarding.css'
import { computed, onMounted } from 'vue'
import { useAppStore } from '@/stores'
import { useAuthStore } from '@/stores/auth'
import { useOnboardingTour } from '@/composables/useOnboardingTour'
import { useOnboardingStore } from '@/stores/onboarding'
import AppSidebar from './AppSidebar.vue'
import AppHeader from './AppHeader.vue'

const appStore = useAppStore()
const authStore = useAuthStore()
const sidebarCollapsed = computed(() => appStore.sidebarCollapsed)
const { replayTour } = useOnboardingTour({ storageKey: authStore.isAdmin ? 'admin_guide' : 'user_guide', autoStart: false })
const onboardingStore = useOnboardingStore()
onMounted(() => { onboardingStore.setReplayCallback(replayTour) })
defineExpose({ replayTour })
</script>

<style scoped>
.console-app { min-height:100vh; background:#f5f3ee; color:#303338; }
.console-shell { min-height:100vh; margin-left:240px; transition:margin-left .2s; min-width:0; }
.sidebar-is-collapsed .console-shell { margin-left:76px; }
.console-content { padding:32px; min-width:0; max-width:1700px; margin:0 auto; outline:none; }
.console-skip-link { position:fixed; top:-60px; left:260px; z-index:100; padding:10px 18px; border-radius:7px; background:#b75b35; color:white; }
.console-skip-link:focus { top:12px; }
.dark .console-app { background:#1e2126; color:#e4dfd7; }
@media(min-width:1600px) { .console-content { padding:38px 44px; } }
@media(max-width:1023px) { .console-shell,.sidebar-is-collapsed .console-shell { margin-left:0; }.console-content { padding:24px 20px; }.console-skip-link { left:20px; } }
@media(max-width:640px) { .console-content { padding:22px 16px; } }
@media(prefers-reduced-motion:reduce) { .console-shell { transition:none; } }
</style>