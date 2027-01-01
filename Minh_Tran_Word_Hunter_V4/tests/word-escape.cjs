'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const create=require('../shared/word-escape.cjs');
const bank=require('../shared/word-escape.json');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync(require.resolve('../public/confused-lesson.js'),'utf8'),{window});
const {topics,pairs,clues,missions}=window.WhConfusedLesson;

test('50 glossary records, 10 comparisons and 60 two-door messages',()=>{
  assert.deepEqual([topics.length,pairs.length,clues.length,missions.length],[3,50,4,6]);
  assert.equal(topics[2].children.filter(t=>t.html.includes('<details')).length,10);
  for(const {id} of missions){
    assert.equal(bank[id].length,10);
    for(const [i,q] of bank[id].entries()){
      assert.equal(new Set(q.options).size,2);
      assert.ok(q.vi&&q.why&&[0,1].includes(q.correct));
      if(id==='05B')assert.equal(q.options[0].replace(/\*\*.+?\*\*/,''),q.options[1].replace(/\*\*.+?\*\*/,''));
      else{
        const p=pairs[(Number(id)-1)*10+i];
        assert.equal(p.id,q.ref);
        assert.ok(q.text.includes('______'));
        assert.equal(p.meanings.length,2);
        for(const option of q.options)assert.ok(p.label.toLowerCase().includes(option.toLowerCase()),option);
      }
    }
  }
});
function fixture(){
  let state,rev=0,t=500,view;
  const svc=create({id:()=>String(++rev),consumeBudget:async()=>{},now:()=>t,
    fail:(msg,status=400)=>{throw Object.assign(Error(msg),{status});},
    db:async(_,q,method='GET',body)=>{
      if(method!=='GET'){
        if(method==='POST'&&state)return [];
        if(method==='PATCH'&&!q.endsWith('eq.'+state.revision))return [];
        state=structuredClone(body.data);
      }
      return state?[{data:structuredClone(state)}]:[];
    }});
  async function step(op,extra={}){
    view=await svc({sub:'pilot'},{mission:view?.mission||'01',op,revision:view?.revision??null,...extra});return view;
  }
  function side(){
    const q=view.review||view.play,card=bank[view.mission][q.i];
    return q.options.indexOf(card.options[card.correct]);
  }
  return {step,side,advance:n=>t+=n,get state(){return state;}};
}
test('resume, capture, review, stale revisions and first-clear XP persist across both exits',async()=>{
  const f=fixture();
  await assert.rejects(f.step('start',{mission:'05B'}),{status:403});
  const v=await f.step('start');
  assert.deepEqual(Object.keys(v.play).sort(),['i','opened','options','paused','ref','text']);
  f.advance(1000);
  await f.step('pause');f.advance(30000);
  assert.deepEqual((await f.step('start')).play,v.play);
  const saved=f.state.entries['01'].flips;
  const bad=await f.step('choose',{side:1-f.side(),i:0});
  assert.equal(bad.report.used,1000);
  assert.equal(bad.report.captures,1);
  const q=await f.step('review',{i:0});
  assert.equal(q.report,undefined);
  assert.deepEqual(q.review.options,v.play.options.slice().reverse());
  await assert.rejects(f.step('practice',{i:0,side:f.side(),note:' '}),{status:400});
  const review=await f.step('practice',{i:0,side:f.side(),note:'turning point'});
  assert.equal(review.review.feedback.xp,0);
  assert.equal(review.report.review[0].correct,1);
  assert.equal(review.report.first,0);
  for(const m of ['01','02','03','04','05B','05','01']){
    let cur=await f.step('start',{mission:m});
    assert.equal(cur.report,undefined);
    if(m==='01'&&!f.state.wins)assert.notDeepEqual(f.state.entries[m].flips,saved);
    const replay=f.state.wins===6;
    for(let i=0;i<10;i++){
      assert.equal(cur.play.i,i);
      const revision=cur.revision;
      f.advance(1500);
      cur=await f.step('choose',{i,side:f.side()});
      await assert.rejects(f.step('choose',{revision,i,side:0}),{status:409});
      const result=cur.play||cur.report;
      assert.equal(result.feedback.xp,replay?0:100);
      if(i<9){
        f.advance(7000);
        cur=await f.step('continue');
      }
    }
    assert.equal(cur.report.won,true);
    assert.equal(cur.report.first,m==='01'?9:10);
    assert.equal(cur.report.used,15000);
    assert.equal(cur.completed,m.startsWith('05')||replay?5:Number(m));
  }
  assert.equal(f.state.awards.length,60);
  const stats=require('../shared/student-progress.cjs')({db:async(_,q)=>q.includes('word-escape-')?[f.state]:[]});
  assert.equal((await stats.progress('pilot')).totalExp,6000);
  assert.equal((await stats.petProgress('pilot',{},Date.now())).food.soup,7);
});
