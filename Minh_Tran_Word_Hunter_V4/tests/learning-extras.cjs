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
  const fs=require('node:fs'),vm=require('node:vm');
  const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
  const dictionary=app.slice(app.indexOf('const translatedOptionMeanings='),app.indexOf('let studentStars='));
  const context=vm.createContext({builtInOptionMeanings:{},esc:s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c])});
  vm.runInContext(dictionary,context);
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
