<script setup>
import { computed, ref, watch } from 'vue'
import { beijingToday } from '../lib/ledger.js'
import { materialComparisons, comparisonTotals } from '../lib/materials.js'
const props = defineProps({ records: Array, draws: Array, drawError: String })
const emit = defineEmits(['select'])
const filter = ref('all')
const limit = ref(20)
const labels = { right: '对', wrong: '错', pending: '待开奖', missing: '待同步' }
const rows = computed(() => materialComparisons(props.records, props.draws, beijingToday()))
const totals = computed(() => comparisonTotals(rows.value))
const filters = computed(() => [{ key: 'all', label: '全部', count: rows.value.length }, ...Object.entries(labels).filter(([key]) => key !== 'missing' || totals.value.missing).map(([key,label]) => ({key,label,count:totals.value[key]}))])
const filtered = computed(() => rows.value.filter(r => filter.value === 'all' || r.status === filter.value))
const percent = n => n === null ? '—' : `${n.toFixed(1)}%`
watch(filter, () => { limit.value = 20 })
</script>

<template>
  <section class="card stats-summary">
    <div class="stats-heading"><h2 class="card-title">一肖平码对错统计</h2><span class="small muted">全部 {{ rows.length }} 期</span></div>
    <p class="small muted subtitle">一肖生肖对照平码＋特码</p>
    <p v-if="drawError || !draws" class="small muted" role="status">{{ drawError ? '开奖号码加载失败，请刷新重试；缺失结果不计为错。' : '开奖号码加载中…' }}</p>
    <div class="metrics"><div class="right"><strong class="digits">{{ totals.right }} <small>期</small></strong><span>对</span></div><div class="wrong"><strong class="digits">{{ totals.wrong }} <small>期</small></strong><span>错</span></div><div class="pending"><strong class="digits">{{ totals.pending }} <small>期</small></strong><span>待开奖</span></div></div>
    <div class="ratio" role="img" :aria-label="totals.matched ? `对的占比 ${percent(totals.rightPercent)}，错的占比 ${percent(totals.wrongPercent)}` : '暂无已匹配数据'"><span v-if="totals.right" class="right-bar" :style="{ width: `${totals.rightPercent}%` }"></span><span v-if="totals.wrong" class="wrong-bar" :style="{ width: `${totals.wrongPercent}%` }"></span></div>
    <div class="ratio-labels"><span>对的占比 <strong class="right digits">{{ percent(totals.rightPercent) }}</strong></span><span>错的占比 <strong class="wrong digits">{{ percent(totals.wrongPercent) }}</strong></span></div>
    <p class="small muted summary-note">已匹配 {{ totals.matched }} 期，待开奖不计入占比<span v-if="totals.missing">；另有 {{ totals.missing }} 期待同步，暂不计入</span></p>
  </section>
  <section class="card stats-list">
    <div class="stats-heading"><h2 class="card-title">逐期明细</h2><span class="small muted">最新在前</span></div>
    <div class="filters" aria-label="对错筛选"><button v-for="f in filters" :key="f.key" class="chip" :class="{on:filter === f.key}" :aria-pressed="filter === f.key" @click="filter = f.key">{{ f.label }} {{ f.count }}</button></div>
    <table><thead><tr><th scope="col">期数 / 日期</th><th scope="col">一肖</th><th scope="col">结果</th></tr></thead><tbody><tr v-for="r in filtered.slice(0, limit)" :key="`${r.year}-${r.issue}`"><td><button class="period-link" :aria-label="`查看 ${r.year} 年第 ${r.issue} 期资料`" @click="emit('select', r)"><strong>第 {{ r.issue }} 期</strong><span class="small muted">{{ r.date }}</span></button></td><td><span class="zodiac">{{ r.zodiac || '—' }}</span></td><td><span class="badge" :class="r.status">{{ r.status === 'right' ? '✓ ' : r.status === 'wrong' ? '× ' : '' }}{{ labels[r.status] }}</span></td></tr></tbody></table>
    <p v-if="!filtered.length" class="empty muted">暂无{{ filter === 'all' ? '' : labels[filter] }}记录</p>
    <button v-if="filtered.length > limit" class="more" @click="limit += 20">查看更多期数 ↓（剩余 {{ filtered.length - limit }} 期）</button>
    <p class="small muted list-note">7 个号码（含特码）中出现该期一肖生肖，即为对。点击期数查看原始资料。</p>
    <p class="small muted list-note">含历史补抓资料，统计仅表示已保存资料与结果的匹配情况。</p>
  </section>
</template>

<style scoped>
.stats-heading { display:flex; align-items:center; justify-content:space-between; gap:10px; }.subtitle { margin:4px 0 14px; }
.metrics { display:grid; grid-template-columns:repeat(3,1fr); text-align:center; margin:18px 0; }.metrics > div + div { border-left:1px solid var(--line); }.metrics strong { display:block; font-size:28px; }.metrics small { font-size:16px; }.metrics span { color:var(--ink-2); font-size:13px; }.right { color:var(--good); }.wrong { color:var(--hot); }.pending { color:var(--accent); }.missing { color:var(--muted); }
.ratio { display:flex; height:14px; border-radius:6px; overflow:hidden; background:var(--line); }.right-bar { background:var(--good); }.wrong-bar { background:var(--hot); }.ratio-labels { display:flex; justify-content:space-between; gap:8px; margin-top:8px; font-size:13px; color:var(--ink-2); }.ratio-labels strong { font-size:17px; }.summary-note { border-top:1px solid var(--line); padding-top:10px; margin:12px 0 0; }
.filters { display:flex; flex-wrap:wrap; gap:6px; margin:14px 0; }.filters button { font-size:12px; padding:6px 10px; }table { width:100%; border-collapse:collapse; font-size:14px; }th { padding:8px; background:var(--surface-2); font-size:12px; color:var(--muted); font-weight:500; }th:first-child { text-align:left; border-radius:8px 0 0 8px; }th:last-child { border-radius:0 8px 8px 0; }td { padding:8px; border-bottom:1px solid var(--line); text-align:center; }td:first-child { text-align:left; width:42%; }.period-link { display:flex; flex-direction:column; border:0; background:none; text-align:left; padding:0; cursor:pointer; min-height:40px; justify-content:center; }.zodiac { display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; background:var(--accent-soft); color:var(--accent); border-radius:7px; font-weight:600; }.badge { display:inline-block; border-radius:20px; padding:3px 10px; font-size:12px; white-space:nowrap; background:var(--surface-2); }.badge.right { background:color-mix(in srgb,var(--good) 12%,var(--surface)); }.badge.wrong { background:var(--hot-soft); }.badge.pending { background:var(--accent-soft); }.more { width:100%; padding:10px; margin-top:12px; border:0; border-radius:8px; background:var(--surface-2); color:var(--ink-2); cursor:pointer; }.list-note { margin:10px 0 0; }.empty { text-align:center; padding:20px; }
@media(max-width:380px) { .stats-heading .card-title { font-size:15px; }.metrics strong { font-size:25px; }.ratio-labels { font-size:12px; }.filters button { padding:6px 8px; } }
</style>
