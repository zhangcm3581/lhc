<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { scoreToUnits } from '../lib/ledger.js'

const props = defineProps({ today: Object, submit: Function })
const emit = defineEmits(['saved'])
const dialog = ref()
const content = ref()
let viewportFrame
function fitViewport() {
  const viewport = window.visualViewport
  const height = viewport?.height || window.innerHeight
  dialog.value?.style.setProperty('--visible-height', `${height}px`)
  dialog.value?.style.setProperty('--visible-center', `${(viewport?.offsetTop || 0) + height / 2}px`)
  cancelAnimationFrame(viewportFrame)
  viewportFrame = requestAnimationFrame(() => {
    const input = dialog.value?.querySelector('input:focus')
    if (!input || !content.value) return
    const box = input.getBoundingClientRect(), area = content.value.getBoundingClientRect()
    if (box.bottom > area.bottom - 12) content.value.scrollTop += box.bottom - area.bottom + 12
    else if (box.top < area.top + 12) content.value.scrollTop -= area.top + 12 - box.top
  })
}
onMounted(() => {
  window.visualViewport?.addEventListener('resize', fitViewport)
  window.visualViewport?.addEventListener('scroll', fitViewport)
  window.addEventListener('resize', fitViewport)
})
onUnmounted(() => {
  window.visualViewport?.removeEventListener('resize', fitViewport)
  window.visualViewport?.removeEventListener('scroll', fitViewport)
  window.removeEventListener('resize', fitViewport)
  cancelAnimationFrame(viewportFrame)
})
const confirming = ref(false)
const zodiac = ref('')
const amount = ref('')
const error = ref('')
const saving = ref(false)
const snapshot = ref({})
const zodiacs = [...'鼠牛虎兔龙蛇马羊猴鸡狗猪']
const units = computed(() => { try { return scoreToUnits(amount.value.trim(), 'win') } catch { return 0 } })
const gain = computed(() => zodiac.value === '马' ? Math.floor((units.value * 7 + 5) / 10) : units.value)
const points = n => (n / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
function open() {
  snapshot.value = { ...props.today }
  zodiac.value = ''; amount.value = ''; error.value = ''; confirming.value = false
  fitViewport()
  dialog.value.showModal()
  nextTick(() => { content.value.scrollTop = 0 })
}
function close() { if (!saving.value) dialog.value.close() }
function confirm() {
  error.value = ''
  if (!zodiac.value) { error.value = '请选择一个生肖'; return }
  try {
    scoreToUnits(amount.value.trim(), 'win')
    dialog.value.querySelector('input')?.blur()
    confirming.value = true
    nextTick(() => { content.value.scrollTop = 0; fitViewport() })
  }
  catch (e) { error.value = e.message }
}
async function save() {
  if (saving.value) return
  saving.value = true; error.value = ''
  try {
    const result = await props.submit({ date: snapshot.value.date, issue: snapshot.value.issue, zodiac: zodiac.value, stake_cents: units.value })
    dialog.value.close(); emit('saved', result.record)
  } catch (e) { error.value = e.message }
  finally { saving.value = false }
}
defineExpose({ open, close })
</script>

<template>
  <dialog ref="dialog" class="challenge-dialog" aria-labelledby="challenge-title" @cancel="saving && $event.preventDefault()" @click="$event.target === dialog && close()">
    <header><h2 id="challenge-title">{{ confirming ? '确认今日挑战' : '今日挑战' }}</h2><button class="close" :disabled="saving" aria-label="关闭今日挑战" @click="close">×</button></header>
    <div ref="content" class="dialog-content">
    <template v-if="!confirming">
      <div class="today"><strong>第 {{ snapshot.issue }} 期 · {{ snapshot.date }}</strong><p>自动使用北京时间当天期数 · 21:30 截止</p></div>
      <form id="challenge-form" @submit.prevent="confirm">
        <div class="label-row"><strong>选择生肖</strong><span>每期选择一个生肖</span></div>
        <div class="zodiacs" role="group" aria-label="选择生肖">
          <button v-for="z in zodiacs" :key="z" type="button" :class="{ selected: zodiac === z }" :aria-pressed="zodiac === z" @click="zodiac = z"><span>{{ z }}</span><small v-if="z === '马'">系数 0.7</small><i v-if="zodiac === z" aria-hidden="true">✓</i></button>
        </div>
        <label for="challenge-score">挑战分</label>
        <div class="score-input"><input id="challenge-score" v-model="amount" inputmode="decimal" placeholder="输入分数" autocomplete="off" enterkeyhint="done" @focus="fitViewport" required /><span>分</span></div>
        <div class="outcomes"><div>成功<strong>+{{ points(gain) }} 分</strong></div><div>未通过<strong>−{{ points(units) }} 分</strong></div></div>
        <p class="help">7 个结果（含特码）中出现所选生肖即成功<br />马按 0.7 系数，其他生肖按 1 倍计分</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>

      </form>
    </template>
    <template v-else>
      <p class="help">每期仅一条，请核对后确认</p>
      <dl><div><dt>期数</dt><dd>第 {{ snapshot.issue }} 期</dd></div><div><dt>日期</dt><dd>{{ snapshot.date }}</dd></div><div><dt>生肖</dt><dd class="selected-zodiac">{{ zodiac }}<small v-if="zodiac === '马'"> · 系数 0.7</small></dd></div><div><dt>挑战分</dt><dd>{{ points(units) }} 分</dd></div></dl>
      <div class="outcomes"><div>成功<strong>+{{ points(gain) }} 分</strong></div><div>未通过<strong>−{{ points(units) }} 分</strong></div></div>
      <p class="help">7 个结果（含特码）中出现所选生肖即成功</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <p class="help">提交后显示进行中，结果同步后自动更新得分</p>
    </template>
    </div>
    <footer>
      <button v-if="!confirming" class="primary" type="submit" form="challenge-form" :disabled="!zodiac || !units">下一步，确认挑战</button>
      <div v-else class="actions"><button class="secondary" :disabled="saving" @click="confirming = false">返回修改</button><button class="primary" :disabled="saving" @click="save">{{ saving ? '正在保存…' : '确认挑战' }}</button></div>
    </footer>
  </dialog>
</template>

<style scoped>
.challenge-dialog { width: 440px; max-width: calc(100% - 24px); box-sizing: border-box; max-height: calc(var(--visible-height, 100dvh) - 24px); overflow: hidden; padding: 0; position: fixed; inset: var(--visible-center, 50dvh) 0 auto; margin: 0 auto; transform: translateY(-50%); border: 1px solid var(--line); border-radius: 16px; background: var(--surface); color: var(--ink); box-shadow: 0 20px 70px #0003; }
.challenge-dialog[open] { display: flex; flex-direction: column; }
.dialog-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0 20px; scroll-padding: 12px; }
footer { flex-shrink: 0; padding: 12px 20px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--surface); }
.challenge-dialog::backdrop { background: #0006; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; padding: 16px 20px; }h2 { font-size: 21px; margin: 0; }
button { cursor: pointer; font: inherit; }button:disabled { opacity: .5; cursor: default; }.close { border: 0; background: var(--surface-2); border-radius: 50%; width: 32px; height: 32px; font-size: 24px; }
.today { background: var(--surface-2); padding: 14px; border-radius: 10px; margin-bottom: 22px; }.today p, .help { color: var(--ink-2); font-size: 12px; line-height: 1.8; }.today p { margin: 4px 0 0; }
.label-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }.label-row span { font-size: 12px; color: var(--ink-2); }
.zodiacs { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 10px; margin-bottom: 24px; }.zodiacs button { position: relative; min-height: 66px; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--ink); }.zodiacs span { font-size: 23px; font-weight: 600; }.zodiacs small { font-size: 10px; border-radius: 4px; padding: 0 4px; background: var(--accent-soft); color: var(--accent); }.zodiacs .selected { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); color: var(--accent); background: var(--accent-soft); }.zodiacs i { position: absolute; right: 3px; top: 3px; font-size: 10px; font-style: normal; }
label { display: block; font-weight: 600; margin-bottom: 10px; }.score-input { display: flex; align-items: center; border: 1px solid var(--line); border-radius: 9px; padding: 10px 14px; }.score-input:focus-within { outline: 2px solid var(--accent); }.score-input input { min-width: 0; width: 100%; border: 0; outline: none; background: transparent; color: var(--ink); font: inherit; font-size: 24px; font-weight: 600; }.score-input span { color: var(--ink-2); }
.outcomes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0 12px; text-align: center; }.outcomes > div { padding: 12px 4px; background: #15853b0c; color: var(--good); border-radius: 10px; font-size: 13px; }.outcomes > div + div { background: #e432250c; color: var(--hot); }.outcomes strong { display: block; font-size: 22px; overflow-wrap: anywhere; }.help { text-align: center; margin: 12px 0; }
.primary, .secondary { width: 100%; min-height: 46px; border: 0; border-radius: 10px; padding: 10px; font-weight: 600; }.primary { background: var(--accent); color: white; }.secondary { background: var(--surface-2); color: var(--ink-2); }.actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }.error { color: var(--hot); font-size: 13px; }
dl { margin: 20px 0; padding: 4px 12px; border: 1px solid var(--line); border-radius: 10px; }dl > div { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; }dl > div + div { border-top: 1px solid var(--line); }dt { color: var(--ink-2); }dd { margin: 0; }dd small { font-size: 12px; }.selected-zodiac { color: var(--accent); font-weight: 600; }
@media(max-width: 400px) { .dialog-content { padding: 0 16px; }header { padding: 14px 16px; }footer { padding-left: 16px; padding-right: 16px; }.zodiacs { gap: 8px; } }
@media(max-width: 600px) {
  .today { padding: 10px 12px; margin-bottom: 16px; }
  .zodiacs { margin-bottom: 16px; }.zodiacs button { min-height: 54px; }
  .outcomes { margin-top: 14px; }.outcomes > div { padding: 8px 4px; }
}
</style>
