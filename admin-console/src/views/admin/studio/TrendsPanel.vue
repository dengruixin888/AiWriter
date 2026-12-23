<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { get, metrics, type Row } from '@/api/admin/studio'
import Icon from '@/components/icons/Icon.vue'
import { useStudio } from './useStudio'

const { run, busy, error } = useStudio()
const days = ref(30)
const series = ref<Row[]>([])
const key = ref('')
const compare = ref(true)
const table = ref(false)
const keys = computed(() => Object.keys(metrics).filter(k => k in (series.value[0] || {})))
const current = computed(() => series.value.slice(days.value))
const previous = computed(() => series.value.slice(0, days.value))
const hasActivity = computed(() => current.value.some(row => Number(row[key.value]) > 0))
const peak = computed(() => Math.max(1, ...(compare.value ? series.value : current.value).map(row => Number(row[key.value]) || 0)))

function sum(rows: Row[], metric: string) {
  if (metric === 'members') return rows[rows.length - 1]?.[metric] ?? null
  return rows.some(row => row[metric] != null) ? rows.reduce((total, row) => total + Number(row[metric] || 0), 0) : null
}
const fmt = (value: number | null) => value == null ? '—' : Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 6 })
function points(rows: Row[]) {
  return rows.map((row, index) => row[key.value] == null ? '' : ((index === 0 || rows[index - 1][key.value] == null) ? 'M' : 'L') + (index * 900 / (days.value - 1)) + ',' + (164 - 150 * row[key.value] / peak.value)).join(' ')
}
function load(period: number) {
  run(async () => {
    const result = await get<Row>('/admin/studio/metrics', { days: period })
    days.value = period
    series.value = result.series
    if (!keys.value.includes(key.value)) key.value = keys.value[0] || ''
  })
}
onMounted(() => load(30))
</script>

<template>
  <section class="trends-panel">
    <header>
      <div><span class="panel-eyebrow">INSIGHTS</span><h2>经营概览</h2></div>
      <div class="period-switch" aria-label="统计周期"><button v-for="period in [7,30,90]" :key="period" :disabled="busy" :class="{ active: days === period }" :aria-pressed="days === period" @click="load(period)">{{ period }} 天</button></div>
    </header>
    <p v-if="error" class="trends-error" role="alert">{{ error }}</p>
    <div v-else-if="busy && !series.length" class="trends-loading" role="status"><div v-for="n in 3" :key="n"></div><p>正在汇总业务数据</p></div>
    <template v-else-if="keys.length">
      <div class="trend-metrics" aria-label="业务指标">
        <button v-for="metric in keys" :key="metric" :class="{ active: metric === key }" :aria-pressed="metric === key" @click="key = metric">
          <span>{{ metrics[metric] }}</span><strong>{{ fmt(sum(current, metric)) }}</strong><small>上期 {{ fmt(sum(previous, metric)) }}</small>
        </button>
      </div>
      <div v-if="current.length" class="trend-body">
        <div class="bar trend-toolbar"><h3>{{ metrics[key] }}<span>每日趋势</span></h3><div class="row"><label><input type="checkbox" v-model="compare">对比上期</label><button class="trend-view" @click="table = !table"><Icon :name="table ? 'chartBar' : 'grid'" size="sm"/>{{ table ? '查看趋势' : '每日明细' }}</button></div></div>
        <div v-if="table" class="trend-table"><table><thead><tr><th>日期</th><th>本期</th><th v-if="compare">上期同期</th></tr></thead><tbody><tr v-for="(row,index) in current" :key="row.day"><td>{{ row.day }}</td><td>{{ fmt(row[key]) }}</td><td v-if="compare">{{ fmt(previous[index]?.[key] ?? null) }}</td></tr></tbody></table></div>
        <div v-else class="trend-chart" :class="{ 'trend-chart-empty': !hasActivity }">
          <div class="chart-scale"><span>{{ fmt(peak) }}</span><span>{{ fmt(peak / 2) }}</span><span>0</span></div>
          <div class="chart-canvas">
            <svg viewBox="0 0 900 175" preserveAspectRatio="none" role="img" :aria-label="metrics[key] + '趋势'">
              <path v-for="y in [14,64,114,164]" :key="y" :d="'M0 ' + y + 'H900'" stroke="var(--line)" stroke-dasharray="3 5"/>
              <path v-if="compare" :d="points(previous)" fill="none" stroke="var(--muted)" stroke-width="1.8" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>
              <path :d="points(current)" fill="none" stroke="var(--accent)" stroke-width="2.4" vector-effect="non-scaling-stroke"/>
              <template v-for="(row,index) in current" :key="row.day"><circle v-if="row[key] != null && hasActivity" :cx="index * 900 / (days - 1)" :cy="164 - 150 * row[key] / peak" r="3" fill="var(--accent)"><title>{{ row.day }} {{ fmt(row[key]) }}</title></circle></template>
            </svg>
            <div v-if="!hasActivity" class="chart-empty-note"><Icon name="chartBar" size="md"/><span>{{ sum(current,key) == null ? '本期暂无已计价用量' : '本期暂无相关记录' }}</span><small>产生业务数据后，趋势将呈现在这里。</small></div>
          </div>
        </div>
        <div v-if="!table" class="chart-footer"><span>{{ current[0].day }}</span><div class="chart-legend"><span><i></i>本期</span><span v-if="compare"><i class="previous"></i>上期</span></div><span>{{ current[current.length-1].day }}</span></div>
        <p class="trend-explanation" v-if="key === 'cost'">按请求发生时的价格估算。本期有 {{ fmt(sum(current,'unpriced')) }} 次请求缺少计价数据，未计入成本。</p>
        <p class="trend-explanation" v-if="key === 'members'">期末有有效付费订单的去重人数。历史订单缺少权益期限时，按 30 天估算。</p>
        <p class="trend-explanation" v-if="key === 'revenue'">人民币实收总额，包含后续退款的订单。</p>
      </div>
    </template>
    <div v-else class="empty trends-no-access"><Icon name="chartBar" size="lg"/><strong>暂无可展示的经营指标</strong><small>获得相应指标权限后，可在这里查看业务趋势。</small></div>
  </section>
</template>