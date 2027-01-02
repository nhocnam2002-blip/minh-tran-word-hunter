'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const plan=require('../public/reading-plan.js');
const fixture=require('./reading-fixture.cjs');
const strategy={mode:'strategy',minutes:[15,18,22],total:55,lock:true};
const start=(api,config=strategy)=>api('readingFullStart',{mode:'studio',paper:'vol9-t1',config});
const minute=60000;

test('Only complete published sets are eligible, with fixed exam or an exact custom split',()=>{
  const {tests}=fixture();
  assert.equal(plan.papers(tests).length,2);
  tests[2].published=false;
  assert.equal(plan.papers(tests).length,1);
  assert.equal(plan.papers(tests.slice(0,5)).length,0);
  assert.equal(plan.identity('real-exams-t10').label,'VOL 1 · Test 10');
  for(const bad of [{minutes:[15,19,22]},{minutes:[0,33,22]},{total:54},{minutes:[15.5,17.5,22]},{lock:'true'}]){
    assert.equal(plan.valid({...strategy,...bad}),false);
  }
  const exam=plan.start({...strategy,mode:'exam'},0);
  assert.deepEqual(exam.minutes,[20,20,20]);assert.equal(exam.total,60);assert.equal(exam.lock,false);
  const second=plan.advance(exam,20*minute);
  assert.equal(second.stage,1);assert.equal(second.view,0);
});
test('Browsing an incomplete passage never stops its clock. Leaving the next cancels the grace period',()=>{
  const p=plan.start({...strategy,rollover:false},0);
  assert.equal(plan.visit(p,100,1,false,true).stage,0);
  const next=plan.visit(p,200,1,true,false);
  const back=plan.visit(next,300,0,true,false);
  assert.equal(plan.advance(back,2*minute).stage,0);
  assert.equal(plan.advance(next,minute+200).stage,0);
  const after=plan.advance(next,minute+201);
  assert.equal(after.stage,1);assert.equal(after.ends,minute*19+201);
  assert.equal(plan.advance(after,minute*22).view,2);
  assert.equal(plan.advance(after,minute*45).stage,3);
});
test('Unused seconds automatically roll into P2 and P3 without extending the overall time',()=>{
  for(const lock of [true,false]){
    const initial=plan.start({...strategy,lock},0);
    const second=plan.visit(initial,12*minute,1,true,true);
    assert.equal(second.ends-second.started,21*minute);
    assert.equal(second.closed[0].rollover,3*minute);
    const third=plan.visit(second,30*minute+500,2,true,true);
    assert.equal(third.ends-third.started,25*minute-500);
    assert.equal(third.ends,55*minute);
    assert.equal(plan.advance(third,55*minute).stage,3);
    const timedOut=plan.advance(initial,15*minute);
    assert.equal(timedOut.closed[0].rollover,0);
    assert.equal(timedOut.ends,33*minute);
  }
});
test('Server enforces both handovers, revision consistency and locking on reload',async t=>{
  let now=1000000;
  t.mock.method(Date,'now',()=>now);
  const {api,rows}=fixture();
  await assert.rejects(start(api,{...strategy,total:60}),/split/);
  const initial=await start(api),attemptId=initial.attempt.id;
  assert.equal(initial.test.sections[0].questions[0].answers,undefined);
  const body={attemptId,view:1,answers:['city','city','','','',''],marks:[[],[],[]],revision:initial.revision};
  now+=5*minute;
  let ack=await api('readingDraft',body);
  assert.equal(ack.full.stage,0);assert.equal(ack.full.since,now);
  await assert.rejects(api('readingDraft',body),/another tab/);
  now+=1000;body.answers[2]='city';body.revision=ack.revision;
  ack=await api('readingDraft',body);
  assert.equal(ack.full.stage,1);assert.equal(ack.full.closed[0].ms,5*minute+1000);
  body.answers[0]='late';body.answers[3]='city';body.view=2;body.revision=ack.revision;
  ack=await api('readingDraft',body);
  assert.equal(ack.answers[0],'city');
  now+=minute+1;
  const resumed=await api('readingState',{attemptId});
  assert.equal(resumed.full.stage,2);
  assert.equal(resumed.full.view,2);
  assert.equal(resumed.full.ends,initial.deadline);
  rows.delete('reading-test-vol9-t1-p2');
  now=initial.deadline;
  const result=await api('readingDraft',{...body,answers:Array(6).fill('city'),revision:ack.revision});
  assert.equal(result.status,'finished');assert.equal(result.result.score,4);
  assert.equal(result.test.sections[1].questions[1].explanation,'The destination was the city.');
  assert.equal(result.result.seconds,55*60);
});
test('A late save on an incomplete passage cannot override the time lock',async t=>{
  let now=1000000;t.mock.method(Date,'now',()=>now);
  for(const lock of [false,true]){
    const {api}=fixture(),initial=await start(api,{...strategy,lock}),attemptId=initial.attempt.id;
    now+=15*minute;
    const late=await api('readingDraft',{attemptId,revision:initial.revision,view:0,
      marks:[[],[],[]],answers:['city','','','','','']});
    assert.equal(late.full.stage,1);
    assert.equal(late.full.view,lock?1:0);
    assert.equal(late.answers[0],lock?'':'city');
    assert.equal(late.full.ends,now+18*minute);
    now+=18*minute;
    const reopened=await api('readingState',{attemptId});
    assert.equal(reopened.full.stage,2);assert.equal(reopened.full.view,lock?2:0);
  }
});
test('Unlocked review keeps the full budget and allows edits until the total expires',async t=>{
  let now=1000000;t.mock.method(Date,'now',()=>now);
  const {api}=fixture(),initial=await start(api,{...strategy,lock:false,rollover:false}),attemptId=initial.attempt.id;
  now+=minute;
  const body={attemptId,view:1,answers:['city','city','city','','',''],marks:[[],[],[]],revision:initial.revision};
  const ack=await api('readingDraft',body);
  now+=41*minute;
  const review=await api('readingState',{attemptId});
  assert.equal(review.full.stage,3);assert.equal(review.status,'active');
  body.answers[0]='';body.revision=ack.revision;body.view=0;
  assert.equal((await api('readingDraft',body)).answers[0],'');
  now+=13*minute;
  const result=await api('readingState',{attemptId});
  assert.equal(result.status,'finished');assert.equal(result.result.score,2);assert.equal(result.result.seconds,55*60);
});
