import { test } from 'node:test'
import assert from 'node:assert/strict'
import { materialComparisons, comparisonTotals } from './materials.js'
const record = (issue, zodiac='龙', year=2026) => ({ year, issue, date: `${year}-12-07`, rows: [{label:'一肖',zodiacs:[zodiac],numbers:[49],result:{zodiac:'龙',number:49}}] })
const draw = (issue, zodiacs='鼠牛虎兔蛇羊龙', year=2026) => ({year,issue,date:`${year}-12-07`,nums:[1,2,3,4,5,6,7],zodiacs})

test('一肖匹配所有七个生肖（含特码），不按主博号码或原站结果判断', () => {
 const rows=materialComparisons([record(340),record(341),record(339)], [draw(340),draw(341,'鼠牛虎兔蛇羊马'),draw(339,'龙牛虎兔蛇羊马')], '2026-12-08')
 assert.deepEqual(rows.map(r=>[r.issue,r.status]),[[341,'wrong'],[340,'right'],[339,'right']])
})
test('同一期跨年不可串数据，缺失或不完整数据不计错，未来期单列', () => {
 const rows=materialComparisons([record(341),{...record(342),date:'2026-12-08'},record(340),{...record(339),rows:[]}], [draw(341,'鼠牛虎兔蛇羊龙',2025),{...draw(340),nums:[1,2,3]}], '2026-12-08')
 assert.deepEqual(rows.map(r=>r.status),['pending','missing','missing','missing'])
 assert.equal(comparisonTotals(rows).matched,0)
})
test('占比仅以已匹配期数为分母；空数据不显示虚假的 0% 或 NaN', () => {
 const total=comparisonTotals([...Array(18).fill({status:'right'}),...Array(8).fill({status:'wrong'}),{status:'pending'},{status:'missing'}])
 assert.equal(total.matched,26)
 assert.equal(total.rightPercent.toFixed(1),'69.2')
 assert.equal(total.wrongPercent.toFixed(1),'30.8')
 assert.equal(comparisonTotals([]).rightPercent,null)
 assert.equal(comparisonTotals([{status:'right'}]).rightPercent,100)
 assert.equal(comparisonTotals([{status:'wrong'}]).wrongPercent,100)
})
test('未知生肖、重复号码和缺少一肖预测均待同步',()=>{
 for(const changes of [{zodiacs:'鼠牛虎兔蛇羊?'},{nums:[1,1,2,3,4,5,6]}]) {
  assert.equal(materialComparisons([record(341)],[{...draw(341),...changes}],'2026-12-08')[0].status,'missing')
 }
 assert.equal(materialComparisons([record(341,'?')],[draw(341)],'2026-12-08')[0].status,'missing')
})

test('单期资料直接使用同期同步特码，不等待或信任原站开奖结果', async () => {
 const { materialResult } = await import('./materials.js')
 const r=record(344);r.rows[0].result=null
 assert.deepEqual(materialResult(r,[draw(344)]),{zodiac:'龙',number:7})
 r.rows[0].result={zodiac:'马',number:13}
 assert.deepEqual(materialResult(r,[draw(344)]),{zodiac:'龙',number:7})
 assert.equal(materialResult(r,[draw(344,'鼠牛虎兔蛇羊龙',2025)]),null)
 assert.equal(materialResult(r,[{...draw(344),nums:[1,2]}]),null)
 assert.equal(materialResult(undefined,[]),null)
})
