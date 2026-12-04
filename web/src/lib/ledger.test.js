import { test } from 'node:test'
import assert from 'node:assert/strict'
import { integerInput, scoreToUnits, issueForDate, totals } from './ledger.js'

test('积分按百分之一单位保存，既有数值和输赢统计不变', () => {
  assert.equal(scoreToUnits('29', 'win'), 2900)
  assert.equal(scoreToUnits('150', 'loss'), -15000)
  assert.deepEqual(totals([{ amount_cents: 15000 }, { amount_cents: -12000 }, { amount_cents: 5000 }]), { win: 20000, loss: 12000, net: 8000 })
  for (const value of ['0', '1.0', '1.5', '-1', '1.001', '1e3', 'NaN', '1000000.01']) assert.throws(() => scoreToUnits(value, 'win'))
})
test('期数默认值正确处理闰年和跨年', () => {
  assert.equal(issueForDate('2026-11-25'), 329)
  assert.equal(issueForDate('2024-12-31'), 366)
  assert.equal(issueForDate('2027-01-01'), 1)
})

test('进行中的挑战不计入累计和净得分，历史手动记录保留', () => {
  assert.deepEqual(totals([{ amount_cents: 50000, status: 'pending' }, { amount_cents: 35000, status: 'won' }, { amount_cents: -50000, status: 'lost' }, { amount_cents: 200000 }]), { win: 235000, loss: 50000, net: 185000 })
})

test('输入只接受数字，非法粘贴不改变原分数', () => {
 for (const value of ['1.5', '1e3', '-10', 'abc', '10000000']) {
   const event = { target: { value } }
   assert.equal(integerInput(event, '500'), '500')
   assert.equal(event.target.value, '500')
 }
 assert.equal(integerInput({ target: { value: '250' } }, '500'), '250')
 assert.equal(integerInput({ target: { value: '' } }, '500'), '')
})
