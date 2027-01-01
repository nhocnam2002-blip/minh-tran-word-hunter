'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const create=require('../shared/word-evidence.cjs');
const cards=require('../shared/word-evidence.json');
const crypto=require('node:crypto');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
test('public lesson includes all five briefs and excludes private keys and implementation notes',()=>{
  const source=require('node:fs').readFileSync(require.resolve('../public/word-lesson.js'),'utf8');
  assert.doesNotMatch(source,/M0[1-5]-\d{2}|Ghi chú triển khai|Khóa đáp án/i);
  const window={};
  require('node:vm').runInNewContext(source,{window});
  assert.equal(window.WhWordLesson.missions.length,5);
  assert.equal(window.WhWordLesson.topics.length,6);
});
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
    v=await run({op,mission:v?.mission||1,revision:v?.revision??null,key:v?.play?.card.key,...extra});
    return v;
  }
  return {run,step,rows,advance:ms=>time+=ms,get view(){return v;}};
}
test('the three source texts supply distinct contexts across missions',()=>{
  const grams=new Map();
  const items=Object.entries(cards).filter(([key])=>key.startsWith('P'));
  assert.equal(items.length,200);
  for(const [key,card] of items){
    const words=card.text.toLowerCase().replace(/\*\*|[.,]/g,'').split(/\s+/);
    for(let i=3;i<words.length;i++){
      const gram=words.slice(i-3,i+1).join(' ');
      assert.ok(!grams.has(gram)||grams.get(gram)===key,key+' repeats '+grams.get(gram));
      grams.set(gram,key);
    }
  }
});

test('unfinished legacy missions resume without redealing',async()=>{
  const f=fixture();
  await f.step('start');
  const entry=f.rows.get('word-evidence-demo').entries[1];
  entry.run.deck=Object.keys(cards).filter(k=>k.startsWith('M01-'));
  delete entry.lastDeck;
  const resumed=await f.step('start');
  assert.equal(resumed.play.card.key,'M01-01');
  assert.equal((await f.step('move',{pick:correct(resumed)})).play.secured,1);
});
const correct=v=>cards[v.play.card.key].answer;
const wrong=v=>correct(v)==='Noun'?'Verb':'Noun';

test('Five shuffled decks, protected keys, paired contexts, durable unlocks and replay',async()=>{
  const f=fixture();
  assert.equal((await f.step('list')).progress.filter(p=>p.unlocked).length,1);
  await assert.rejects(f.step('start',{mission:2}),{status:403});
  const seen=new Set(),pairs=[];
  for(let mission=1;mission<=5;mission++){
    let v=await f.step('start',{mission});
    const order=[];
    for(let n=0;n<20;n++){
      const {key,text}=v.play.card;
      assert.ok(!seen.has(key));seen.add(key);order.push(key);
      assert.equal(v.play.secured,n);
      assert.ok(text.includes('**'+cards[key].target+'**'));
      assert.ok(!JSON.stringify(v).includes('"answer"'));
      if(mission>=3)assert.ok(cards[key].hint);
      if(mission===3&&n===0){
        const bad=await f.step('move',{pick:wrong(v)});
        assert.ok(bad.play.feedback.hint);
        assert.equal(bad.play.feedback.card,undefined);
        v=await f.step('continue');
      }
      v=await f.step('move',{pick:correct(v)});
      const feedback=(v.play||v.report).feedback;
      assert.equal(feedback.type,'correct');
      if(feedback.pair)pairs.push(cards[key].target);
      if(v.play)v=await f.step('continue');
    }
    assert.notDeepEqual(order,[...order].sort());
    assert.equal(v.report.rank,mission===3?'A':'S');
    assert.equal(v.report.xp,mission===3?190:200);
    assert.equal(v.progress[mission-1].completed,true);
    if(mission<5)assert.equal(v.progress[mission].unlocked,true);
  }
  assert.equal(seen.size,100);
  assert.equal(new Set(pairs).size,6);
  for(let mission=1;mission<=5;mission++){
    await f.step('start',{mission});
    const deck=f.rows.get('word-evidence-demo').entries[mission].run.deck;
    assert.equal(deck.length,20);
    assert.ok(deck.every(key=>!seen.has(key)));
    assert.equal(new Set(deck.map(key=>cards[key].source.split(' · ')[1])).size,3);
    for(const key of deck)seen.add(key);
  }
  assert.equal(new Set(Array.from(seen,k=>cards[k].target.toLowerCase())).size,200);
  for(const key of seen){
    const card=cards[key];
    assert.match(card.source,/^Orange 20 · Test [123] · Passage 3 · Đoạn [0-9]+$/);
    assert.ok(card.text.includes('**'+card.target+'**')&&card.why&&card.hint);
    if(card.contrast)assert.notEqual(card.contrast.answer,card.answer);
  }
  const again=await f.run({op:'list'});
  assert.ok(again.progress.every(p=>p.completed));
  assert.equal((await f.run({op:'list'},'other')).progress[1].unlocked,false);
  let replay=await f.step('start',{mission:1});
  for(let n=0;n<5;n++){
    replay=await f.step('move',{caught:true});
    if(replay.play)replay=await f.step('continue');
  }
  assert.equal(replay.report.rank,'F');
  assert.equal(replay.report.total,0);
  assert.ok(replay.progress.every(p=>p.completed));
  assert.equal(f.rows.get('word-evidence-demo').awards.length,5);
});

test('Watching, Warning, duplicate requests, saved feedback and 17/20 B report',async()=>{
  const f=fixture();
  let v=await f.step('start');
  await assert.rejects(f.step('move',{pick:'Article'}),{status:400});
  f.advance(7800);
  assert.ok((await f.step('move',{pick:'Verb'})).warning);
  f.advance(2000);
  const caught=await f.step('move',{pick:wrong(v)});
  assert.equal(caught.play.caught,1);
  assert.equal(caught.play.wrong,0);
  await assert.rejects(f.run({op:'move',mission:1,revision:v.revision,key:v.play.card.key,pick:'Verb'}),{status:409});
  await assert.rejects(f.step('move',{pick:'Verb'}),{status:409});
  f.advance(120000);
  v=await f.step('continue');
  assert.equal(v.play.clock.elapsed,0);
  for(let i=0;i<20;i++){
    if(i<3){
      v=await f.step('move',{pick:wrong(v)});
      assert.equal((await f.run({op:'read',mission:1})).play.feedback.type,'wrong');
      v=await f.step('continue');
    }
    v=await f.step('move',{pick:correct(v)});
    if(v.play)v=await f.step('continue');
  }
  const r=v.report;
  assert.deepEqual([r.rank,r.correct,r.total,r.xp,r.caught,r.wrong,r.mistakes.length],['B',17,20,170,1,3,3]);
  assert.equal(r.groups.find(g=>g.name==='Article').total,0);
  assert.equal((await f.run({op:'read',mission:1})).report.xp,170);
  assert.ok(r.mistakes.every(c=>c.pick!==c.answer&&c.why));
});

test('Two tabs cannot both score a card; only improvements increase account XP',async()=>{
  const f=fixture();
  let v=await f.step('start');
  const payload={op:'move',mission:1,revision:v.revision,key:v.play.card.key,pick:correct(v)};
  const results=await Promise.allSettled([f.run(payload),f.run(payload)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  v=await f.step('read');
  assert.equal(v.play.secured,1);
  for(let i=0;i<2;i++){
    while(v.play){
      if(v.play.feedback)v=await f.step('continue');
      v=await f.step('move',{pick:correct(v)});
    }
    assert.equal(v.report.earned,i?0:200);
    if(!i)v=await f.step('start');
  }
  const data=f.rows.get('word-evidence-demo');
  assert.equal(data.completedCount,1);
  assert.equal(data.wins,2);
  const service=require('../shared/student-progress.cjs')({db:async(table,q)=>q.includes('word-evidence-')?[data]:[]});
  assert.equal((await service.progress('demo')).totalExp,200);
  assert.equal((await service.petProgress('demo',{},Date.now())).food.soup,2);
});
