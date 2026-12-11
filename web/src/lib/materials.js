import { ZODIACS } from './zodiac.js'

export function completeMaterialDraw(draw) {
  return draw && Array.isArray(draw.nums) && draw.nums.length === 7
      && draw.nums.every(n => Number.isInteger(n) && n >= 1 && n <= 49) && new Set(draw.nums).size === 7
      && typeof draw.zodiacs === 'string' && draw.zodiacs.length === 7 && [...draw.zodiacs].every(z => ZODIACS.includes(z))
}

export function materialResult(record, draws) {
  const draw = (draws || []).find(d => (d.year ?? Number(d.date.slice(0, 4))) === record?.year && d.issue === record?.issue)
  return completeMaterialDraw(draw) ? { zodiac: draw.zodiacs[6], number: draw.nums[6] } : null
}

// 只按同一年同一期的完整七个结果匹配，不使用原站的特码对照或主博号码。
export function materialComparisons(records, draws, today) {
  const byIssue = new Map((draws || []).map(d => [`${d.year ?? Number(d.date.slice(0, 4))}-${d.issue}`, d]))
  return records.map(r => {
    const pick = r.rows?.find(row => row.label === '一肖')?.zodiacs
    const zodiac = pick?.length === 1 && ZODIACS.includes(pick[0]) ? pick[0] : null
    const draw = byIssue.get(`${r.year}-${r.issue}`)
    const complete = completeMaterialDraw(draw)
    let status = 'missing'
    if (zodiac && complete) status = draw.zodiacs.includes(zodiac) ? 'right' : 'wrong'
    else if (zodiac && !draw && r.date >= today) status = 'pending'
    return { ...r, zodiac, status }
  }).sort((a, b) => b.year - a.year || b.issue - a.issue)
}

export function comparisonTotals(rows) {
  const total = { right: 0, wrong: 0, pending: 0, missing: 0 }
  for (const row of rows) total[row.status]++
  total.matched = total.right + total.wrong
  total.rightPercent = total.matched ? total.right / total.matched * 100 : null
  total.wrongPercent = total.matched ? total.wrong / total.matched * 100 : null
  return total
}
