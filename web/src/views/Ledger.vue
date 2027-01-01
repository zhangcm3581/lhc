<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import DatePicker from '../components/DatePicker.vue'
import ChallengeDialog from '../components/ChallengeDialog.vue'
import { integerInput, scoreToUnits, beijingToday, issueForDate, totals } from '../lib/ledger.js'

const props = defineProps({ apiBase: { type: String, default: '/api/ledger' }, title: { type: String, default: '统计分' }, recordLabel: { type: String, default: '共享记录' } })

let authEpoch = 0
const unlocked = ref(false)
const checking = ref(true)
const pin = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const records = ref([])
const month = ref(beijingToday().slice(0, 7))
const all = ref(false)
const refreshing = ref(false)
const synced = ref('')
const editor = ref()
const challenge = ref()
const today = ref(null)
const pending = computed(() => filtered.value.filter(r => r.status === 'pending').reduce((sum, r) => sum + r.stake_cents, 0))
const statusText = r => ({ pending: '进行中', won: '成功', lost: '未通过', manual: '手动' }[r.status] || '手动')
const editing = ref(null)
const day = ref(beijingToday())
const issue = ref(issueForDate(day.value))
const direction = ref('win')
const amount = ref('')
const formError = ref('')
const saving = ref(false)
const filtered = computed(() => records.value.filter(r => all.value || r.date.startsWith(month.value)))
const summary = computed(() => totals(filtered.value))
const points = cents => (Math.abs(cents) / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
const signed = cents => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${points(cents)} 分`
watch(day, value => { if (!editing.value) issue.value = issueForDate(value) })
watch(month, () => { all.value = false })

const batches = ref([])
const historyTab = ref(false)
watch(unlocked, value => { if (!value) historyTab.value = false })
const history = computed(() => batches.value.filter(b => all.value || b.date.startsWith(month.value)))
const settled = computed(() => totals(history.value.filter(b => !b.revoked_at)).net)
const settlement = ref()
const batch = ref(null)
const settlePoints = ref('')
const negative = ref(false)
const registrationDay = ref('')
function openSettlement(previous = null) {
  batch.value = previous
  registrationDay.value = beijingToday()
  negative.value = false
  settlePoints.value = formError.value = notice.value = ''
  fitSettlement()
  settlement.value.showModal()
}
async function confirmSettlement() {
  if (saving.value) return
  saving.value = true
  formError.value = ''
  try {
    if (batch.value) {
      await api('settlements/' + batch.value.id + '/revoke', 'POST', {})
      notice.value = '已撤销结算'
    } else {
      const amount = scoreToUnits(settlePoints.value, negative.value ? 'loss' : 'win')
      const result = await api('settlements', 'POST', { amount_cents: amount })
      if (!all.value) month.value = result.date.slice(0, 7)
      historyTab.value = true
      notice.value = '已登记 ' + signed(amount)
    }
    settlement.value.close()
    await refresh()
  } catch (e) { formError.value = e.message }
  finally { saving.value = false }
}

async function api(path, method = 'GET', body) {
  const res = await fetch(`${props.apiBase}/${path}`, { method, credentials: 'same-origin', cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  let data
  try { data = await res.json() } catch { throw new Error('记录服务暂未就绪，请稍后重试') }
  if (!res.ok) {
    if (res.status === 401 && path !== 'login') { unlocked.value = false; records.value = []; batches.value = []; settlement.value?.close(); editor.value?.close(); challenge.value?.close() }
    throw Object.assign(new Error(data.error || '请求失败，请稍后重试'), { status: res.status })
  }
  return data
}
async function refresh(initial = false) {
  if (refreshing.value) return
  refreshing.value = true
  const epoch = authEpoch
  try {
    const data = await api('records')
    if (epoch !== authEpoch) return
    batches.value = data.settlements || []
    records.value = data.records
    today.value = data.today
    unlocked.value = true
    error.value = ''
    synced.value = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' }).format(new Date())
  } catch (e) {
    if (!initial) error.value = e.message
    else if (e.status !== 401) error.value = e.message
  } finally { refreshing.value = false; checking.value = false }
}
async function login() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { await api('login', 'POST', { pin: pin.value }); pin.value = ''; await refresh() }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function logout() {
  if (busy.value) return
  authEpoch++
  busy.value = true
  try { await api('logout', 'POST', {}); unlocked.value = false; records.value = []; batches.value = []; settlement.value?.close(); notice.value = '' }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
function openEditor(record = null) {
  editing.value = record
  day.value = record?.date || beijingToday()
  issue.value = record?.issue || issueForDate(day.value)
  direction.value = record && record.amount_cents < 0 ? 'loss' : 'win'
  amount.value = record ? String(Math.abs(record.amount_cents) / 100) : ''
  formError.value = ''; notice.value = ''
  editor.value.showModal()
}
async function openChallenge() {
  await refresh()
  if (error.value || !unlocked.value || !today.value || today.value.reason) return
  challenge.value.open()
}
async function challengeSaved(record) {
  historyTab.value = false
  month.value = record.date.slice(0, 7); all.value = false
  notice.value = '今日挑战已保存，结果同步后自动更新得分'
  await refresh()
}
function closeEditor() { if (!saving.value) editor.value.close() }
async function save() {
  if (saving.value) return
  formError.value = ''
  try {
    const issueNumber = Number(issue.value)
    const year = Number(day.value.slice(0, 4))
    if (!Number.isInteger(issueNumber) || issueNumber < 1 || issueNumber > issueForDate(`${year}-12-31`)) throw new Error('请输入有效期数')
    if (records.value.some(r => r.year === year && r.issue === issueNumber && r.id !== editing.value?.id)) throw new Error(`${year} 年第 ${issueNumber} 期已有记录，请编辑已有记录。`)
    const body = { date: day.value, issue: issueNumber, amount_cents: scoreToUnits(amount.value.trim(), direction.value), ...(editing.value ? { revision: editing.value.revision } : {}) }
    saving.value = true
    const result = await api(editing.value ? `records/${editing.value.id}` : 'records', editing.value ? 'PUT' : 'POST', body)
    records.value = [result.record, ...records.value.filter(r => r.id !== result.record.id)].sort((a, b) => b.date.localeCompare(a.date) || b.issue - a.issue)
    month.value = body.date.slice(0, 7); all.value = false
    editor.value.close()
    notice.value = '记录已保存，其他设备可同步查看'
    await refresh()
  } catch (e) { formError.value = e.message }
  finally { saving.value = false }
}
function fitSettlement() {
  const v = window.visualViewport
  const h = v?.height || window.innerHeight
  settlement.value?.style.setProperty('--visible', h + 'px')
  settlement.value?.style.setProperty('--offset', ((v?.offsetTop || 0) + h / 2) + 'px')
  settlement.value?.querySelector('input:focus')?.scrollIntoView({block: 'nearest'})
}
function syncVisible() { if (unlocked.value && !document.hidden && !saving.value && !settlement.value?.open && !busy.value) refresh() }
let timer
onMounted(() => {
  window.visualViewport?.addEventListener('resize', fitSettlement)
  window.visualViewport?.addEventListener('scroll', fitSettlement)
  refresh(true)
  timer = setInterval(syncVisible, 30000)
  window.addEventListener('focus', syncVisible)
  document.addEventListener('visibilitychange', syncVisible)
})
onUnmounted(() => {
  window.visualViewport?.removeEventListener('resize', fitSettlement)
  window.visualViewport?.removeEventListener('scroll', fitSettlement)
  clearInterval(timer)
  window.removeEventListener('focus', syncVisible)
  document.removeEventListener('visibilitychange', syncVisible)
})
</script>

<template>
  <p v-if="checking" class="card muted" role="status">正在连接{{ recordLabel }}…</p>
  <section v-else-if="!unlocked" class="card unlock">
    <div class="lock-symbol" aria-hidden="true"><svg width="30" height="34" viewBox="0 0 30 34" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="14" width="24" height="17" rx="4"/><path d="M8 14V9a7 7 0 0 1 14 0v5M15 21v4"/></svg></div>
    <h2>输入访问验证码</h2>
    <p class="muted">输入验证码，查看{{ recordLabel }}</p>
    <form @submit.prevent="login">
      <label class="sr-only" for="ledger-pin">6 位数字验证码</label>
      <input id="ledger-pin" v-model="pin" class="pin" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" required :disabled="busy" aria-describedby="login-error" />
      <p v-if="error" id="login-error" class="error" role="alert">{{ error }}</p>
      <button class="primary" :disabled="busy || !/^[0-9]{6}$/.test(pin)">{{ busy ? '正在验证…' : '进入' + title }}</button>
    </form>
  </section>
  <template v-else>
    <div class="ledger-toolbar"><span class="small muted">{{ recordLabel }} · {{ refreshing ? '同步中…' : `${synced} 已同步` }}</span><div><button class="text-button" :disabled="refreshing" @click="refresh()">刷新</button><button class="text-button" :disabled="busy" @click="logout">退出</button></div></div>
    <p v-if="error" class="error card" role="alert">{{ error }}</p>
    <p v-if="notice" class="success small" role="status">{{ notice }}</p>
    <section class="card">
      <div class="filters"><div class="scope-toggle"><button :class="{ active: !all }" @click="all = false">按月</button><button :class="{ active: all }" @click="all = true">全部</button></div><DatePicker v-model="month" mode="month" label="统计年月" /></div>
      <div class="summary" :class="{ negative: summary.net < 0 }"><div class="small muted">{{ all ? '全部记录' : `${month.replace('-', ' 年 ')} 月` }} · 净得分</div><strong class="net digits">{{ signed(summary.net) }}</strong><div class="summary-parts"><div><span>累计加分</span><strong class="win digits">{{ points(summary.win) }} 分</strong></div><div><span>累计扣分</span><strong class="loss digits">{{ points(summary.loss) }} 分</strong></div></div>
        <div class="summary-parts balances"><div><span>已结算</span><strong>{{ signed(settled) }}</strong></div><div><span>待结算</span><strong class="accent">{{ signed(summary.net - settled) }}</strong></div></div>
      </div>
      <p v-if="pending" class="pending-help small muted">进行中 {{ points(pending) }} 分 · 暂不计入净得分</p>
    </section>
    <div class="actions">
      <button class="primary outline" @click="openSettlement()">登记结算</button>
      <button class="primary" :disabled="refreshing || !today || !!today.reason" @click="openChallenge">＋ 今日挑战</button>
    </div>
    <p v-if="today?.reason" class="small muted">{{ today.reason }}</p>
    <div class="scope-toggle tabs">
      <button :class="{active: !historyTab}" @click="historyTab = false">分数明细</button>
      <button :class="{active: historyTab}" @click="historyTab = true">结算记录</button>
    </div>
    <section v-if="historyTab" class="challenge-entries">
      <div class="small muted">按结算日期显示 · 共 {{ history.length }} 笔</div>
      <article v-for="b in history" :key="b.id" class="card challenge-entry">
        <div class="record-head"><strong>{{ b.date }} <time v-if="!b.items.length" class="muted digits">{{ b.created_at.slice(11,16) }}</time></strong><span class="status" :class="{won: !b.revoked_at}">{{ b.revoked_at ? '已撤销' : '已结算' }}</span>
          <b :class="b.revoked_at ? 'muted' : b.amount_cents < 0 ? 'loss' : 'win'">{{ signed(b.amount_cents) }}</b></div>
        <p v-if="b.note" class="small">{{ b.note }}</p>
        <details v-if="b.items.length"><summary>查看 {{ b.items.length }} 期明细</summary>
          <div v-for="r in b.items" :key="r.id" class="record-head"><span>{{ r.date }} · 第{{ r.issue }}期</span><b>{{ signed(r.amount_cents) }}</b></div>
          <p class="muted small">登记于 {{ b.created_at.slice(0,16).replace('T',' ') }}</p>
          <span v-if="b.revoked_at" class="muted small">撤销于 {{ b.revoked_at.slice(0,16).replace('T',' ') }}</span>
          <button v-else class="edit loss" @click="openSettlement(b)">撤销结算</button>
        </details>
        <div v-else class="manual-row">
          <span class="small muted">北京时间</span>
          <span v-if="b.revoked_at" class="small muted">撤销于 {{ b.revoked_at.slice(0,16).replace('T',' ') }}</span>
          <button v-else class="edit loss" @click="openSettlement(b)">撤销结算</button>
        </div>
      </article>
      <div v-if="!history.length" class="card empty">暂无结算记录</div>
    </section>
    <section v-else class="challenge-entries">
      <div v-if="!filtered.length" class="card empty">暂无分数记录</div>
      <article v-for="r in filtered" :key="r.id" class="card challenge-entry">
        <div class="record-head"><strong>第{{ r.issue }}期 · {{ all ? r.date : r.date.slice(5) }}</strong>
          <span class="status" :class="r.status">{{ statusText(r) }}</span>
        </div>
        <div v-if="r.kind === 'challenge'" class="scoreline">
          <b>{{ r.zodiac }}{{ r.zodiac === '马' ? ' ×0.7' : '' }}</b>
          <span>挑战分 {{ points(r.stake_cents) }}</span>
          <span>结果分 <b :class="r.status === 'pending' ? 'muted' : r.status === 'won' ? 'win' : 'loss'">{{ r.status === 'pending' ? '待揭晓' : signed(r.amount_cents) }}</b></span>
        </div>
        <div v-else class="manual-row"><span class="small muted">历史手动记录</span><strong :class="r.amount_cents > 0 ? 'win' : 'loss'">{{ signed(r.amount_cents) }}</strong><button v-if="!r.settlement_id" class="edit" @click="openEditor(r)">编辑</button></div>
      </article>
    </section>
    <dialog ref="settlement" class="editor sheet" aria-labelledby="settle-title" @cancel="saving && $event.preventDefault()">
      <div class="editor-head">
        <div><h2 id="settle-title">{{ batch ? '撤销结算' : '登记结算' }}</h2>
          <div class="stamp">{{ title }} · {{ batch ? batch.date : registrationDay }}{{ batch ? '' : '（北京时间）' }}</div>
        </div>
        <button class="close" aria-label="关闭" :disabled="saving" @click="settlement.close()">×</button>
      </div>
      <fieldset :disabled="saving" class="sheet-body">
        <p v-if="batch">确认撤销 {{ batch.created_at.slice(0,16).replace('T',' ') }} 登记的 {{ signed(batch.amount_cents) }}？</p>
        <template v-else>
          <div class="signs" role="group" aria-label="结算方向">
            <button :aria-pressed="!negative" @click="negative = false">＋ 正分</button>
            <button :aria-pressed="negative" @click="negative = true">− 负分</button>
          </div>
          <label class="settle-input">
            <span :class="negative ? 'loss' : 'win'">{{ negative ? '−' : '+' }}</span>
            <input :value="settlePoints" @input="settlePoints = integerInput($event, settlePoints)" inputmode="numeric" aria-label="结算分数" placeholder="输入分数" @keyup.enter="confirmSettlement" />
            分
          </label>
        </template>
      </fieldset>
      <p v-if="formError" role="alert" class="error">{{ formError }}</p>
      <div class="actions"><button class="primary outline" :disabled="saving" @click="settlement.close()">取消</button>
        <button class="primary" :disabled="saving || (!batch && !settlePoints)" @click="confirmSettlement">{{ batch ? '确认撤销' : '登记' }}</button>
      </div>
    </dialog>
    <ChallengeDialog ref="challenge" :today="today" :submit="body => api('challenges', 'POST', body)" @saved="challengeSaved" />
  </template>
  <dialog ref="editor" class="editor" aria-labelledby="ledger-editor-title" @cancel="saving && $event.preventDefault()" @click="$event.target === editor && closeEditor()">
    <div class="editor-head"><h2 id="ledger-editor-title">{{ editing ? '编辑记录' : '记录分数' }}</h2><button class="close" aria-label="关闭记录编辑" :disabled="saving" @click="closeEditor">×</button></div>
    <form @submit.prevent="save">
      <fieldset :disabled="saving">
        <div class="form-field"><span class="field-label">日期</span><DatePicker v-model="day" label="记录日期" /></div>
        <label class="form-field" for="ledger-issue"><span>期数</span><input id="ledger-issue" v-model="issue" inputmode="numeric" pattern="[0-9]{1,3}" required /><small class="muted">同一年同一期只能保存一条记录</small></label>
        <div class="direction" role="group" aria-label="加分或扣分"><button type="button" :class="{ chosen: direction === 'win', win: true }" :aria-pressed="direction === 'win'" @click="direction = 'win'">加分</button><button type="button" :class="{ chosen: direction === 'loss', loss: true }" :aria-pressed="direction === 'loss'" @click="direction = 'loss'">扣分</button></div>
        <label class="form-field" for="ledger-amount"><span>分数（分）</span><input id="ledger-amount" :value="amount" @input="amount = integerInput($event, amount)" class="amount digits" inputmode="numeric" pattern="[0-9]+" placeholder="输入整数分数" required /><small class="muted">选择加分或扣分后，输入分数即可</small></label>
        <p v-if="formError" class="error" role="alert">{{ formError }}</p>
        <button class="primary" :disabled="saving">{{ saving ? '正在保存…' : '保存记录' }}</button>
      </fieldset>
      <p class="small muted save-help">保存后，其他设备也能查看</p>
    </form>
  </dialog>
</template>

<style scoped>
button { cursor: pointer; } button:disabled { cursor: default; opacity: .5; }
.primary { background: var(--accent); color: white; border: 0; border-radius: 10px; min-height: 46px; padding: 10px 20px; font-weight: 600; width: 100%; }
.unlock { max-width: 420px; margin: 40px auto; padding: 32px 24px; text-align: center; }
.unlock h2 { font-size: 22px; }.unlock p { font-size: 13px; }
.lock-symbol { width: 56px; height: 56px; margin: 0 auto 20px; background: var(--accent-soft); border-radius: 16px; color: var(--accent); font-size: 42px; display: flex; align-items: center; justify-content: center; }
/* 手机浏览器聚焦小于 16px 的输入框时会自动放大页面。 */
input { width: 100%; min-width: 0; max-width: 100%; background: var(--surface-2); color: var(--ink); border: 1px solid var(--line); border-radius: 9px; padding: 12px; font: inherit; font-size: 16px; }
input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pin { text-align: center; font-size: 30px; letter-spacing: 12px; margin: 20px 0; padding-left: 24px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ledger-toolbar, .list-title { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 0 0 12px; }
.text-button { background: none; border: 0; color: var(--series); font-size: 13px; padding: 8px; }
.filters { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; align-items: center; margin-bottom: 16px; }
.scope-toggle { display: flex; padding: 3px; background: var(--surface-2); border-radius: 9px; }
.scope-toggle button { border: 0; background: none; padding: 7px 12px; border-radius: 7px; font-size: 13px; white-space: nowrap; }
.scope-toggle button.active { color: var(--accent); background: var(--accent-soft); font-weight: 600; }
.summary { padding: 20px 16px 16px; border-radius: 12px; background: var(--surface-2); text-align: center; }
.net { display: block; font-size: clamp(30px, 7vw, 40px); color: var(--good); margin: 6px 0 18px; overflow-wrap: anywhere; }
.negative .net { color: var(--hot); }
.summary-parts { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid var(--line); padding-top: 14px; }
.summary-parts > div + div { border-left: 1px solid var(--line); }.summary-parts span { display: block; font-size: 12px; color: var(--ink-2); }.summary-parts strong { display: block; font-size: 21px; overflow-wrap: anywhere; }
.win, .success { color: var(--good); }.loss, .error { color: var(--hot); }.error { font-size: 13px; }
.add { width: auto; min-height: 40px; font-size: 14px; }.list-title { margin-top: 20px; }
.entries { padding-top: 0; padding-bottom: 0; }.entry { display: flex; align-items: center; gap: 10px; padding: 17px 0; border-bottom: 1px solid var(--line); }.entry:last-child { border-bottom: 0; }.entry > div { flex-shrink: 0; }.entry-amount { margin-left: auto; font-size: 20px; overflow-wrap: anywhere; min-width: 0; }.outcome { font-size: 12px; }.edit { border: 0; background: var(--surface-2); border-radius: 6px; padding: 8px; font-size: 12px; white-space: nowrap; }.empty { text-align: center; padding: 32px 8px; color: var(--ink-2); }
.editor { width: 420px; max-width: calc(100% - 24px); box-sizing: border-box; max-height: calc(100dvh - 32px); overflow-y: auto; overflow-x: hidden; padding: 24px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); color: var(--ink); box-shadow: 0 20px 70px #0003; }.editor::backdrop { background: #0005; }
.editor-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }.editor-head h2 { font-size: 20px; }.close { width: 32px; height: 32px; border: 0; border-radius: 50%; font-size: 24px; background: var(--surface-2); }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }.form-field { min-width: 0; display: flex; flex-direction: column; gap: 8px; margin-bottom: 18px; }.form-field > span { font-weight: 600; }.form-field small { font-size: 12px; }.amount { font-size: 28px; font-weight: 600; }
.direction { display: flex; gap: 10px; margin: 8px 0 20px; }.direction button { flex: 1; border: 1px solid var(--line); background: var(--surface-2); border-radius: 10px; padding: 10px; font-weight: 600; font-size: 22px; }.direction button.chosen { border-color: currentColor; box-shadow: inset 0 0 0 1px currentColor; }.save-help { text-align: center; margin: 12px 0 0; }
@media (max-width: 400px) { .entry { gap: 6px; }.entry-amount { font-size: 17px; }.editor { padding: 18px; }.filters { gap: 8px; }.scope-toggle button { padding: 7px 9px; } }
.pending-help { text-align: center; margin: 12px 0 0; }
.challenge-entries { display: grid; gap: 10px; }.challenge-entry { margin: 0; padding: 16px 20px; }.record-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }.status { font-size: 12px; border: 1px solid currentColor; padding: 2px 10px; border-radius: 8px; white-space: nowrap; color: var(--ink-2); }.status.pending { color: var(--accent); background: var(--accent-soft); }.status.won { color: var(--good); }.status.lost { color: var(--hot); }.record-zodiac { font-size: 14px; margin: 6px 0 12px; color: var(--ink-2); }.record-zodiac strong { color: var(--ink); }.record-scores { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid var(--line); padding-top: 10px; }.record-scores > div { display: flex; justify-content: center; align-items: baseline; gap: 8px; min-width: 0; }.record-scores > div + div { border-left: 1px solid var(--line); }.record-scores span { font-size: 12px; color: var(--ink-2); }.record-scores strong { overflow-wrap: anywhere; }.manual-row { display: flex; align-items: center; gap: 10px; margin-top: 8px; }.manual-row > strong { margin-left: auto; }
@media(max-width: 400px) { .challenge-entry { padding: 14px; }.record-scores > div { gap: 5px; }.record-scores strong { font-size: 14px; }.manual-row { flex-wrap: wrap; } }
.balances {margin-top:12px}
.accent,.primary.outline {color:var(--accent)}
.primary.outline {background:var(--surface);border:1px solid var(--accent)}
.actions,.tabs {display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.actions button {padding:8px}
.tabs {background:var(--surface);padding:5px}
.tabs button {min-height:36px;font-size:15px}
.challenge-entry {padding:12px;overflow-wrap:anywhere}
.record-head,.scoreline {display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px}
.record-head>strong:first-child {margin-right:auto}
.status {padding:2px 7px}
.scoreline {margin-top:8px;padding-top:8px;border-top:1px solid var(--line);font-size:13px}
.scoreline span:last-child {margin-left:auto}
.scoreline b {font-size:16px}
details {font-size:14px;margin-top:10px}
summary {cursor:pointer;color:var(--series)}
details .record-head {padding:8px 0}
.sheet[open] {display:flex;flex-direction:column;gap:12px;padding:16px;max-height:calc(var(--visible,100dvh) - 24px);top:var(--offset,0px);bottom:auto;transform:translateY(-50%);margin:0 auto}
.sheet .editor-head,.sheet .actions,.sheet p {margin:0}
.sheet-body {overflow:auto;overscroll-behavior:contain;min-height:0;flex:1 1 auto}
time {font-size:13px;font-weight:400;margin-left:4px}
.sheet[open] {gap:18px;padding:20px;border:none;border-radius:20px}
.sheet .editor-head {align-items:flex-start}
.stamp {color:var(--ink-2);font-size:13px;margin-top:4px}
.signs {display:flex;gap:4px;background:var(--surface-2);border-radius:12px;padding:4px}
.signs button {flex:1;border:none;background:none;color:var(--ink-2);font-size:15px;min-height:40px;border-radius:9px}
.signs [aria-pressed=true] {background:var(--surface);box-shadow:0 1px 5px #0002;color:var(--good);font-weight:650}
.signs button:last-child[aria-pressed=true] {color:var(--hot)}
.settle-input {display:flex;align-items:center;gap:10px;margin-top:14px;background:var(--surface);padding:0 16px;border-radius:12px;border:1px solid var(--line);color:var(--ink-2)}
.settle-input:focus-within {border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.settle-input span {font-size:26px;font-weight:600}
.settle-input input {flex:1;font-size:28px;font-weight:650;line-height:1.3;padding:12px 0;background:none;border:none;outline:none;font-variant-numeric:tabular-nums}
.settle-input input::placeholder {font-size:19px;font-weight:400;color:var(--ink-2);opacity:.65}
.sheet .actions {grid-template-columns:1fr 2fr}
.sheet .outline {background:var(--surface-2);color:var(--ink-2);border:none}
@media(max-height:440px){.sheet[open]{gap:10px;padding:14px}.settle-input{margin-top:8px}}
</style>
