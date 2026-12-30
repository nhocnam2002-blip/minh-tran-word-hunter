'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const createReading=require('../shared/reading.cjs');
const {sample}=createReading;
function fixture(t){
  let now=1800000000000;
  t.mock.method(Date,'now',()=>now);
  const rows=new Map();
  const teacher={role:'teacher',sub:'host'},student={role:'student',sub:'player'};
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  async function db(table,query,method='GET',body){
    assert.equal(table,'wh_workspace');
    if(method==='POST'){
      if(rows.has(body.id))return [];
      rows.set(body.id,structuredClone(body));
      return [body];
    }
    const params=new URLSearchParams(query);
    const row=rows.get(params.get('id')?.slice(3));
    if(!row)return [];
    if(method==='PATCH'){
      if(params.get('data->>revision')!=='eq.'+row.data.revision)return [];
      row.data=structuredClone(body.data);
    }
    return [structuredClone(row)];
  }
  const handler=createReading({db,auth:{requireUser:async e=>e.user},fail,id:randomUUID,sign:value=>value.replace(/:/g,'-'),eq:(a,b)=>a===b,consumeBudget:async()=>{}});
  const call=(action,body,user=student)=>handler(action,body,{user,headers:{authorization:'mock'}});
  const start=async()=>call('readingStart',{id:sample.id,mode:'escape'});
  const answer=(s,value,requestId=randomUUID())=>call('readingAnswer',{attemptId:s.attempt.id,index:s.index,answer:value,requestId});
  return {call,teacher,start,answer,advance:ms=>{now+=ms;},rows};
}

test('each incorrect response locks for 30 seconds, then only the next hint tier becomes available',async t=>{
  const {call,start,answer,advance}=fixture(t);
  let s=await start();
  const attemptId=s.attempt.id;
  assert.equal(s.test.chestMessage,'');
  for(let n=1;n<=3;n++){
    const id=randomUUID();
    s=await answer(s,'false',id);
    assert.equal(s.good,false);
    assert.equal(s.lockedUntil-s.serverNow,30000);
    assert.equal(s.questionWrong,n);
    assert.equal((await answer(s,'false',id)).questionWrong,n);
    assert.equal(s.test.questions[0].hintParagraphs,n>=2?'A':'');
    assert.equal(s.test.questions[0].hintSentence,n>=3?sample.questions[0].hintSentence:'');
    assert.equal(s.test.chestMessage,'');
    advance(29999);
    await assert.rejects(answer(s,'true'),{status:409});
    const saved=await call('readingState',{attemptId});
    assert.equal(saved.lockedUntil-saved.serverNow,1);
    assert.equal(saved.questionWrong,n);
    advance(1);
  }
  s=await answer(s,'true');
  assert.equal(s.index,1);assert.equal(s.questionWrong,0);
  assert.equal(s.lockedUntil,0);assert.equal(s.test.questions[1].hintParagraphs,'');
  assert.equal(s.test.questions[1].hintSentence,'');assert.equal(s.wrong,3);
  s=await answer(s,'false');s=await answer(s,'not given');
  await assert.rejects(call('readingReward',{attemptId,reward:'lens'}),{status:400});
  s=await answer(s,'lake');advance(30000);s=await answer(s,'rainwater');
  assert.equal(s.index,4);assert.equal(s.test.chestMessage,'');
  s=await answer(s,'workshop');
  assert.equal(s.status,'finished');assert.equal(s.test.chestMessage,sample.chestMessage);
  assert.equal((await call('readingState',{attemptId})).test.chestMessage,sample.chestMessage);
});

test('late Reading Studio and Escape Room joins use the running room deadline',async t=>{
  const {call,teacher,advance}=fixture(t);
  for(const mode of ['studio','escape']){
    const {room}=await call('readingCreateRoom',{id:sample.id,mode,minutes:10},teacher);
    const started=await call('readingRoomStart',{roomId:room.id,minutes:10},teacher);
    advance(30000);
    const late=await call('readingJoin',{roomId:room.id});
    assert.equal(late.status,'active');
    assert.equal(late.index,0);
    assert.equal(late.room.deadline,started.room.deadline);
    assert.ok(late.room.deadline<Date.now()+late.room.minutes*60000);
    await call('readingRoomEnd',{roomId:room.id},teacher);
    await assert.rejects(call('readingJoin',{roomId:room.id},{role:'student',sub:'different'}),{status:409});
  }
});

test('time expiry cannot unlock the treasure, and Studio results do not include the prize',async t=>{
  const {call,start,advance}=fixture(t);
  const a=await start(),b=await call('readingStart',{id:sample.id,mode:'studio'});
  advance(13*60000);
  for(const s of [a,b]){
    const result=await call('readingState',{attemptId:s.attempt.id});
    assert.equal(result.status,'finished');assert.equal(result.test.chestMessage,'');
  }
});

test('only the teacher can set a race-specific prize, and only finishers receive it',async t=>{
  const {call,teacher,answer}=fixture(t);
  for(const earlyEnd of [true,false]){
    const {room}=await call('readingCreateRoom',{id:sample.id,mode:'escape'},teacher);
    const roomId=room.id;
    const join=await call('readingJoin',{roomId});
    const attemptId=join.attempt.id;
    const chestMessage='Phần thưởng của lớp!\n+5 điểm';
    await assert.rejects(call('readingRoomStart',{roomId,chestMessage}),{status:403});
    await assert.rejects(call('readingRoomStart',{roomId,chestMessage:'x'.repeat(401)},teacher),{status:400});
    const started=await call('readingRoomStart',{roomId,chestMessage},teacher);
    assert.ok(!('chestMessage' in started.room));
    assert.ok(!('chestMessage' in (await call('readingRoomInfo',{roomId})).room));
    let state=await call('readingState',{attemptId});
    if(earlyEnd){
      await call('readingRoomEnd',{roomId},teacher);
      const result=await call('readingState',{attemptId});
      assert.equal(result.status,'finished');assert.equal(result.test.chestMessage,'');
    }else{
      for(const q of sample.questions){
        assert.equal(state.test.chestMessage,'');
        state=await answer(state,q.answers[0]);
      }
      assert.equal(state.test.chestMessage,chestMessage);
    }
  }
});
test('sentence-only test exposes a paragraph index on miss two and no early hint via old rewards',async t=>{
  const {rows,call,start,answer,advance}=fixture(t);
  let s=await start();
  const row=rows.get('reading-attempt-'+s.attempt.id).data;
  row.testId='synthetic';row.testRevision='test-1';row.rewards={lens:0};
  const q={...sample.questions[0],hintParagraphs:'',hintSentence:'At first, the gardeners watered the plants with tap water.'};
  rows.set('reading-revision-synthetic-test-1',{data:{...sample,questions:[q,...sample.questions.slice(1)]}});
  s=await answer(s,'false');
  assert.equal(s.test.questions[0].hintSentence,'');assert.equal(s.test.questions[0].hintBlock,undefined);
  advance(30000);s=await answer(s,'false');
  assert.equal(s.test.questions[0].hintBlock,1);assert.equal(s.test.questions[0].hintSentence,'');
  advance(30000);s=await answer(s,'false');assert.equal(s.test.questions[0].hintSentence,q.hintSentence);
});

test('passage and question highlights survive a locked retry without extending it or advancing hints',async t=>{
  const {call,start,answer,advance}=fixture(t);
  let s=await answer(await start(),'false');
  const attemptId=s.attempt.id,unlock=s.lockedUntil;
  const marks=[{start:0,end:7,color:'yellow',note:''},{scope:'q:0:prompt',start:4,end:12,color:'yellow',note:''}];
  advance(12000);
  await call('readingAnnotate',{attemptId,annotations:marks});
  s=await call('readingState',{attemptId});
  assert.deepEqual(s.annotations,marks);
  assert.equal(s.lockedUntil,unlock);
  assert.equal(s.test.questions[0].hintParagraphs,'');
  advance(18000);
  s=await answer(s,'false');
  assert.deepEqual(s.annotations,marks);
  assert.equal(s.test.questions[0].hintParagraphs,'A');
  advance(30000);
  s=await answer(s,'true');
  assert.deepEqual(s.annotations,marks);
  assert.equal(s.index,1);
});

test('flowchart answer pairs work in either order and reject reusing an answer',()=>{
  const {parseTest,correctAt}=require('../shared/reading-rules.cjs');
  const parsed=parseTest({title:'Water filter',passage:'Mix clay and water.',questions:[1,2].map(originalNumber=>({
    originalNumber,type:'flowchart-completion',prompt:'Complete the mix.',pairGroup:'mix',answers:['clay','water'],limit:1
  }))},message=>{throw new Error(message);});
  assert.equal(correctAt(parsed,['clay','water'],1),true);
  assert.equal(correctAt(parsed,['water','clay'],1),true);
  assert.equal(correctAt(parsed,['water','water'],1),false);
});

test('three order-independent choice slots accept any order with no repeated choice', async t=>{
  const {parseTest,correctAt}=require('../shared/reading-rules.cjs');
  const options=['A. Alpha','B. Beta','C. Gamma','D. Delta'];
  const input={title:'Choose three',passage:'Alpha, Beta and Gamma are eligible.',minutes:10,questions:[1,2,3].map(originalNumber=>({
    type:'multiple-choice',prompt:'Choose THREE eligible options.',originalNumber,options,answers:['a','b','c'],pairGroup:'three'
  }))};
  const fail=message=>{throw new Error(message)};
  const parsed=parseTest(input,fail);
  assert.deepEqual(['c','a','b'].map((_,i)=>correctAt(parsed,['c','a','b'],i)),[true,true,true]);
  assert.deepEqual(['a','c','a'].map((_,i)=>correctAt(parsed,['a','c','a'],i)),[true,true,false]);
  assert.throws(()=>parseTest({...input,questions:input.questions.slice(0,2)},fail),/distinct accepted answers/);
  const {call,answer,advance,teacher}=fixture(t);
  const {test:created}=await call('readingSave',{test:input},teacher);
  await call('readingManage',{id:created.id,revision:created.revision,operation:'publish',value:true},teacher);
  let state=await call('readingStart',{id:created.id,mode:'escape'});
  state=await answer(state,'c');
  state=await answer(state,'c');
  assert.equal(state.good,false);
  assert.equal(state.index,1);
  advance(30000);
  state=await answer(state,'a');
  state=await answer(state,'b');
  assert.equal(state.result.score,3);
});

test('verified passage layout keeps paragraph boundaries and character offsets',()=>{
  const {format}=require('../public/passage-layout.js');
  const wrapped='They listen to rain over the ocean,\nacoustically measuring not only wind.';
  const double='The populations around the world. In\n\nboth developed and developing countries.';
  const initial='Separate sentence.\n\n'+wrapped+'\n\n'+double;
  const formatted=format(initial);
  assert.equal(formatted,initial.replace('ocean,\nacoustically','ocean, acoustically')
    .replace('world. In\n\nboth','world. In  both'));
  assert.equal(formatted.length,initial.length);
  assert.equal(formatted.indexOf('countries'),initial.indexOf('countries'));
  assert.equal(format('Section A\n\nThe article begins here.'),'Section A\n\nThe article begins here.');
});

test('restored word in Bats to the Rescue preserves stored highlight boundaries',()=>{
  const {project}=require('../public/passage-layout.js');
  const prefix="*How Madagascar's bats are helping to save the rainforest*\n\nThere are few places in the ";
  const phrase='(echolocation used by bats to target their prey)';
  const source=(prefix+phrase).padEnd(5514,' ');
  const start=prefix.length,end=start+phrase.length;
  const usedAt=source.indexOf('used by bats');
  const view=project(source,value=>value);
  assert.equal(view.text.length,source.length);
  assert.equal(view.plain(start,end),'(echolocation sequences used by bats to target their prey)');
  assert.equal(view.plain(usedAt,end),'used by bats to target their prey)');
  assert.match(view.render(start,end),/<span data-passage-insertion>sequences <\/span>/);
  const ambiguous=(prefix+phrase+' '+phrase).padEnd(source.length,' ');
  assert.equal(project(ambiguous,value=>value).plain(start,end),phrase);
});
