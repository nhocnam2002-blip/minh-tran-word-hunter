'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const create=require('../shared/word-vault.cjs');
const decks=require('../shared/word-vault.json');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync(require.resolve('../public/word-family-lesson.js'),'utf8'),{window});
const {topics,records,missions}=window.WhFamilyLesson;
test('200 complete records, 9 topics and 100 playable cards with exact family IDs',()=>{
  assert.equal(records.length,200);
  assert.equal(missions.length,5);
  assert.equal(topics.length,9);
  assert.equal(decks.length,5);
  records.forEach(({id,forms,example},i)=>{
    assert.equal(id,String(i+1).padStart(3,'0'));
    assert.ok(example.toLowerCase().includes(forms[0][0]));
    assert.ok(forms.every(([word,pos,meaning])=>word&&pos&&meaning));
  });
  decks.forEach((level,i)=>{
    assert.equal(level.length,i<2?10:5);
    assert.equal(new Set(level.flatMap(g=>g.words)).size,20);
    for(const g of level){
      assert.equal(g.words.length,i<2?2:4);
      for(const w of g.words)assert.ok(records[+g.id-1].forms.some(([word])=>word===w));
    }
  });
});
const crypto=require("node:crypto");
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function fixture(){
  const rows=new Map();
  let time=1000;
  const db=async(table,query,method='GET',body,ignore)=>{
    assert.equal(table,'wh_workspace');
    const params=new URLSearchParams(query),key=params.get('id')?.slice(3)||body.id;
    const row=rows.get(key);
    if(method==='GET')return row?[{data:structuredClone(row)}]:[];
    if(method==='POST'){assert.ok(ignore);if(row)return [];}
    if(method==='PATCH'&&params.get('data->>revision')!=='eq.'+row.revision)return [];
    rows.set(key,structuredClone(body.data));
    return [{id:key}];
  };
  const service=create({db,id:crypto.randomUUID,fail,consumeBudget:async()=>{},now:()=>time});
  const run=(b,user='demo')=>service({sub:user},b);
  let v;
  async function step(op,extra={}){
    v=await run({op,mission:v?.mission||1,revision:v?.revision??null,...extra});
    return v;
  }
  return {run,step,rows,advance:ms=>time+=ms,get view(){return v;},deck:()=>rows.get("word-vault-demo").entries[v.mission].run.deck};
}
test('clock starts on first flip, pauses for each record, resumes across visits and persists wins',async()=>{
  const f=fixture();
  await assert.rejects(f.step('start',{mission:2}),{status:403});
  for(let mission=1;mission<=5;mission++){
    let v=await f.step('start',{mission});
    assert.equal(v.play.running,false);
    const deck=f.deck();
    assert.ok(!JSON.stringify(v.play).includes(deck[0].word));
    f.advance(340000);
    for(const family of decks[mission-1]){
      for(const w of family.words){
        f.advance(500);
        v=await f.step('flip',{index:deck.findIndex(c=>c.word===w)});
      }
      assert.equal(v.match.id,family.id);
      if(v.play){
        assert.equal(v.play.paused,family.id);
        assert.equal(v.play.running,false);
        const left=v.play.remaining;
        f.advance(900000);
        v=await f.step('start');
        assert.equal(v.play.remaining,left);
        await assert.rejects(f.step('flip',{index:0}),{status:409});
        v=await f.step('next');
        assert.ok(v.play.running);
      }
    }
    assert.equal(v.report.won,true);
    assert.equal(v.report.used,9500);
    assert.equal(v.progress[mission-1].completed,true);
    assert.equal((await f.step('read')).report.won,true);
  }
  assert.equal(f.rows.get('word-vault-demo').wins,5);
  assert.equal(f.rows.get('word-vault-demo').completedCount,5);
  assert.equal((await f.run({op:'list'},'student')).progress[1].unlocked,false);
  const service=require('../shared/student-progress.cjs')({db:async(_,q)=>q.includes('word-vault-')?[{wins:5}]:[]});
  assert.equal((await service.petProgress('demo',{},Date.now())).food.soup,5);
  await f.step('start',{mission:1});
  await f.step('flip',{index:1});
  f.advance(300001);
  vCheck(await f.step('read'));
  function vCheck(v){
    assert.equal(v.report.won,false);
    assert.equal(v.report.used,300000);
    assert.ok(v.progress.every(p=>p.completed));
  }
});
test('mixed family, timeout, retry, marks and duplicate flips are isolated per account',async()=>{
  const f=fixture();
  const start=await f.step('start');
  const deck=f.deck();
  await assert.rejects(f.step('flip',{index:20}),{status:400});
  await f.step('flip',{index:0});
  await assert.rejects(f.step('flip',{index:0}),{status:400});
  await assert.rejects(f.run({op:'flip',index:1,mission:1,revision:start.revision}),{status:409});
  f.advance(900);
  const miss=await f.step('flip',{index:deck.findIndex(c=>c.id!==deck[0].id)});
  assert.equal(miss.miss.length,2);
  assert.equal(miss.play.selected.length,0);
  assert.equal(miss.play.remaining,299100);
  const marks=await f.step('mark',{ids:['012','200'],field:'saved',value:true});
  assert.ok(marks.marks['012'].saved);
  await f.step('mark',{ids:['012'],field:'known',value:true});
  await f.step('mark',{ids:['012'],field:'saved',value:false});
  assert.deepEqual((await f.step('list')).marks['012'],{known:true});
  assert.deepEqual((await f.run({op:'list'},'other')).marks,{});
  await assert.rejects(f.step('mark',{ids:['201'],field:'saved',value:true}));
  f.advance(299100);
  const end=await f.step('flip',{index:2});
  assert.equal(end.report.won,false);
  assert.equal(end.progress[1].unlocked,false);
  assert.equal(end.report.errors.length,2);
  const retry=await f.step('start');
  assert.equal(retry.play.remaining,300000);
  assert.notDeepEqual(f.deck(),deck);
});
