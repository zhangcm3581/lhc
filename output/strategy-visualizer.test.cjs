const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const elements={};const get=id=>elements[id]??={checked:false,addEventListener(name,handler){this[name]=handler}};
const context={document:{getElementById:get,addEventListener(name,handler){this[name]=handler}},clearInterval(){},setInterval(){}};
vm.createContext(context);
for(const match of fs.readFileSync(__dirname+'/strategy-visualizer.html','utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))vm.runInContext(match[1],context);
vm.runInContext('globalThis.engine={PLANS,SCENARIOS,SAMPLE,simulate,drawRounds}',context);
const {PLANS,SCENARIOS,SAMPLE,simulate,drawRounds}=context.engine;
const rounds=outcomes=>outcomes.map(win=>({win,zodiac:'龙'}));
const stakes=(p,r)=>Array.from(simulate(p,rounds(r)).slice(1),v=>v.stake/100);
assert.deepEqual(stakes(PLANS[0],[true,true,true,true]),[500,1000,2000,500]);
assert.deepEqual(stakes(PLANS[0],[true,false,true]),[500,1000,500]);
assert.deepEqual(stakes(PLANS[1],[true,false,true]),[500,1000,2000]);
assert.equal(SAMPLE.length,30);assert.equal(SAMPLE.filter(r=>r.win).length,22);
for(const scene of SCENARIOS){assert.equal(scene.rounds.length,30);for(const plan of PLANS)for(const step of simulate(plan,scene.rounds)){assert.equal(step.stake%10000,0);assert(step.balance>=0)}}
assert.equal(simulate(PLANS[0],[{win:true,zodiac:'马'}])[1].delta,35000);
assert.equal((get('distribution').innerHTML.match(/<tr>/g)||[]).length,3);
get('reroll').onclick();assert.equal((get('periods').innerHTML.match(/<tr>/g)||[]).length,30);
assert.equal(SCENARIOS.length,1);
assert(!fs.readFileSync(__dirname+'/strategy-visualizer.html','utf8').includes('id="horse"'));
for(const n of [15,30]){
 get('horizons').click({target:{closest:()=>({dataset:{horizon:String(n)}})}});
 assert.equal(SCENARIOS[0].rounds.length,n);
 assert.equal((get('periods').innerHTML.match(/<tr>/g)||[]).length,n);
 assert.equal(get('distribution-horizon').textContent,n);
 get('reroll').onclick();assert.equal(SCENARIOS[0].rounds.length,n);
 assert.equal(get('progress').max,n);
}
for(const value of [65,0,100,120,-5]){
 get('probability-number').change({target:{value:String(value)}});
 const expected=Math.max(0,Math.min(100,value));
 assert.equal(get('win-ratio').textContent,'对 '+expected+'%');
 assert.equal(get('loss-ratio').textContent,'错 '+(100-expected)+'%');
 if(expected===0||expected===100)assert(SCENARIOS[0].rounds.every(r=>r.win===(expected===100)));
 assert.equal((get('distribution').innerHTML.match(/<tr>/g)||[]).length,3);
}
get('probability').input({target:{value:'65'}});
get('probability-number').change({target:{value:''}});
assert.equal(get('probability-number').value,65);
assert.equal(get('win-ratio').textContent,'对 65%');
assert(!fs.readFileSync(__dirname+'/strategy-visualizer.html','utf8').includes('<div class="notice">'));
console.log('PASS: cycle rules, historical sample, 30-period simulations, whole hundreds, no overdraft, horse scoring, reroll and distribution rendering');
for(const count of [100,500]){
 get('probability-number').change({target:{value:'0'}});
 get('batch-buttons').click({target:{closest:()=>({dataset:{batch:String(count)}})}});
 assert(get('batch-summary').textContent.includes('已模拟 '+count+' 次'));
 const rows=[...get('distribution').innerHTML.matchAll(/<tr>(.*?)<\/tr>/g)];
 assert.equal(rows.length,3);
 const fixedCells=[...rows[2][1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m=>m[1]);
 assert.equal(fixedCells[1],'0');assert.equal(fixedCells[2],'−10,000');assert.equal(fixedCells[3],'0.0%');
}
get('probability-number').change({target:{value:'65'}});
const beforeBatch=JSON.stringify(SCENARIOS[0].rounds);
get('batch-buttons').click({target:{closest:()=>({dataset:{batch:'100'}})}});
assert.equal(JSON.stringify(SCENARIOS[0].rounds),beforeBatch);
console.log('PASS: 100/500 batches, exact average totals and net change, batch leaves displayed single run unchanged');
