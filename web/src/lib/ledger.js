export function beijingToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export function issueForDate(date) {
  return Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.UTC(Number(date.slice(0, 4)), 0, 1)) / 86400000) + 1
}

// 沿用百分之一单位存储，已有记录只改显示单位，数值不变。
export function scoreToUnits(value, direction) {
  if (!/^[0-9]{1,7}$/.test(value)) throw new Error('请输入正整数分数，不能有小数')
  const cents = Number(value) * 100
  if (cents <= 0 || cents > 100000000) throw new Error('分数须大于 0 且不超过 1,000,000 分')
  return direction === 'win' ? cents : -cents
}

export function totals(records) {
  return records.reduce((sum, r) => {
    if (r.status === 'pending') return sum
    if (r.amount_cents > 0) sum.win += r.amount_cents
    else sum.loss -= r.amount_cents
    sum.net += r.amount_cents
    return sum
  }, { win: 0, loss: 0, net: 0 })
}

// 拒绝整次非法输入，避免把粘贴的 1.5 悄悄变成 15。
export function integerInput(event, previous) {
  const value = event.target.value
  if (/^[0-9]{0,7}$/.test(value)) return value
  event.target.value = previous
  return previous
}
