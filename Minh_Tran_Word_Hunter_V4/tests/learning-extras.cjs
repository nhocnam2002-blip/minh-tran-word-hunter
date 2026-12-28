'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const create=require('../shared/learning-extras.cjs'),bank=require('../shared/decision-bank.json');
function fixture(){
  const rows=new Map(),now=Date.now(),owner={role:'teacher',sub:'host'},other={role:'teacher',sub:'other'},admin={role:'admin',sub:'admin'},student={role:'student',sub:'s1'},second={role:'student',sub:'s2'};
  const fail=(m,status=400)=>{throw Object.assign(Error(m),{status});},put=(id,data)=>rows.set(id,{id,data});
  const roomId='11111111-1111-1111-1111-111111111111',game=bank.games[0];
  put('scan-level-l1',{ownerId:'host',title:'Garden',count:3});
  put('scan-progress-1',{userId:'s1',name:'Learner',levelId:'l1',index:2,wrong:4,createdAt:now-10000,deadline:now+10000});
  put('scan-room-'+roomId,{owner:'host',levelId:'l1',title:'Live garden',count:3,startedAt:now-10000,status:'active',deadline:now+10000,expiresAt:now+10000});
  put('scan-player-'+roomId+'-p1',{name:'Room learner',index:3,wrong:1,completed:true});
  put('decision-attempt-1',{userId:'s1',gameId:game.id,answers:[{correct:true},{correct:false}],createdAt:new Date(now).toISOString()});
  put('decision-attempt-preview',{userId:'host',actorRole:'teacher',gameId:game.id,answers:[{correct:true}],createdAt:new Date(now).toISOString()});
  put('battle-room-1',{host:'host',startedAt:now-10000,deadline:now+10000,status:'active',map:{id:'m1',title:'Battle garden',count:5},players:[{id:'s1',name:'Learner',index:4,wrong:1}]});
  const feedbackId='feedback-'+'a'.repeat(64)+'-11111111-1111-1111-1111-111111111111';
  put(feedbackId,{createdAt:new Date(now).toISOString(),message:'A note'});
  async function db(table,query='',method='GET',body){
    assert.equal(table,'wh_workspace');const p=new URLSearchParams(query);
    let list=[...rows.values()].filter(row=>[...p].every(([key,value])=>{
      const v=key==='id'?row.id:key.startsWith('data->>')?row.data[key.slice(7)]:'';
      if(value.startsWith('eq.'))return String(v)===value.slice(3);
      if(value.startsWith('like.'))return String(v).startsWith(value.slice(5,-1));
      return true;
    }));
    if(method==='DELETE'){list.forEach(r=>rows.delete(r.id));return [];}
    if(method==='POST'){put(body.id,structuredClone(body.data));return [body];}
    list=list.slice(Number(p.get('offset')||0),Number(p.get('offset')||0)+Number(p.get('limit')||200));
    return list.map(row=>Object.fromEntries((p.get('select')||'id,data').split(',').map(f=>{
      const [alias,source=alias]=f.split(':');
      const key=source.split(/->>?/).at(-1);
      return [alias,source==='id'?row.id:source==='data'?structuredClone(row.data):structuredClone(row.data[key])];
    })));
  }
  const auth={requireUser:async(e,roles)=>{if(!roles.includes(e.user?.role))fail('Forbidden',403);return e.user;},listUsers:async()=>[{id:'s1',email:'learner@example.com',role:'student'},{id:'host',email:'teacher@example.com',role:'teacher'}]};
  const service=create({db,auth,fail,hash:s=>crypto.createHash('sha256').update(String(s)).digest(),consumeBudget:async()=>{}});
  return {service,owner,other,admin,student,second,feedbackId,rows,put};
}
test('vocabulary saves independently by mode and account, deduplicates words, and cannot remove another learner’s star',async()=>{
  const {service:s,student,second,owner}=fixture();
  const a=await s.vocabulary('vocabSave',{mode:'scan',term:'rainwater',meaning:'nước mưa'},{user:student});
  await s.vocabulary('vocabSave',{mode:'scan',term:'Rainwater'},{user:student});
  await s.vocabulary('vocabSave',{mode:'decision',term:'rainwater'},{user:student});
  const list=(await s.vocabulary('vocabList',{}, {user:student})).items;
  assert.equal(list.length,2);assert.equal(list.find(x=>x.mode==='scan').meaning,'nước mưa');
  await s.vocabulary('vocabRemove',{key:a.item.key},{user:second});
  assert.equal((await s.vocabulary('vocabList',{}, {user:second})).items.length,0);
  assert.equal((await s.vocabulary('vocabList',{}, {user:student})).items.length,2);
  await s.vocabulary('vocabRemove',{key:a.item.key},{user:student});
  assert.equal((await s.vocabulary('vocabList',{}, {user:student})).items.length,1);
  await assert.rejects(s.vocabulary('vocabList',{}, {user:owner}),{status:403});
  await assert.rejects(s.vocabulary('vocabSave',{mode:'fake',term:'word'},{user:student}),{status:400});
});
test('progress shows scan solo and live, Critical Strike, and Battlefield with server metrics and staff scope',async()=>{
  const {service:s,owner,other,admin,student}=fixture(),run=(source,user)=>s.progress({source},{user});
  assert.deepEqual((await run('scanSolo',owner)).attempts.map(x=>[x.mode,x.done,x.correct,x.wrong]),[['scan',2,2,4]]);
  assert.deepEqual((await run('scanRoom',owner)).attempts.map(x=>[x.status,x.done,x.wrong]),[['Completed',3,1]]);
  assert.equal((await run('scanSolo',other)).attempts.length,0);
  assert.equal((await run('scanRoom',other)).attempts.length,0);
  assert.equal((await run('decision',owner)).attempts.length,0);
  assert.deepEqual((await run('decision',admin)).attempts.map(x=>[x.name,x.correct,x.wrong]),[['learner',1,1]]);
  assert.deepEqual((await run('battle',owner)).attempts.map(x=>[x.correct,x.wrong]),[[3,1]]);
  assert.equal((await run('battle',other)).attempts.length,0);
  await assert.rejects(run('scanSolo',student),{status:403});
});
test('admin feedback starts unread, marking visible item clears only that admin’s notification',async()=>{
  const {service:s,admin,owner,second,feedbackId}=fixture(),run=(action,body,user=admin)=>s.feedback(action,body,{user});
  assert.equal((await run('feedbackUnread',{})).unread,true);
  await run('feedbackSeen',{id:feedbackId});
  assert.equal((await run('feedbackUnread',{})).unread,false);
  assert.equal((await run('feedbackUnread',{}, {role:'admin',sub:'another-admin'})).unread,true);
  await assert.rejects(run('feedbackUnread',{},owner),{status:403});
  await assert.rejects(run('feedbackSeen',{id:feedbackId},second),{status:403});
});

test('sentence paraphrasing: every handbook option has a Vietnamese meaning, even in historical reviews',()=>{
  const context=require('../public/word-hunter/study-review.js');
  const questions=require('../shared/knowledge-catalog.cjs').bank.filter(q=>q.id.startsWith('kl-ielts-reading-paraphrasing-'));
  assert.equal(questions.length,440);
  let options=0;
  for(const q of questions){
    assert.equal(q.options.length,4);
    for(const o of q.options){
      const vi=context.optionMeaning(q,o);
      assert.ok(vi&&vi!==o.text&&/[ăâđêôơưạ-ỹ]/iu.test(vi),o.text);
      options++;
    }
    const html=context.paraphraseAnswerMeanings(q);
    assert.equal((html.match(/class="review-meaning"/g)||[]).length,4);
    assert.match(html,/choice correct/);
    assert.match(html,/choice wrong/);
    assert.ok(!html.includes('Chưa có nghĩa tiếng Việt.'));
  }
  assert.equal(options,1760);
  assert.equal(context.optionMeaning(questions[0],questions[0].options[0]),'Dân số giảm mạnh.');
  assert.equal(context.optionMeaning(questions[0],questions[0].options[1]),'Kỹ thuật này được sử dụng rộng rãi.');
  assert.equal(context.optionMeaning(questions[0],{...questions[0].options[0],vi:'Nghĩa tùy chỉnh'}),'Nghĩa tùy chỉnh');
});

function scanningFixture(){
  const text='A circuit was designed. Circuit testing followed. That circuit worked. Circuitry is different. A new circuit was built.';
  const word='circuit',start=text.indexOf('circuit worked'),target={kind:'synonym',clue:'closed electrical path',quote:word,start,end:start+word.length,meaningVi:'mạch điện'};
  const levelId=crypto.randomUUID(),level={text,title:'Circuit example',book:20,test:1,passage:1,targets:[target],count:1,published:true,revision:crypto.randomUUID(),hintLimit:5};
  const rows=new Map([['scan-level-'+levelId,{id:'scan-level-'+levelId,data:level}]]);
  const teacher={user:{role:'teacher',sub:'owner',email:'teacher@example.test'}},student={user:{role:'student',sub:'learner',email:'learner@example.test'},headers:{authorization:'test'}};
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  const auth={requireUser:async(event,roles)=>{if(!roles.includes(event.user?.role))fail('Forbidden',403);return event.user;}};
  async function db(table,query='',method='GET',body){
    assert.equal(table,'wh_workspace');
    if(method==='POST'){
      if(rows.has(body.id))return [];
      rows.set(body.id,structuredClone(body));return [structuredClone(body)];
    }
    const params=new URLSearchParams(query);
    const found=[...rows.values()].filter(row=>[...params].every(([key,value])=>{
      const v=key==='id'?row.id:key.startsWith('data->>')?row.data[key.slice(7)]:undefined;
      if(value.startsWith('eq.'))return String(v)===value.slice(3);
      if(value==='is.null')return v==null;
      if(value.startsWith('like.'))return String(v).startsWith(value.slice(5,-1));
      return true;
    }));
    if(method==='PATCH'){for(const row of found)rows.set(row.id,{id:row.id,data:structuredClone(body.data)});return found.map(row=>({id:row.id,data:structuredClone(body.data)}));}
    const fields=params.get('select');
    return structuredClone(fields?found.map(row=>Object.fromEntries(fields.split(',').map(f=>{const [alias,source=alias]=f.split(':');return [alias,source==='id'?row.id:source==='data'?row.data:row.data[source.split(/->>?/).at(-1)]];}))):found);
  }
  const service=require('../shared/scanning-zone.cjs')({db,auth,fail,id:()=>crypto.randomUUID(),sign:value=>crypto.createHash('sha256').update(value).digest('base64url'),eq:(a,b)=>a===b,consumeBudget:async()=>{}});
  return {service,levelId,text,target,teacher,student,rows,db,auth,fail};
}

test('new students join active Scanning and Critical Strike rooms but cannot join ended rooms',async()=>{
  const {service,levelId,teacher,student,db,auth,fail}=scanningFixture();
  const room=(await service('scanRoomCreate',{id:levelId},teacher)).id;
  await service('scanRoomStart',{room},teacher);
  const {token}=await service('scanRoomJoin',{room,name:'Late learner'},student);
  assert.equal((await service('scanRoomState',{room,token},student)).room.status,'active');
  const decision=require('../shared/decision.cjs')({db,auth,fail,id:()=>crypto.randomUUID()});
  const target=(await decision('decisionRoomCreate',{gameId:bank.games[0].id,minutes:10},teacher)).id;
  await decision('decisionRoomStart',{room:target},teacher);
  const joined=await decision('decisionRoomJoin',{room:target},student);
  assert.equal(joined.room.status,'active');
  assert.ok(joined.question);
  await decision('decisionRoomEnd',{room:target},teacher);
  const other={user:{...student.user,sub:'late-other'},headers:student.headers};
  await assert.rejects(decision('decisionRoomJoin',{room:target},other),{status:409});
});
test('Scanning Zone accepts each whole-word occurrence and rejects partial words or extra text',()=>{
  const {rangesFor,matchesSelection}=require('../public/scanning-match.js');
  const {text,target}=scanningFixture();
  assert.deepEqual(rangesFor(text,target).map(r=>text.slice(r.start,r.end)),['circuit','Circuit','circuit','circuit']);
  for(const r of rangesFor(text,target))assert.ok(matchesSelection(text,target,r.start,r.end));
  const partial=text.indexOf('Circuitry');
  assert.equal(matchesSelection(text,target,partial,partial+7),false);
  assert.equal(matchesSelection(text,target,2,8),false);
  assert.equal(matchesSelection(text,target,2,10),false);
  const phrases='A power supply, POWER\nSUPPLY and power   supply. Power supplier.';
  const phrase={start:2,end:14};
  assert.deepEqual(rangesFor(phrases,phrase).map(r=>phrases.slice(r.start,r.end)),['power supply','POWER\nSUPPLY','power   supply']);
  const overlap='a a a';
  assert.deepEqual(rangesFor(overlap,{start:0,end:3}),[{start:0,end:3},{start:2,end:5}]);
  const symbols='C++ C++ C+';
  assert.deepEqual(rangesFor(symbols,{start:0,end:3}),[{start:0,end:3},{start:4,end:7}]);
});
test('solo and live Scanning Zone grade the earlier repeat, keep canonical hints, and store one completed question',async()=>{
  const {service,levelId,text,target,teacher,student,rows}=scanningFixture();
  const first=text.indexOf('circuit'),partial=text.indexOf('Circuitry');
  const solo=await service('scanOpen',{id:levelId},student);
  assert.equal(solo.level.targets[0].start,undefined);
  const wrong=await service('scanAnswer',{id:levelId,cursor:solo.cursor,start:partial,end:partial+7,request:crypto.randomUUID()},student);
  assert.equal(wrong.correct,false);assert.equal(wrong.wrong,1);assert.equal(wrong.start,undefined);
  const hint=await service('scanHint',{id:levelId,cursor:solo.cursor,kind:'answer'},student);
  assert.deepEqual(hint.range,{start:target.start,end:target.end});
  const good=await service('scanAnswer',{id:levelId,cursor:solo.cursor,start:first,end:first+7,request:crypto.randomUUID()},student);
  assert.equal(good.correct,true);assert.equal(good.wrong,1);assert.equal(good.index,0);assert.equal(good.start,target.start);
  const progress=[...rows.values()].find(r=>r.id.startsWith('scan-progress-')).data;
  assert.equal(progress.index,1);assert.equal(progress.completed,true);
  const room=(await service('scanRoomCreate',{id:levelId},teacher)).id;
  const token=(await service('scanRoomJoin',{room,name:'Learner'},student)).token;
  await service('scanRoomStart',{room},teacher);
  const state=await service('scanRoomState',{room,token},student);
  assert.equal(state.level.targets[0].start,undefined);
  const request=crypto.randomUUID(),upper=text.indexOf('Circuit testing');
  const payload={room,token,index:0,start:upper,end:upper+7,request};
  const response=await service('scanRoomAnswer',payload,student);
  assert.equal(response.correct,true);assert.equal(response.wrong,0);
  assert.deepEqual(await service('scanRoomAnswer',payload,student),response);
  const resumed=await service('scanRoomState',{room,token},student);
  assert.equal(resumed.completed.length,1);assert.equal(resumed.completed[0].start,target.start);
  assert.equal(resumed.wrong,0);
});
test('Scanning Zone browser markup highlights every occurrence only after solving and preserves text offsets',()=>{
  const fs=require('node:fs'),vm=require('node:vm'),match=require('../public/scanning-match.js');
  const script=fs.readFileSync(require.resolve('../public/scanning-zone.js'),'utf8');
  const source=script.slice(script.indexOf('function readingMarkup('),script.indexOf('const localDeadline='));
  const scope=vm.createContext({window:{WhScanningMatch:match},escape:s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c])});
  vm.runInContext(source,scope);
  const {text,target}=scanningFixture(),level={text};
  assert.equal(scope.readingMarkup(level,[],null,null,null),text);
  const rendered=scope.readingMarkup(level,[{...target,index:0}],null,null,null);
  const marks=[...rendered.matchAll(/<mark class="scan-color-0">([^<]+)<\/mark>/g)].map(m=>m[1]);
  assert.deepEqual(marks,['circuit','Circuit','circuit','circuit']);
  assert.equal(rendered.replace(/<\/?mark[^>]*>/g,''),text);
  assert.match(rendered,/Circuitry is different/);
});

test('Critical Strike Live Room waits for host, resumes a student, shows teacher-only details, updates time and closes',async()=>{
  const {db,auth,fail,teacher,student}=scanningFixture();
  const service=require('../shared/decision.cjs')({db,auth,fail,id:()=>crypto.randomUUID()});
  const game=bank.games[0],q=bank.questions[game.questions[0]],other={user:{role:'teacher',sub:'other'}};
  const {id:room}=await service('decisionRoomCreate',{gameId:game.id,minutes:10},teacher);
  await assert.rejects(service('decisionRoomCreate',{gameId:game.id},student),{status:403});
  const joined=await service('decisionRoomJoin',{room},student);
  assert.equal(joined.room.status,'waiting');assert.equal(joined.question,undefined);
  const attemptId=joined.attempt.id;
  assert.equal((await service('decisionRoomJoin',{room},student)).attempt.id,attemptId);
  await assert.rejects(service('decisionAnswer',{attemptId,index:0,values:['test']},student),{status:409});
  await assert.rejects(service('decisionRoomBoard',{room},other),{status:403});
  await service('decisionRoomStart',{room},teacher);
  const active=await service('decisionState',{attemptId},student);
  assert.equal(active.room.status,'active');assert.equal(active.question.answer,undefined);
  const values=q.blanks.length?q.blanks.map(options=>options[0]):[q.answer];
  const answer=await service('decisionAnswer',{attemptId,index:0,values},student);
  assert.equal(answer.attempt.score,1);
  const board=await service('decisionRoomBoard',{room},teacher);
  assert.equal(board.board.length,1);assert.deepEqual(board.board[0].answers,[true]);assert.equal(board.board[0].chosen,undefined);
  const detail=await service('decisionRoomDetail',{room,player:attemptId},teacher);
  assert.deepEqual(detail.questions[0].chosen,values);assert.equal(detail.questions[0].correct,true);assert.equal(detail.questions[1].correct,null);
  await assert.rejects(service('decisionRoomDetail',{room,player:attemptId},student),{status:403});
  const time=await service('decisionRoomTime',{room,minutes:30},teacher);
  assert.ok(time.room.deadline>active.room.deadline);
  await service('decisionRoomNote',{room,note:'Check evidence'},teacher);
  assert.equal((await service('decisionRoomPulse',{room},student)).room.note,'Check evidence');
  await service('decisionRoomEnd',{room},teacher);
  const final=await service('decisionState',{attemptId},student);assert.equal(final.room.status,'finished');assert.equal(final.question,undefined);assert.equal(final.review.length,1);
  await assert.rejects(service('decisionAnswer',{attemptId,index:1,values:['test']},student),{status:409});
});
test('Live room teacher controls and removal are scoped to the host of each mode',async()=>{
  const {service,levelId,teacher,student,db,auth,fail}=scanningFixture();
  const other={user:{role:'teacher',sub:'other'}};
  const {id:room}=await service('scanRoomCreate',{id:levelId},teacher);
  const {token}=await service('scanRoomJoin',{room,name:'Learner'},student);
  await assert.rejects(service('scanRoomTime',{room,minutes:15},other),{status:403});
  await service('scanRoomTime',{room,minutes:15},teacher);
  await service('scanRoomStart',{room},teacher);
  const before=await service('scanRoomPulse',{room,token},student);
  const after=await service('scanRoomTime',{room,minutes:30},teacher);
  assert.ok(after.room.deadline>before.room.deadline);
  await service('scanRoomNote',{room,note:'Read carefully'},teacher);
  assert.equal((await service('scanRoomPulse',{room,token},student)).room.note,'Read carefully');
  const board=await service('scanRoomBoard',{room},teacher);
  assert.equal(board.board.length,1);
  await service('scanRoomRemove',{room,player:board.board[0].id},teacher);
  assert.equal((await service('scanRoomBoard',{room},teacher)).board.length,0);
  await assert.rejects(service('scanRoomPulse',{room,token},student),{status:403});
  const critical=require('../shared/decision.cjs')({db,auth,fail,id:()=>crypto.randomUUID()});
  const {id:cr}=await critical('decisionRoomCreate',{gameId:bank.games[0].id},teacher);
  const j=await critical('decisionRoomJoin',{room:cr},student);
  await critical('decisionRoomRemove',{room:cr,player:j.attempt.id},teacher);
  await assert.rejects(critical('decisionRoomJoin',{room:cr},student),{status:403});
});
