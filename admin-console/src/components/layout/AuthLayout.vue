<template>
  <div class="auth-page">
    <aside class="auth-story" aria-label="品牌介绍">
      <router-link to="/home" class="auth-brand">
        <img v-if="customLogo" :src="customLogo" :alt="siteName" class="auth-custom-logo" />
        <span v-else class="auth-monogram" aria-hidden="true">aw<span>.</span></span>
        <span class="auth-brand-name">{{ siteName }}<small>创作与运营</small></span>
      </router-link>
      <div class="auth-story-content">
        <p class="auth-eyebrow">THE WRITER’S WORKSPACE</p>
        <h1>让创作，<br />井然有序<span>。</span></h1>
        <p class="auth-story-copy">从一个灵感，到一部作品。<br />让内容、团队与每一次创作，在这里相遇。</p>
        <div class="auth-print" aria-hidden="true">
          <div class="auth-print-page"><span>AiWriter / 创作札记</span><i></i><i></i><i></i><i></i><strong>每个故事，<br />都有自己的秩序。</strong><em>01 — WORK IN PROGRESS</em></div>
          <span class="auth-print-index">WRITE<br />WITH<br />INTENTION.</span>
        </div>
      </div>
      <div class="auth-story-footer"><span>{{ siteSubtitle }}</span><span>CREATIVE WORKSPACE</span></div>
    </aside>
    <main class="auth-main">
      <header class="auth-main-header">
        <router-link to="/home" class="auth-mobile-brand"><span class="auth-monogram" aria-hidden="true">aw<span>.</span></span><span>{{ siteName }}</span></router-link>
        <router-link to="/home" class="auth-back">返回首页 <span aria-hidden="true">↗</span></router-link>
      </header>
      <div class="auth-form-wrap">
        <div class="auth-form"><slot /></div>
        <div v-if="$slots.footer" class="auth-form-footer"><slot name="footer" /></div>
      </div>
      <footer class="auth-copyright">&copy; {{ currentYear }} {{ siteName }}<span>为每一次认真创作。</span></footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'

const appStore = useAppStore()
const siteName = computed(() => appStore.siteName || 'AiWriter')
const siteLogo = computed(() => sanitizeUrl(appStore.siteLogo || '', { allowRelative: true, allowDataUrl: true }))
const customLogo = computed(() => siteLogo.value && siteLogo.value !== '/logo.svg' ? siteLogo.value : '')
const siteSubtitle = computed(() => appStore.cachedPublicSettings?.site_subtitle || 'AI 长篇网文写作管理台')
const currentYear = computed(() => new Date().getFullYear())
onMounted(() => { appStore.fetchPublicSettings() })
</script>

<style scoped>
.auth-page{--auth-paper:#f5f3ee;--auth-surface:#fffefa;--auth-ink:#23272f;--auth-muted:#77776f;--auth-line:#e4e0d8;--auth-accent:#b75b35;display:grid;grid-template-columns:minmax(390px,.94fr) minmax(0,1.06fr);min-height:100vh;background:var(--auth-paper);color:var(--auth-ink);font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif}
.auth-story{position:relative;display:flex;flex-direction:column;min-height:100vh;overflow:hidden;background:#23272f;color:#f5f3ee;padding:38px clamp(28px,4.4vw,78px)}
.auth-brand{display:flex;align-items:center;gap:17px;width:fit-content}.auth-monogram{font-family:Georgia,serif;font-weight:700;letter-spacing:-5px;font-size:44px;line-height:1}.auth-monogram>span{color:#db906c;letter-spacing:0}.auth-brand-name{font-size:20px;font-weight:600;letter-spacing:-.5px}.auth-brand-name small{display:block;margin-top:5px;color:#b6b5af;font-size:10px;letter-spacing:3px;font-weight:400}.auth-custom-logo{width:42px;height:42px;object-fit:contain}
.auth-story-content{margin:auto 0;padding:75px 0 60px}.auth-eyebrow{font-size:10px;letter-spacing:3px;color:#c1a48f;margin-bottom:27px}.auth-story h1{font-family:Georgia,"Songti SC","Noto Serif SC",serif;font-size:clamp(35px,4vw,60px);font-weight:400;letter-spacing:2px;line-height:1.42}.auth-story h1>span{color:#d88a62}.auth-story-copy{margin-top:25px;line-height:1.9;font-size:13px;color:#c3c1bb;letter-spacing:.4px}
.auth-print{position:relative;max-width:310px;margin:49px 0 7px;height:188px}.auth-print-page{position:absolute;top:0;left:0;width:210px;height:202px;padding:20px 23px;background:#ebe6dc;color:#464744;transform:rotate(-6deg);border-bottom:6px solid #c8b49a;box-shadow:12px 14px 0 #35383d}.auth-print-page>span{font-size:8px;letter-spacing:1px}.auth-print-page i{display:block;height:1px;background:#c8c2b6;margin-top:10px}.auth-print-page i:nth-of-type(2){width:70%}.auth-print-page i:nth-of-type(3){width:90%}.auth-print-page i:nth-of-type(4){width:45%}.auth-print-page strong{display:block;font-size:18px;font-family:Georgia,"Songti SC",serif;line-height:1.5;margin-top:15px;font-weight:500}.auth-print-page em{display:block;font-size:6px;font-style:normal;letter-spacing:1px;margin-top:13px}.auth-print-index{position:absolute;right:0;bottom:15px;font-size:9px;letter-spacing:2px;line-height:1.8;color:#d0a68c;text-align:right}
.auth-story-footer{display:flex;gap:12px;align-items:center;justify-content:space-between;border-top:1px solid #44464a;padding-top:21px;font-size:10px;color:#a6a49e}.auth-story-footer span:last-child{white-space:nowrap;letter-spacing:1px}
.auth-main{display:flex;min-width:0;flex-direction:column;min-height:100vh;padding:32px clamp(24px,5vw,90px)}.auth-main-header{display:flex;justify-content:flex-end;align-items:center;min-height:40px}.auth-mobile-brand{display:none}.auth-back{font-size:11px;color:var(--auth-muted);display:flex;gap:11px;align-items:center}.auth-back:hover{color:var(--auth-accent)}.auth-back span{font-size:17px}.auth-form-wrap{width:100%;max-width:390px;margin:auto;padding:58px 0}.auth-form-footer{margin-top:30px;padding-top:25px;border-top:1px solid var(--auth-line);font-size:13px}.auth-form-footer :deep(p){color:var(--auth-muted)}.auth-form-footer :deep(a){color:var(--auth-accent);font-weight:600;margin-left:5px}.auth-copyright{display:flex;justify-content:space-between;gap:15px;color:var(--auth-muted);font-size:10px;letter-spacing:.3px}.auth-copyright span{font-size:10px}
.auth-form :deep(h2){font-size:28px;color:var(--auth-ink);letter-spacing:-.7px;font-weight:600;line-height:1.5}.auth-form :deep(.text-center){text-align:left}.auth-form :deep(.input-label){color:var(--auth-ink);font-size:12px;font-weight:500;margin-bottom:9px}.auth-form :deep(.input){background:var(--auth-surface);border:1px solid var(--auth-line);border-radius:5px;box-shadow:none;color:var(--auth-ink);min-height:48px;transition:border-color .15s,box-shadow .15s}.auth-form :deep(.input:focus){border-color:var(--auth-accent);box-shadow:0 0 0 3px #b75b3512;outline:none}.auth-form :deep(.input:disabled){opacity:.6;cursor:wait}.auth-form :deep(.input-error){border-color:#b94c43}.auth-form :deep(.input::placeholder){color:#a1a097;font-size:12px}.auth-form :deep(.btn){min-height:46px;border-radius:5px;box-shadow:none;font-size:13px}.auth-form :deep(.btn-primary){background:var(--auth-accent);border:1px solid var(--auth-accent);color:#fffefa}.auth-form :deep(.btn-primary:hover:not(:disabled)){background:#9b482a}.auth-form :deep(.btn-secondary){background:var(--auth-surface);border:1px solid var(--auth-line);color:var(--auth-ink)}.auth-form :deep(.text-gray-500){color:var(--auth-muted)}.auth-form :deep(a){color:var(--auth-accent)}.auth-form :deep(.text-primary-600){color:var(--auth-accent)}
.dark .auth-page{--auth-paper:#292c31;--auth-surface:#303338;--auth-ink:#eee9df;--auth-muted:#b5b0a5;--auth-line:#484a4c;--auth-accent:#d28b64}
@media(min-width:1500px){.auth-story-content{max-width:470px}}
@media(max-width:900px){.auth-page{grid-template-columns:1fr}.auth-story{display:none}.auth-main{padding:22px 30px;min-height:100svh}.auth-main-header{justify-content:space-between}.auth-mobile-brand{display:flex;align-items:center;gap:14px;font-size:15px;font-weight:600}.auth-mobile-brand .auth-monogram{font-size:34px;letter-spacing:-4px}.auth-form-wrap{padding:56px 0;max-width:410px}.auth-copyright{max-width:410px;width:100%;margin:0 auto}.auth-copyright span{display:none}}
@media(max-width:420px){.auth-main{padding:20px}.auth-form-wrap{padding:46px 0}.auth-form :deep(h2){font-size:26px}}
@media(prefers-reduced-motion:reduce){.auth-form :deep(*){transition:none!important}}
</style>
