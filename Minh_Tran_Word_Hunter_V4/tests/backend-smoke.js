const assert=require('node:assert/strict');
Object.assign(process.env,{SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-only',SESSION_SECRET:'test-session-secret',OPENAI_API_KEY:'test-ai-key',OPENAI_MODEL:'mock-model'});
const tables={wh_student_profiles:new Map(),wh_workspace:new Map(),wh_sessions:new Map(),wh_results:new Map(),wh_invites:new Map(),wh_auth_sessions:new Map(),wh_classroom_live:new Map(),wh_classrooms:new Map(),wh_classroom_members:new Map(),wh_classroom_assignments:new Map(),wh_classroom_recipients:new Map(),wh_classroom_attempts:new Map()};
const accounts={'teacher@example.invalid':{id:'10000000-0000-4000-8000-000000000001',email:'teacher@example.invalid',app_metadata:{role:'teacher'}},'student@example.invalid':{id:'10000000-0000-4000-8000-000000000002',email:'student@example.invalid',app_metadata:{role:'student'}}};
accounts['admin@example.invalid']={id:'10000000-0000-4000-8000-000000000003',email:'admin@example.invalid',app_metadata:{role:'admin'}};
accounts['student2@example.invalid']={id:'10000000-0000-4000-8000-000000000006',email:'student2@example.invalid',app_metadata:{role:'student'}};
accounts['other@example.invalid']={id:'10000000-0000-4000-8000-000000000004',email:'other@example.invalid',app_metadata:{role:'teacher'}};
const demoEmail='demo-student@example.invalid';
const demoId='10000000-0000-4000-8000-000000000007';
accounts[demoEmail]={id:demoId,email:demoEmail,app_metadata:{role:'student'}};
process.env.DEMO_STUDENT_EMAIL_SHA256=require('../shared/security.cjs').hashedKey(demoEmail);
process.env.DECODER_ENABLED='admin';
const jwt=(user,aal='aal1')=>'mock.'+Buffer.from(JSON.stringify({sub:user.id,aal})).toString('base64url')+'.mock';
const json=value=>new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
const copy=value=>structuredClone(value);
function field(row,key){return key.split(/->>?/).reduce((value,part)=>value?.[part],row);}
function matches(row,k,v){
 if(['select','order','limit','offset'].includes(k))return true;
 if(k==='or'&&v==='(id.like.scan-progress-*,id.like.scan-player-*)')return /^scan-(progress|player)-/.test(row.id);
 const val=field(row,k);
 if(v==='is.null')return val==null;
 if(v==='not.is.null')return val!=null;
 if(v.startsWith('eq.'))return String(val)===v.slice(3);
 if(v.startsWith('neq.'))return String(val)!==v.slice(4);
 if(v.startsWith('gt.'))return String(val)>v.slice(3);
 if(v.startsWith('lt.'))return String(val)<v.slice(3);
 if(v.startsWith('in.'))return v.slice(4,-1).split(',').includes(String(val));
 if(v.startsWith('like.'))return String(val).startsWith(v.slice(5).replace(/\*$/,''));
 return true;
}
global.fetch=async(url,o={})=>{
 const u=new URL(url),name=u.pathname.split('/').pop(),method=o.method||'GET',body=o.body?JSON.parse(o.body):null;
 if(u.hostname==='api.openai.com'){
   return json({output_text:JSON.stringify({questions:[{type:'synonym',prompt:'scarce',source:'Reading',context:'Water is scarce.',options:[{text:'limited',correct:true,explanation:'Equivalent'},{text:'abundant',correct:false,trap:'Opposite',explanation:'Contrasting meaning'}]}]})});
 }
 if(u.pathname.endsWith('/auth/v1/signup')){const user={id:'10000000-0000-4000-8000-000000000005',email:body.email,app_metadata:{}};accounts[body.email]=user;return json({user,access_token:'mock'});}
 if(u.pathname==='/auth/v1/admin/users'&&method==='GET')return json({users:Object.values(accounts)});
 if(u.pathname.includes('/auth/v1/admin/users/')&&['GET','DELETE'].includes(method)){
   const account=Object.values(accounts).find(a=>a.id===name);
   if(!account)return new Response(JSON.stringify({error_code:'user_not_found'}),{status:404});
   if(method==='DELETE'){
     assert.deepEqual(body,{should_soft_delete:false});
     delete accounts[account.email];
     for(const [sid,session] of tables.wh_auth_sessions)if(session.user_id===account.id)tables.wh_auth_sessions.delete(sid);
   }
   return json(account);
 }
 if(u.pathname.includes('/auth/v1/admin/users/')&&method==='PUT'){const user=Object.values(accounts).find(a=>a.id===name);Object.assign(user,body);return json(user);}
 if(u.pathname.includes('/auth/v1/token'))return accounts[body.email]&&body.password!=='wrong-password'?json({user:accounts[body.email],access_token:jwt(accounts[body.email])}):new Response('{}',{status:401});
 if(u.pathname.endsWith('/auth/v1/user')||u.pathname.includes('/auth/v1/factors')){
   const token=(o.headers.Authorization||'').split(' ')[1];
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
   const user=Object.values(accounts).find(a=>a.id===claims.sub);
   if(u.pathname.endsWith('/user')){if(method==='PUT')user.passwordChanged=true;return json(user);}
   if(u.pathname.endsWith('/factors')&&method==='POST'){
      const factor={id:require('node:crypto').randomUUID(),factor_type:'totp',status:'unverified',friendly_name:'Reasy'};
      user.factors=[...(user.factors||[]),factor];return json({...factor,totp:{secret:'MOCKSETUPKEY'}});
   }
   if(u.pathname.endsWith('/challenge'))return json({id:'mock-challenge'});
   if(u.pathname.endsWith('/verify')){
      if(body.code!=='123456')return new Response('{}',{status:400});
      const factorId=u.pathname.split('/').at(-2);user.factors.find(f=>f.id===factorId).status='verified';return json({access_token:jwt(user,'aal2')});
   }
 }
 if(u.pathname.includes('/rpc/')){
   if(name==='wh_consume_security_budget')return json(true);
   if(name==='wh_student_profile_save'){
     const profile={student_id:body.p_student,display_name:body.p_name,goal:body.p_goal,exam_date:body.p_exam};
     tables.wh_student_profiles.set(body.p_student,profile);
     for(const map of [tables.wh_classroom_members,tables.wh_classroom_recipients])for(const row of map.values())if(row.student_id===body.p_student)row.display_name=body.p_name;
     return json(profile);
   }
   if(name==='wh_classroom_latest_attempts')return json(body.p_students.flatMap(student=>[...tables.wh_classroom_attempts.values()].filter(a=>a.assignment_id===body.p_assignment&&a.student_id===student).slice(-1)));
   if(name==='wh_game_lookup'){const data=tables.wh_workspace.get('main')?.data;return json({catalogVersion:data?.knowledgeCatalogVersion,game:data?.games?.find(g=>g.id===body.p_game_id)});}
   if(name==='wh_save_workspace_if_current'){
      const previous=tables.wh_workspace.get('main')?.data||null;
      if(JSON.stringify(previous)!==JSON.stringify(body.p_expected))return json(false);
      tables.wh_workspace.set('main',{id:'main',data:copy(body.p_data)});return json(true);
   }
   if(name==='wh_room_board_changes'&&body.p_kind==='word'){
     const rows=[...tables.wh_sessions.values()].filter(row=>row.state.roomId===body.p_room&&!row.state.deletedAt);
     const versions=Object.fromEntries(rows.map(row=>[row.id,String(row.version)]));
     const changed=rows.filter(row=>versions[row.id]!==body.p_versions[row.id]).map(({id,state})=>({...state,id,wrong:state.wrongCount}));
     return json({versions,changed});
   }
   const row=tables.wh_sessions.get(body.p_session_id);
   if(name==='wh_session_turn'){
      if(!row)return json(null);
      const {questions,review,result,...state}=row.state;return json({id:row.id,version:row.version,state,question:questions[state.index],nextQuestion:questions[state.index+1]});
   }
   if(name==='wh_patch_session'){
     if(!row||row.version!==body.p_version)return json(false);
     row.state={...row.state,...body.p_changes,review:[...row.state.review,...body.p_review_append]};row.version++;return json(true);
   }
   if(name==='wh_finalize_session'){
      if(!row||row.version!==body.p_version||row.state.deletedAt)return json(false);
      row.state={...row.state,status:'finished',result:body.p_result};row.version++;tables.wh_results.set(row.id,{id:row.id,result:copy(body.p_result)});return json(true);
   }
   return new Response('unsupported rpc',{status:404});
 }
 const table=tables[name];if(!table)return new Response('missing',{status:404});
 let rows=[...table.values()].filter(row=>[...u.searchParams].every(([k,v])=>matches(row,k,v)));
 if(method==='POST'){const incoming=Array.isArray(body)?body:[body];rows=incoming.map(item=>({...table.get(item.id),...copy(item),...(name.startsWith('wh_classroom_')&&!item.id?{id:require('node:crypto').randomUUID()}: {})}));rows.forEach(row=>table.set(row.id,row));}
 if(method==='PATCH'){rows=rows.map(row=>({...row,...copy(body)}));rows.forEach(row=>table.set(row.id,row));}
 if(method==='DELETE'){rows.forEach(row=>table.delete(row.id));}
 const select=u.searchParams.get('select');
 if(select&&select.includes(':'))rows=rows.map(row=>Object.fromEntries(select.split(',').map(column=>{const [alias,key]=column.split(':');return [alias,field(row,key||alias)];})));
 return json(copy(rows));
};
const {handler}=require('../netlify/functions/api');
let teacherCookie='',studentCookie='',revision='',guests=new Map(),attempts=new Set();
async function request(action,data={},cookie=''){return handler({httpMethod:'POST',headers:cookie?{cookie,'x-reasy-session':'1'}:{},body:JSON.stringify({action,...data})});}
async function login(email){let response=await request('login',{email,password:'test-password-123'});assert.equal(response.statusCode,200,response.body);const initial=JSON.parse(response.body);if(initial.mfaRequired){assert.equal(response.headers['Set-Cookie'],undefined);assert.equal((await request('verifyMfa',{pending:initial.pending,code:'999999'})).statusCode,401);response=await request('verifyMfa',{pending:initial.pending,code:'123456'});assert.equal(response.statusCode,200,response.body);}assert.ok(response.headers['Set-Cookie'].includes('HttpOnly'));assert.equal(JSON.parse(response.body).token,undefined);return response.headers['Set-Cookie'].split(';')[0];}
async function call(action,data={},staff=false,expected=200){
 let cookie=staff?teacherCookie:'';
 if(!staff&&(['game','start'].includes(action)&&!data.roomId||attempts.has(data.session)&&action!=='roomPlacement'))cookie=studentCookie;
 if(action==='save')data={...data,data:{...data.data,knowledgeCatalogVersion:'knowledge-books-v5'},workspaceRevision:revision};
 if(guests.has(data.session))data={...data,guestToken:guests.get(data.session)};
 const result=await request(action,data,cookie);
 assert.equal(result.statusCode,expected,result.body);
 const value=JSON.parse(result.body);
 if(value.workspaceRevision)revision=value.workspaceRevision;
 if(action==='joinRoom'&&value.session)guests.set(value.session,value.guestToken);
 if(action==='start'&&value.session&&!data.roomId)attempts.add(value.session);
 return value;
}
(async()=>{assert.equal((await call('config')).online,true);await call('load',{},false,401);await call('login',{key:'test-teacher'},false,401);teacherCookie=await login('teacher@example.invalid');studentCookie=await login('student@example.invalid');const initial=await call('load',{},true);assert.equal(initial.handbook.bank.length,60);assert.equal(initial.handbook.sources.length,1);const question={id:'q',type:'synonym',prompt:'Large',context:'A large amount',options:[{id:'a',text:'Big',correct:true,explanation:'Same meaning'},{id:'b',text:'Tiny',correct:false,trap:'Opposite',explanation:'Opposite'},{id:'c',text:'Brief',correct:false,trap:'Related',explanation:'Duration'}],explanation:'Large = big',hint:'Think size'};const game={id:'g',title:'Smoke test',published:true,questions:[question],scoring:true,points:100,bonus:50,penalty:20,attempts:3};await call('save',{data:{games:[game],bank:[],sources:[]}},true);const pub=await call('game',{id:'g'});assert.equal(pub.game.questions,undefined);const i=await call('invite',{id:'g',name:'Learner'},true);const p=await call('start',{id:'g',invite:i.invite});assert.equal(p.question.options[0].correct,undefined);await call('finish',{session:p.session},false,409);const wrong=await call('answer',{session:p.session,option:'b'});assert.equal(wrong.good,false);assert.equal(wrong.reveal.length,0);await call('answer',{session:p.session,option:'a'});const next=await call('next',{session:p.session});assert.equal(next.finished,true);const r=await call('finish',{session:p.session});assert.equal(r.result.score,100);assert.equal(r.result.first,0);assert.equal(r.result.name,'Learner');assert.equal((await call('results',{},true)).results.length,1);
  if(process.argv.includes("--browser"))return require("./hunt-browser.cjs")({request,studentCookie,invite:i.invite});
  await call('progress',{},false,401);
  const run=await call('start',{id:'g',name:'Follow-up learner'});
  await call('answer',{session:run.session,question:'q',option:'b',advance:true,version:run.state.version});
  const active=(await call('progress',{},true)).progress.find(item=>item.id===run.session);
  assert.equal(active.completed,0);
  assert.equal(active.wrong,1);
  assert.equal(active.review[0].partial,true);
  assert.equal(active.review[0].wrong[0].id,'b');
  const submit={session:run.session,question:'q',option:'a',advance:true,version:1};
  const graded=await call('answer',submit);
  assert.deepEqual(await call('answer',submit),graded);
  assert.equal(graded.state.attempts,2);
  assert.equal(graded.state.status,'answered');
  assert.equal(graded.next.finished,true);
  
  const study=await call('start',{id:'g',name:'Study learner',studyMode:true});
  assert.ok(study.question.options.every(o=>o.correct===undefined));
  const wrongStudy=await call('answer',{session:study.session,question:'q',option:'b',advance:true,version:study.state.version});
  assert.equal(wrongStudy.studyQuestion,undefined);
  const submitStudy={session:study.session,question:'q',option:'a',advance:true,version:wrongStudy.state.version};
  const reviewed=await call('answer',submitStudy);
  assert.equal(reviewed.state.status,'answered');
  assert.ok(reviewed.state.studyStarted>0);
  assert.equal(reviewed.studyQuestion.explanation,question.explanation);
  assert.equal(reviewed.next,undefined);
  assert.deepEqual(await call('answer',submitStudy),reviewed);
  await call('finish',{session:study.session},false,409);
  assert.equal((await call('next',{session:study.session})).finished,true);

  const setup={gameId:'g',practice:'synonym',motion:'static',speed:'Normal',sound:false,mascot:true};
  await call('createRoom',setup,false,401);
  const room=(await call('createRoom',setup,true)).room;
  assert.equal((await call('roomInfo',{id:room.id})).room.started,0);
  assert.equal((await call('roomInfo',{id:room.id})).room.game,undefined);
  await call('start',{roomId:room.id,name:'Fast learner'},false,409);
  const waiting=await call('joinRoom',{roomId:room.id,name:'Waiting learner'});
  assert.equal(waiting.question,undefined);
  assert.equal((await call('roomBoard',{id:room.id},true)).board[0].status,'waiting');
  await call('answer',{session:waiting.session,option:'a'},false,409);
  await call('start',{roomId:room.id,session:waiting.session},false,409);
  await call('roomBoard',{id:room.id},false,401);
  const launched=(await call('startRoom',{id:room.id},true)).room;
  assert.ok(launched.started>0);
  assert.equal((await call('startRoom',{id:room.id},true)).room.started,launched.started);
  const fast=await call('start',{roomId:room.id,session:waiting.session,practice:'antonym',studyMode:true});
  assert.equal(fast.session,waiting.session);
  assert.equal(fast.state.status,'active');
  assert.equal((await call('roomBoard',{id:room.id},true)).board.length,1);
  assert.equal(fast.settings.motion,'static');
  assert.equal(fast.question.type,'synonym');
  const slowJoin=await call('joinRoom',{roomId:room.id,name:'Second learner'});const slow=await call('start',{roomId:room.id,session:slowJoin.session});
  const fastAnswer=await call('answer',{session:fast.session,option:'a',question:'q',advance:true,version:fast.state.version});
  assert.ok(fastAnswer.state.score>100);
  assert.equal(fastAnswer.studyQuestion,undefined);
  const slowMiss=await call('answer',{session:slow.session,option:'b',question:'q',advance:true,version:0});
  const slowAnswer=await call('answer',{session:slow.session,option:'a',question:'q',advance:true,version:slowMiss.state.version});
  assert.equal(slowAnswer.state.score,100);
  const board=(await call('roomBoard',{id:room.id},true)).board;
  assert.deepEqual(board.map(row=>row.name),['Waiting learner','Second learner']);
  assert.equal(board[0].accuracy,100);
  assert.equal(board[1].accuracy,50);
  assert.equal(board[0].done,1);
  assert.deepEqual(await call('roomPlacement',{id:room.id,session:fast.session}),{waiting:true});
  await call('roomPlacement',{id:room.id,session:p.session},false,404);
  await call('revealRoom',{id:room.id},false,401);
  const announced=await call('revealRoom',{id:room.id},true);
  assert.equal(announced.room.revealed,true);
  assert.ok(announced.board.every(row=>row.id===undefined));
  const placement=await call('roomPlacement',{id:room.id,session:slow.session});
  assert.deepEqual(placement,{waiting:false,rank:2,total:2,score:100,accuracy:50});
  assert.deepEqual(await call('revealRoom',{id:room.id},true),announced);
  await call('start',{roomId:room.id,name:'Late learner'},false,409);

const completed=await call('finish',{session:run.session});
  assert.deepEqual(completed.result.review[0].chosen,['a']);
  assert.ok(!(await call('progress',{},true)).progress.some(item=>item.id===run.session));
  await call('deleteAttempt',{id:run.session},false,401);
  await call('deleteAttempt',{id:run.session},true);
  await call('deleteAttempt',{id:run.session},true);
  await call('progressReview',{id:run.session},true,404);
  assert.ok(!(await call('onlineProgress',{},true)).attempts.some(item=>item.id===run.session));
  assert.ok(!(await call('results',{},true)).results.some(item=>item.id===run.session));
  assert.ok((await call('results',{},true)).results.some(item=>item.id===p.session));

const para={...question,id:'qp',type:'paraphrase',prompt:'Water is scarce.',options:[{id:'pa',text:'Water is in short supply.',correct:true,explanation:'Equivalent'},{id:'pb',text:'Water is plentiful.',correct:false,explanation:'Opposite'}]};const mixed={...game,id:'mixed',questions:[question,para],studentChoice:true};const locked={...mixed,id:'locked',studentChoice:false};await call('save',{data:{games:[game,mixed,locked],bank:[],sources:[]}},true);const m=(await call('game',{id:'mixed'})).game;assert.deepEqual(m.typeCounts,{synonym:1,antonym:0,paraphrase:1});assert.equal(m.questions,undefined);for(const type of ['synonym','paraphrase']){const a=await call('start',{id:'mixed',name:'Learner',practice:type});assert.equal(a.state.total,1);assert.equal(a.question.type,type);assert.ok(a.question.options.every(o=>o.correct===undefined));}await call('start',{id:'mixed',name:'Learner',practice:'antonym'},false,400);await call('start',{id:'locked',name:'Learner',practice:'synonym'},false,400);assert.equal((await call('start',{id:'locked',name:'Learner',practice:'mixed'})).state.total,2);await call('generate',{},false,401);const ai=(await call('generate',{passages:[{name:'Reading',text:'Water is scarce.'}],settings:{type:'synonym',count:3,distractors:1}},true));assert.equal(ai.questions.length,1);assert.equal(ai.questions[0].prompt,'scarce');
assert.equal((await request('load',{},studentCookie)).statusCode,403);
assert.equal((await request('roomBoard',{id:room.id},studentCookie)).statusCode,403);
assert.equal((await request('answer',{session:fast.session,option:'a'},'')).statusCode,403);
assert.equal((await request('start',{id:'mixed',only:['q']} ,studentCookie)).statusCode,400);
assert.equal((await request('save',{workspaceRevision:revision,data:{games:[{...game,id:'invalid"id'}],sources:[],bank:[],knowledgeCatalogVersion:'knowledge-books-v5'}},teacherCookie)).statusCode,400);
assert.equal((await request('save',{workspaceRevision:'stale',data:{games:[game],sources:[],bank:[]}},teacherCookie)).statusCode,409);
assert.equal((await handler({httpMethod:'POST',headers:{},body:'{bad'})).statusCode,400);
assert.equal((await handler({httpMethod:'POST',headers:{host:'test.invalid',origin:'https://different.invalid'},body:'{"action":"config"}'})).statusCode,403);
assert.equal((await request('logout',{},studentCookie)).statusCode,200);
assert.equal((await request('me',{},studentCookie)).statusCode,401);

const adminCookie=await login('admin@example.invalid');
const presenceCookie=await login('student2@example.invalid');
const statsUser=accounts['student2@example.invalid'].id;
const legacyScanLevel='10000000-0000-4000-8000-000000000025';
const legacyScanCursor=Buffer.from(JSON.stringify({user:statsUser,run:'stats-legacy',levelId:legacyScanLevel,index:3})).toString('base64url')+'.stored';
const statsFixtures=[
  ['scan-level-'+legacyScanLevel,{count:4,legacyCompletionCounts:[3]}],
  ['scan-progress-stats-legacy',{userId:null,index:3,response:{cursor:legacyScanCursor}}],
  ['scan-progress-stat1',{completed:true,levelId:'scan-a'}],
  ['scan-player-stat2',{completed:true,levelId:'scan-a'}],
  ['scan-progress-stat3',{completed:true,levelId:'scan-b',userId:'someone-else'}],
  ['reading-attempt-stat4',{mode:'studio',testId:'text-a',submittedAt:20}],
  ['reading-attempt-stat5',{mode:'escape',testId:'text-a',submittedAt:20,index:2,count:3}],
  ['reading-attempt-stat6',{mode:'escape',testId:'text-b',submittedAt:20,index:3,count:3}],
  ['decision-attempt-stat7',{completed:false,gameId:'decision-a'}],
  ['decoder-attempt-stat8',{completed:true,resourceId:'decoder-a'}]
];
for(const [id,data] of statsFixtures)tables.wh_workspace.set(id,{id,data:{userId:statsUser,...data}});
assert.equal((await request('studentModeStats',{},teacherCookie)).statusCode,403);
const statsResult=await request('studentModeStats',{},presenceCookie);
assert.equal(statsResult.statusCode,200);
assert.deepEqual(JSON.parse(statsResult.body).modes,{scanning:2,studio:1,escape:1,decision:0,decoder:1});
for(const [id] of statsFixtures)tables.wh_workspace.delete(id);
const {levelFor,earnedExp}=require('../shared/student-progress.cjs');
assert.deepEqual(levelFor(0),{level:1,totalExp:0,exp:0,nextExp:30});
for(const [level,totalExp,nextExp] of [
  [2,30,40],[3,70,50],[5,180,70],[6,250,85],[15,1555,220],[16,1775,240],
  [30,6955,520],[31,7475,545],[45,17380,895],[46,18275,925],[60,33955,1345],
  [61,35300,1380],[75,57805,1870],[76,59675,1910],[80,67555,2070],
  [90,90055,2470],[91,92525,2515],[115,165305,3595],[116,168900,3645],[130,224480,0]
]){
  assert.equal(levelFor(totalExp-1).level,level-1);
  assert.deepEqual(levelFor(totalExp),{level,totalExp,exp:0,nextExp});
}
assert.deepEqual(levelFor(225000),{level:130,totalExp:225000,exp:520,nextExp:0});
assert.equal(earnedExp('word',{attempts:5,total:5,accuracy:80}),10);
assert.equal(earnedExp('word',{attempts:5,total:5,accuracy:100,completed:false}),0);
assert.equal(earnedExp('scan',{wrong:19}),20);
assert.equal(earnedExp('scan',{wrong:20}),15);
const correct={correct:true}, incorrect={correct:false};
assert.equal(earnedExp('decision',{answers:[correct,correct,correct,correct,incorrect]}),20);
assert.equal(earnedExp('decision',{answers:[correct,correct,correct,correct,correct]}),25);
assert.equal(earnedExp('reading',{mode:'studio',score:4,count:5,answers:['A']}),25);
assert.equal(earnedExp('reading',{mode:'studio',score:0,count:5,answers:['']}),0);
assert.equal(earnedExp('reading',{mode:'escape',count:4,index:4,wrong:1}),35);
assert.equal(earnedExp('reading',{mode:'escape',count:4,index:3,wrong:0}),0);

const gateBattle=await request('battleCreate',{kind:'studio',mapId:'sample-garden',mode:'duel',minutes:10},teacherCookie);
assert.equal(gateBattle.statusCode,200,gateBattle.body);
assert.equal((await request('battleJoin',JSON.parse(gateBattle.body),presenceCookie)).statusCode,403);
assert.equal((await request('battleMatch',{},presenceCookie)).statusCode,403);
assert.equal((await request('battleCreate',{kind:'studio',mapId:'sample-garden',mode:'duel',minutes:10},presenceCookie)).statusCode,403);
const demoCookie=await login(demoEmail);
const demoMe=JSON.parse((await request('me',{},demoCookie)).body).user;
assert.equal(demoMe.role,'student');
assert.equal(demoMe.demoStudent,true);
assert.equal(JSON.parse((await request('studentExp',{},demoCookie)).body).totalExp,0);
assert.deepEqual(JSON.parse((await request('studentExp',{petNotices:true},demoCookie)).body).petGifts,['cow','tiger','chubby']);
assert.equal((await request('battleCreate',{kind:'studio',mapId:'sample-garden',mode:'duel',minutes:10},demoCookie)).statusCode,200);
assert.equal((await request('decoderCatalog',{},presenceCookie)).statusCode,403);
assert.equal((await request('decoderEvidence',{op:'list'},presenceCookie)).statusCode,403);
assert.equal((await request('decoderEvidence',{op:'list'},teacherCookie)).statusCode,403);
assert.equal((await request('decoderEvidence',{op:'list'},demoCookie)).statusCode,200);
for(const cookie of [presenceCookie,teacherCookie])assert.equal((await request('decoderVault',{op:'list'},cookie)).statusCode,403);
for(const cookie of [demoCookie,adminCookie])assert.equal((await request('decoderVault',{op:'list'},cookie)).statusCode,200);
for(const cookie of [presenceCookie,teacherCookie])assert.equal((await request('decoderEscape',{op:'list'},cookie)).statusCode,403);
for(const cookie of [demoCookie,adminCookie])assert.equal((await request('decoderEscape',{op:'list'},cookie)).statusCode,200);
{
  const content={title:'Test lesson',description:'',body:[['p','Test text']]};
  for(const [scope,key] of [['lab-phrase','b21'],['lab-word','family-0'],['boost-cam10','test-1-passage-1']]){
    const payload={scope,key,op:'save',content,revision:null};
    const list=cookie=>request('knowledgeEdits',{op:'list',scope},cookie);
    assert.equal((await list('')).statusCode,401);
    for(const cookie of [presenceCookie,teacherCookie,demoCookie]){
      assert.equal((await request('knowledgeEdits',payload,cookie)).statusCode,403);
      assert.equal((await list(cookie)).statusCode,scope.startsWith('lab-')&&cookie!==demoCookie?403:200);
    }
    const written=await request('knowledgeEdits',payload,adminCookie);
    assert.equal(written.statusCode,200,written.body);
    const {entry}=JSON.parse(written.body);
    assert.deepEqual(JSON.parse((await list(demoCookie)).body).entries,[entry]);
    const restored=await request('knowledgeEdits',{scope,key,op:'restore',revision:entry.revision},adminCookie);
    assert.equal(restored.statusCode,200,restored.body);
    assert.equal(JSON.parse((await list(demoCookie)).body).entries[0].content,null);
  }
}
const escapeStart=JSON.parse((await request('decoderEscape',{op:'start',mission:'01',revision:null},adminCookie)).body);
assert.equal(escapeStart.play.options.length,2);
assert.equal(escapeStart.play.correct,undefined);
assert.equal(escapeStart.play.why,undefined);
const evidenceStart=JSON.parse((await request('decoderEvidence',{op:'start',mission:1,revision:null},adminCookie)).body);
assert.equal(evidenceStart.play.secured,0);
assert.deepEqual(Object.keys(evidenceStart.play.card).sort(),['key','text']);
const evidenceKey=evidenceStart.play.card.key;
const evidenceMove=await request('decoderEvidence',{op:'move',mission:1,revision:evidenceStart.revision,key:evidenceKey,pick:require('../shared/word-evidence.json')[evidenceKey].answer},adminCookie);
assert.equal(evidenceMove.statusCode,200,evidenceMove.body);
assert.equal(JSON.parse(evidenceMove.body).play.secured,1);
for(const cookie of [presenceCookie,teacherCookie])assert.equal((await request('decoderStars',{op:'list'},cookie)).statusCode,403);
const labSave={op:'save',ref:'evidence:'+evidenceKey};
assert.equal((await request('decoderStars',labSave,adminCookie)).statusCode,200);
assert.equal((await request('decoderStars',labSave,demoCookie)).statusCode,403);
assert.equal(JSON.parse((await request('decoderStars',{op:'list'},demoCookie)).body).items.length,0);
const labDoor={op:'save',ref:'escape:01-0'};
assert.equal((await request('decoderStars',labDoor,adminCookie)).statusCode,403);
const demoStart=JSON.parse((await request('decoderEscape',{op:'start',mission:'01',revision:null},demoCookie)).body);
const doorChoice=demoStart.play.options.indexOf(require('../shared/word-escape.json')['01'][0].options[1-require('../shared/word-escape.json')['01'][0].correct]);
assert.equal((await request('decoderEscape',{op:'choose',mission:'01',revision:demoStart.revision,i:0,side:doorChoice},demoCookie)).statusCode,200);
for(let i=0;i<2;i++)assert.equal((await request('decoderStars',labDoor,demoCookie)).statusCode,200);
const labItems=JSON.parse((await request('studentStars',{},demoCookie)).body).items;
assert.equal(labItems.length,1);
assert.equal(labItems[0].mode,'decoder');
assert.ok(!labItems[0].question.explanation.includes('*'));
assert.equal(labItems[0].question.options.filter(o=>o.correct).length,1);
assert.equal(JSON.parse((await request('starredReviewList',{},demoCookie)).body).items[0].mode,'decoder');
assert.equal((await request('removeStudentStar',{gameId:labItems[0].gameId,question:labItems[0].question.id},demoCookie)).statusCode,200);
assert.equal(JSON.parse((await request('decoderStars',{op:'list'},demoCookie)).body).items.length,0);
assert.equal(JSON.parse((await request('decoderEvidence',{op:'list'},demoCookie)).body).progress[0].active,false);
const demoPet=JSON.parse((await request('studentPet',{},demoCookie)).body);
assert.equal(demoPet.unlocked,true);
assert.equal(demoPet.coins,200);
assert.ok(Object.values(demoPet.cats).every(cat=>cat.pet));
assert.deepEqual(JSON.parse((await request('studentExp',{petNotices:true},demoCookie)).body).petGifts,[]);
assert.equal((await request('adminDashboard',{},demoCookie)).statusCode,403);
tables.wh_results.set('demo-result',{id:'demo-result',result:{userId:demoId,name:'Demo student',gameId:'demo-activity',total:5,attempts:5,completed:true,accuracy:100}});
const wordExpIds=Array.from({length:10},(_,index)=>'level-word-'+index);
for(const id of wordExpIds)tables.wh_results.set(id,{id,result:{userId:statsUser,name:'XP Student',gameId:id,total:5,attempts:5,completed:true,accuracy:100}});
const expFixtures=[
  ['scan-progress-level',{completed:true,wrong:19}],
  ['scan-player-level',{completed:true,wrong:20}],
  ['decision-attempt-level',{completed:true,answers:[correct,correct,correct,correct,incorrect]}],
  ['reading-attempt-level-studio',{mode:'studio',submittedAt:20,score:5,count:5,answers:['A']}],
  ['reading-attempt-level-escape',{mode:'escape',submittedAt:20,count:4,index:4,wrong:2}]
];
for(const [id,data] of expFixtures)tables.wh_workspace.set(id,{id,data:{userId:statsUser,...data}});
assert.equal((await request('studentExp',{},teacherCookie)).statusCode,403);
const rival=accounts['teacher@example.invalid'].id;
const battlesExp=[
  ['Friendly',2,-100],
  ['Friendly',1,100],
  ['Tournament',2,200],
  ['Tournament',1,300],
  ['Friendly',2,400],
  ['Tournament',0,500]
];
for(const [kind,winner,at] of battlesExp){
  const id='battle-room-fixture-'+at;
  tables.wh_workspace.set(id,{id,data:{kind,winner,status:'finished',finishedAt:at<0?1:at+1000,players:[{id:statsUser,team:1},{id:rival,team:2}]}});
}
for(const id of wordExpIds)tables.wh_results.get(id).created_at=new Date(30).toISOString();
for(const [id] of expFixtures){
  const record=tables.wh_workspace.get(id).data;
  if(record.submittedAt)record.submittedAt=30;else record.createdAt=30;
}
const expectedExp={level:6,totalExp:310,exp:60,nextExp:85,title:'Curious Explorer'};
const firstExp=await request('studentExp',{userId:accounts['teacher@example.invalid'].id,totalExp:999999},presenceCookie);
assert.equal(firstExp.statusCode,200,firstExp.body);
assert.deepEqual(JSON.parse(firstExp.body),expectedExp);
assert.deepEqual(JSON.parse((await request('studentExp',{},presenceCookie)).body),expectedExp);
const rankings=JSON.parse((await request('battleRankings',{},presenceCookie)).body);
assert.equal(rankings.mine.level,6);
assert.equal(rankings.mine.rank,1);
assert.equal(rankings.rows[0].totalExp,310);
assert.equal(rankings.rows[0].title,'Curious Explorer');
assert.equal(rankings.rows[0].id,undefined);
assert.equal(rankings.rows[0].points,undefined);
assert.ok(rankings.rows.every(row=>row.name!=='Demo student'));
assert.equal(JSON.parse((await request('battleRankings',{},demoCookie)).body).mine,null);
const expRoom=(await call('createRoom',setup,true)).room;
const expLive=await request('joinRoom',{roomId:expRoom.id},presenceCookie);
assert.equal(expLive.statusCode,200,expLive.body);
const expWord=await request('roomBoard',{id:expRoom.id},teacherCookie);
assert.ok(JSON.parse(expWord.body).board.some(player=>player.name.includes('Lv. 6 · Curious Explorer')));
const expBattle=await request('battleCreate',{kind:'studio',mapId:'sample-garden',mode:'duel',minutes:10},presenceCookie);
assert.equal(expBattle.statusCode,200,expBattle.body);
const expBattleView=await request('battleState',JSON.parse(expBattle.body),presenceCookie);
assert.match(JSON.parse(expBattleView.body).me.name,/Lv. 6 · Curious Explorer/);
for(const id of wordExpIds)tables.wh_results.delete(id);
for(const [id] of expFixtures)tables.wh_workspace.delete(id);
for(const [,,at] of battlesExp)tables.wh_workspace.delete('battle-room-fixture-'+at);
assert.equal((await request('onlineTimeHeartbeat')).statusCode,401);
assert.equal((await request('onlineTimeSummary',{},presenceCookie)).statusCode,403);
for(let i=0;i<2;i++)assert.equal((await request('onlineTimeHeartbeat',{},presenceCookie)).statusCode,200);
const presenceRows=[...tables.wh_workspace.values()].filter(row=>row.id.startsWith('online-time-'));
assert.equal(presenceRows.length,1);
const report=JSON.parse((await request('onlineTimeSummary',{},adminCookie)).body);
const presence=report.days;
assert.equal(presence.length,7);
assert.deepEqual(presence[0],{date:presenceRows[0].id.slice(12,22),users:1,totalMinutes:1,averageMinutes:1});
assert.equal(presence[1].averageMinutes,null);
assert.equal(report.totalMinutes,1);
assert.equal(report.weekMinutes,1);

const disposable={id:'20000000-0000-4000-8000-000000000001',email:'cleanup@example.invalid',app_metadata:{role:'student'}};
accounts[disposable.email]=disposable;
const cleanupCookie=await login(disposable.email);
const dashboard=JSON.parse((await request('adminDashboard',{},adminCookie)).body);
const cleanupKey=dashboard.users.find(user=>user.id===disposable.id).onlineKey;
for(const [date,count] of [[presence[0].date,2],[presence[6].date,65],['2020-01-01',60]]){
  const id='online-time-'+date+'-'+cleanupKey;
  tables.wh_workspace.set(id,{id,data:{count}});
}
const totals=JSON.parse((await request('onlineTimeSummary',{},adminCookie)).body);
assert.equal(totals.firstDate,'2020-01-01');
assert.equal(totals.totalMinutes,128);
assert.equal(totals.weekMinutes,68);
assert.equal(totals.minutesByAccount[cleanupKey],127);
assert.deepEqual(totals.days[0],{date:presence[0].date,users:2,totalMinutes:3,averageMinutes:1.5});

const deletion={userId:disposable.id,confirmEmail:disposable.email,role:'student'};
assert.equal((await request('deleteAccount',deletion)).statusCode,401);
for(const cookie of [teacherCookie,presenceCookie])assert.equal((await request('deleteAccount',deletion,cookie)).statusCode,403);
assert.equal((await request('deleteAccount',{...deletion,userId:accounts['admin@example.invalid'].id},adminCookie)).statusCode,403);
assert.equal((await request('deleteAccount',{...deletion,userId:'invalid'},adminCookie)).statusCode,400);
assert.equal((await request('deleteAccount',{...deletion,confirmEmail:'wrong@example.invalid'},adminCookie)).statusCode,409);
disposable.app_metadata.role='admin';
assert.equal((await request('deleteAccount',deletion,adminCookie)).statusCode,403);
disposable.app_metadata.role='student';
assert.equal((await request('me',{},cleanupCookie)).statusCode,200);
assert.equal((await request('deleteAccount',deletion,adminCookie)).statusCode,200);
assert.equal((await request('deleteAccount',deletion,adminCookie)).statusCode,404);
assert.equal((await request('me',{},cleanupCookie)).statusCode,401);
const afterDelete=JSON.parse((await request('adminDashboard',{},adminCookie)).body);
assert.equal(afterDelete.counts.student,dashboard.counts.student-1);
assert.ok(!afterDelete.users.some(user=>user.id===disposable.id));
assert.equal(JSON.parse((await request('onlineTimeSummary',{},adminCookie)).body).totalMinutes,128);
console.log('PASS: Admin-only account deletion, stale confirmations, session revocation and cumulative online time.');

const otherCookie=await login('other@example.invalid');
process.env.ADVENTURE_PREVIEW='0';
assert.equal((await request('adventureAccess',{},adminCookie)).statusCode,403);
process.env.ADVENTURE_PREVIEW='1';
assert.equal((await request('adventureAccess')).statusCode,401);
assert.equal((await request('adventureAccess',{},demoCookie)).statusCode,200);
assert.equal((await request('adventureAccess',{},otherCookie)).statusCode,403);
assert.equal((await request('adventureAccess',{},adminCookie)).statusCode,200);
{
  const commands=[];
  const control=cookie=>handler({httpMethod:"POST",headers:{cookie,"x-reasy-session":"1"},body:JSON.stringify({action:"festivalControl",command:{type:"reset"}}),festival:async(actor,command)=>{commands.push([actor,command.type]);return {ok:true}}});
  assert.equal((await control(demoCookie)).statusCode,403);
  assert.equal((await control(otherCookie)).statusCode,403);
  assert.equal((await control(adminCookie)).statusCode,200);
  const snapshot=cookie=>handler({httpMethod:"POST",headers:{cookie,"x-reasy-session":"1"},body:JSON.stringify({action:"festivalState",command:{type:"reset"}}),festivalState:async()=>({now:123}),festival:async()=>commands.push("unexpected")});
  assert.equal((await snapshot(otherCookie)).statusCode,403);
  assert.equal(JSON.parse((await snapshot(demoCookie)).body).now,123);
  assert.equal(commands.length,1);
}
const welcomeStudent=await login('student@example.invalid');
assert.equal((await request('dismissReadingTip',{},adminCookie)).statusCode,403);
assert.equal((await request('dismissReadingTip',{},welcomeStudent)).statusCode,200);
assert.equal(JSON.parse((await request('me',{},welcomeStudent)).body).user.readingTipDismissed,true);
assert.equal(JSON.parse((await request('me',{},demoCookie)).body).user.readingTipDismissed,undefined);
assert.equal((await request('adventureAccess',{},welcomeStudent)).statusCode,200);
assert.equal(JSON.parse((await request('me',{},welcomeStudent)).body).user.adventure.active,false);
assert.equal((await request('studentExperienceSave',{mode:'adventure',language:'vi'},welcomeStudent)).statusCode,200);
assert.equal((await request('studentExperienceSave',{mode:'classic',language:'xx'},welcomeStudent)).statusCode,400);
assert.equal((await request('studentExperienceSave',{mode:'classic',language:'vi'},welcomeStudent)).statusCode,200);
assert.equal(JSON.parse((await request('me',{},welcomeStudent)).body).user.experience.language,'vi');
assert.equal(JSON.parse((await request('me',{},welcomeStudent)).body).user.adventure.active,false);
assert.equal((await request('studentExperienceSave',{mode:'classic',language:'en'},adminCookie)).statusCode,403);
assert.equal((await request('adventureGuideSeen',{},welcomeStudent)).statusCode,200);

const teacherTarget=accounts['other@example.invalid'].id;
tables.wh_workspace.set('adventure-grant-'+teacherTarget,{id:'adventure-grant-'+teacherTarget,data:{enabled:true}});
assert.equal((await request('adventureAccess',{},otherCookie)).statusCode,403);
assert.equal((await request('setAdventureView',{active:true},otherCookie)).statusCode,403);
assert.equal(JSON.parse((await request('me',{},otherCookie)).body).user.adventure,undefined);
for(const email of ['student2@example.invalid']){
  const userId=accounts[email].id;
  const viewer=await login(email);
  const legacyGrantId='adventure-grant-'+userId;
  tables.wh_workspace.set(legacyGrantId,{id:legacyGrantId,data:{enabled:false}});
  assert.equal((await request('adventureAccess',{},viewer)).statusCode,200);
  assert.equal((await request('adminDashboard',{},viewer)).statusCode,403);
  accounts[email].app_metadata.role='teacher';
  assert.equal((await request('adventureAccess',{},viewer)).statusCode,403);
  accounts[email].app_metadata.role='student';
  const preference=async()=>JSON.parse((await request('me',{},viewer)).body).user.adventure?.active;
  assert.equal(await preference(),false);
  assert.equal((await request('studentExperienceSave',{mode:'adventure',language:'en'},viewer)).statusCode,200);
  let welcome=JSON.parse((await request('me',{},viewer)).body).user;
  assert.equal(welcome.experience.language,'en');
  assert.equal(welcome.adventure.active,true);
  assert.equal(welcome.adventure.guideSeen,false);
  assert.equal((await request('adventureGuideSeen',{},viewer)).statusCode,200);
  welcome=JSON.parse((await request('me',{},viewer)).body).user;
  assert.equal(welcome.adventure.guideSeen,true);
  assert.equal(JSON.parse((await request('me',{},welcomeStudent)).body).user.experience.language,'vi');
  assert.equal((await request('studentExperienceSave',{mode:'classic',language:'vi'},viewer)).statusCode,200);
  assert.equal(await preference(),false);

  for(const active of [true,false,true]){
    assert.equal((await request('setAdventureView',{active},viewer)).statusCode,200);
    assert.equal(await preference(),active);
  }
  accounts[email].banned_until=new Date(Date.now()+60_000).toISOString();
  assert.equal(await preference(),undefined);
  assert.equal((await request('adventureAccess',{},viewer)).statusCode,403);
  delete accounts[email].banned_until;
  assert.equal(await preference(),true);
}
delete process.env.ADVENTURE_PREVIEW;
assert.equal((await request('roomBoard',{id:room.id},otherCookie)).statusCode,403);
assert.equal((await request('createStaffInvite',{email:'new@example.invalid',role:'teacher'},otherCookie)).statusCode,403);
const inviteResponse=await request('createStaffInvite',{email:'new@example.invalid',role:'teacher'},adminCookie);
assert.equal(inviteResponse.statusCode,200);
const inviteCode=JSON.parse(inviteResponse.body).code;
assert.equal((await request('signup',{email:'wrong@example.invalid',password:'mock-password-123',role:'teacher',teacherKey:inviteCode})).statusCode,403);
assert.equal((await request('signup',{email:'new@example.invalid',password:'mock-password-123',role:'teacher',teacherKey:inviteCode})).statusCode,200);
assert.equal((await request('signup',{email:'new@example.invalid',password:'mock-password-123',role:'teacher',teacherKey:inviteCode})).statusCode,403);
const {validImage}=require('../shared/security.cjs');
const png=Buffer.alloc(24);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.write('IHDR',12);png.writeUInt32BE(9000,16);png.writeUInt32BE(9000,20);
assert.equal(validImage('data:image/png;base64,'+png.toString('base64'),1000),false);

studentCookie=await login('student@example.invalid');
const moderatorRoom=(await call('createRoom',setup,true)).room;
const idForModeration=moderatorRoom.id;
const waitingGuest=await call('joinRoom',{roomId:idForModeration,name:'Waiting guest'});
const signed=JSON.parse((await request('joinRoom',{roomId:idForModeration},studentCookie)).body);
const signedDuplicate=JSON.parse((await request('joinRoom',{roomId:idForModeration},studentCookie)).body);
const removeGuest={id:idForModeration,session:waitingGuest.session};
await call('roomParticipantStatus',removeGuest);
assert.equal((await request('roomRemoveStudent',removeGuest,studentCookie)).statusCode,403);
assert.equal((await request('roomRemoveStudent',removeGuest,otherCookie)).statusCode,403);
assert.equal((await request('roomRemoveStudent',{...removeGuest,id:room.id},teacherCookie)).statusCode,409);
const beforeRemoval=await call('roomBoard',{id:idForModeration,versions:{}},true);
assert.equal(beforeRemoval.board.length,3);
await call('roomRemoveStudent',removeGuest,true);
await call('roomParticipantStatus',removeGuest,false,403);
await call('joinRoom',{roomId:idForModeration,session:waitingGuest.session},false,403);
await call('startRoom',{id:idForModeration},true);
const running=JSON.parse((await request('start',{roomId:idForModeration,session:signed.session},studentCookie)).body);
assert.equal(running.state.status,'active');
await call('roomRemoveStudent',{id:idForModeration,session:signed.session},true);
assert.equal((await request('answer',{session:signed.session,version:running.state.version,option:'a'},studentCookie)).statusCode,403);
assert.equal((await request('start',{roomId:idForModeration,session:signedDuplicate.session},studentCookie)).statusCode,403);
assert.equal((await request('joinRoom',{roomId:idForModeration},studentCookie)).statusCode,403);
const afterRemoval=await call('roomBoard',{id:idForModeration,versions:beforeRemoval.versions},true);
assert.deepEqual(afterRemoval.versions,{});
assert.deepEqual(afterRemoval.board,[]);
assert.deepEqual((await call('roomBoard',{id:idForModeration},true)).board,[]);
assert.equal(tables.wh_sessions.get(signed.session).state.deletedAt,undefined);

const secondCookie=await login('student2@example.invalid');
const firstCookie=await login('student@example.invalid');
const workspaceRow=tables.wh_workspace.get('main');
workspaceRow.data.games.find(g=>g.id==='g').studentLibrary=true;
for(const email of ['student@example.invalid','student2@example.invalid']){
  const userId=accounts[email].id,id='scan-progress-battle-entry-'+userId;
  tables.wh_workspace.set(id,{id,data:{userId,completed:true,wrong:0,completedAt:Date.now()-1000}});
}
// A friendly team battle admits a third student after the host starts.
const teamBattle=await request('battleCreate',{kind:'exam',mapId:'g',mode:'team',minutes:10},teacherCookie);
assert.equal(teamBattle.statusCode,200,teamBattle.body);
const teamId=JSON.parse(teamBattle.body).roomId;
assert.equal((await request('battleJoin',{roomId:teamId},demoCookie)).statusCode,200);
assert.equal((await request('battleJoin',{roomId:teamId},secondCookie)).statusCode,200);
assert.equal((await request('battleStart',{roomId:teamId},teacherCookie)).statusCode,200);
const lateId=accounts['student@example.invalid'].id;
tables.wh_workspace.set('scan-progress-late-entry',{id:'scan-progress-late-entry',data:{userId:lateId,completed:true,wrong:0}});
const lateTeam=await request('battleJoin',{roomId:teamId},firstCookie);
assert.equal(lateTeam.statusCode,200,lateTeam.body);
const latePlayer=JSON.parse(lateTeam.body).me;
const removeBattle={roomId:teamId,playerId:latePlayer.id};
assert.equal((await request('battleRemoveStudent',removeBattle,secondCookie)).statusCode,403);
assert.equal((await request('battleRemoveStudent',removeBattle,otherCookie)).statusCode,403);
const dismissedBattle=await request('battleRemoveStudent',removeBattle,teacherCookie);
assert.equal(dismissedBattle.statusCode,200,dismissedBattle.body);
assert.equal(JSON.parse(dismissedBattle.body).room.players.length,2);
assert.equal(JSON.parse(dismissedBattle.body).room.removedPlayers,undefined);
assert.equal((await request('battleJoin',{roomId:teamId},firstCookie)).statusCode,403);
assert.equal((await request('battleState',{roomId:teamId},firstCookie)).statusCode,403);
const remainingRed=JSON.parse(dismissedBattle.body).room.players.find(p=>p.team===2);
const emptiedTeam=await request('battleRemoveStudent',{roomId:teamId,playerId:remainingRed.id},teacherCookie);
assert.equal(emptiedTeam.statusCode,200);
assert.equal(JSON.parse(emptiedTeam.body).room.status,'finished');
assert.equal(JSON.parse(emptiedTeam.body).room.winner,0);
assert.equal(JSON.parse((await request('battleState',{roomId:teamId},demoCookie)).body).expChange,0);

const createBattle=await request('battleCreate',{kind:'exam',mapId:'g',mode:'duel',minutes:10},firstCookie);
assert.equal(createBattle.statusCode,200,createBattle.body);
const battleId=JSON.parse(createBattle.body).roomId;
const joinedBattle=await request('battleJoin',{roomId:battleId},secondCookie);
assert.equal(joinedBattle.statusCode,200,joinedBattle.body);
assert.notEqual(JSON.parse(joinedBattle.body).me.id,accounts['student2@example.invalid'].id);
assert.equal((await request('battleRemoveStudent',{roomId:battleId,playerId:JSON.parse(joinedBattle.body).me.id},firstCookie)).statusCode,403);
assert.equal((await request('battleStart',{roomId:battleId},secondCookie)).statusCode,403);
assert.equal((await request('battleStart',{roomId:battleId},firstCookie)).statusCode,200);
const battleRow=tables.wh_workspace.get('battle-room-'+battleId).data;
battleRow.startedAt=Date.now()-1000;
const correctBattle=await request('battleAnswer',{roomId:battleId,index:0,request:'00000000-0000-4000-8000-000000000010',value:'a'},firstCookie);
assert.equal(correctBattle.statusCode,200,correctBattle.body);
assert.equal(JSON.parse(correctBattle.body).feedback.correct,true);
const lastBattle=await request('battleAnswer',{roomId:battleId,index:0,request:'00000000-0000-4000-8000-000000000011',value:'b'},secondCookie);
assert.equal(lastBattle.statusCode,200,lastBattle.body);
assert.equal(JSON.parse(lastBattle.body).expChange,-15);
const wonBattle=await request('battleState',{roomId:battleId},firstCookie);
assert.equal(JSON.parse(wonBattle.body).expChange,35);
const loserExp=await request('studentExp',{},secondCookie);
assert.equal(JSON.parse(loserExp.body).totalExp,5);
for(const mode of ['studio','escape']){
  const created=await request('readingCreateRoom',{id:'sample-garden',mode},teacherCookie);
  assert.equal(created.statusCode,200,created.body);
  const {room:{id:roomId}}=JSON.parse(created.body);
  const first=await request('readingJoin',{roomId},firstCookie);
  const second=await request('readingJoin',{roomId},secondCookie);
  assert.equal(first.statusCode,200,first.body);
  assert.equal(second.statusCode,200,second.body);
  const {attempt:{id:attemptId}}=JSON.parse(first.body);
  assert.equal((await request('readingRoomStart',{roomId},teacherCookie)).statusCode,200);
  assert.equal((await request('readingRemoveStudent',{roomId,attemptId},secondCookie)).statusCode,403);
  assert.equal((await request('readingRemoveStudent',{roomId,attemptId},otherCookie)).statusCode,403);
  assert.equal((await request('readingRemoveStudent',{roomId,attemptId},teacherCookie)).statusCode,200);
  assert.equal((await request('readingState',{attemptId},firstCookie)).statusCode,403);
  assert.equal((await request('readingJoin',{roomId},firstCookie)).statusCode,403);
  const board=JSON.parse((await request('readingBoard',{roomId},teacherCookie)).body).board;
  assert.deepEqual(board.map(row=>row.id),[JSON.parse(second.body).attempt.id]);
  if(mode==='escape')assert.equal(JSON.parse((await request('readingRank',{attemptId:board[0].id},secondCookie)).body).total,1);
}

// Exercise the real native Reading and Word Hunter start/finish handlers with
// classroom provenance and cookie auth, not a synthetic client result.
const cid=require('node:crypto').randomUUID(),aid=require('node:crypto').randomUUID(),wid=require('node:crypto').randomUUID(),studentId=accounts['student@example.invalid'].id,teacherId=accounts['teacher@example.invalid'].id;
tables.wh_classrooms.set(cid,{id:cid,owner_id:teacherId,archived:false});
tables.wh_classroom_members.set('member',{classroom_id:cid,student_id:studentId,status:'active'});
for(const [id,mode,content_id,content_revision,total] of [[aid,'studio','sample-garden','sample-1',5],[wid,'word','g',require('../shared/classroom-learning.cjs').fingerprint(workspaceRow.data.games.find(g=>g.id==='g')),1]]){
  tables.wh_classroom_assignments.set(id,{id,classroom_id:cid,mode,content_id,content_revision,total,status:'published',allow_late:true});
  tables.wh_classroom_recipients.set(id,{assignment_id:id,student_id:studentId,display_name:'Student',feedback:''});
}
const readStart=await request('readingStart',{id:'sample-garden',mode:'studio',classAssignmentId:aid},firstCookie);
assert.equal(readStart.statusCode,200,readStart.body);
const readAttempt=JSON.parse(readStart.body).attempt.id;
assert.ok([...tables.wh_classroom_attempts.values()].some(x=>x.native_id===readAttempt&&x.assignment_id===aid));
const submitted=await request('readingSubmit',{attemptId:readAttempt,answers:['true','false','not given','rainwater','workshop'],annotations:[]},firstCookie);
assert.equal(submitted.statusCode,200,submitted.body);
const classReadingResult=await request('classroomResults',{assignmentId:aid},teacherCookie);
assert.equal(classReadingResult.statusCode,200,classReadingResult.body);assert.equal(JSON.parse(classReadingResult.body).rows[0].score,5);
assert.equal((await request('classroomResults',{assignmentId:aid},otherCookie)).statusCode,404);
const wordStart=await request('start',{id:'g',practice:'mixed',classAssignmentId:wid},firstCookie);
assert.equal(wordStart.statusCode,200,wordStart.body);
const wordSession=JSON.parse(wordStart.body).session;
assert.ok([...tables.wh_classroom_attempts.values()].some(x=>x.native_id===wordSession&&x.assignment_id===wid));
assert.equal((await request('start',{id:'g',practice:'mixed',classAssignmentId:wid},secondCookie)).statusCode,404);
const createClassRoom=await request('classroomLiveCreate',{id:cid,mode:'word',contentId:'g'},teacherCookie);
assert.equal(createClassRoom.statusCode,200,createClassRoom.body);
const classRoom=JSON.parse(createClassRoom.body).roomId;
assert.equal((await request('joinRoom',{roomId:classRoom,name:'guest'})).statusCode,401);
assert.equal((await request('joinRoom',{roomId:classRoom,name:'outsider'},secondCookie)).statusCode,404);
assert.equal((await request('joinRoom',{roomId:classRoom,name:'member'},firstCookie)).statusCode,200);
console.log('PASS: Classroom native Reading submission, Word attempt provenance and private class room joins.');
console.log('PASS: Battlefield authenticated room, participant pseudonym, host-only start and server grading.');
console.log('PASS: staff invite role, email binding, single use, foreign teacher room denial, oversized image rejection.');
console.log('PASS: cookie sessions, role isolation, guest token, retry validation, unsafe ID rejection, stale saves and request validation.');
console.log('PASS: practice-mode filtering, locked assignments, AI response validation (mock provider).');// Account settings: profile data is private, classroom access requires active membership.
const profileStudentCookie=await login('student@example.invalid');
const saveProfile=await request('studentSettingsSave',{displayName:'Minh learner',goal:'IELTS 8.0',examDate:'2027-06-30'},profileStudentCookie);
assert.equal(saveProfile.statusCode,200,saveProfile.body);
assert.equal(JSON.parse((await request('me',{},profileStudentCookie)).body).user.displayName,'Minh learner');
assert.equal((await request('studentProfileView',{classroomId:cid,studentId},teacherCookie)).statusCode,200);
assert.equal((await request('studentProfileView',{classroomId:cid,studentId},otherCookie)).statusCode,404);
assert.equal((await request('studentProfileView',{classroomId:cid,studentId},profileStudentCookie)).statusCode,403);
assert.equal((await request('studentSettingsSave',{displayName:'Invalid date',goal:'',examDate:'2027-02-30'},profileStudentCookie)).statusCode,400);
assert.equal((await request('studentPasswordChange',{currentPassword:'wrong-password',newPassword:'new-password-123'},profileStudentCookie)).statusCode,400);
assert.equal((await request('studentPasswordChange',{currentPassword:'test-password-123',newPassword:'new-password-123'},profileStudentCookie)).statusCode,200);
assert.equal((await request('me',{},profileStudentCookie)).statusCode,401);
// Admin promotion is available only to an MFA-authenticated Teacher in Settings.
const promotionInvite=await request('createStaffInvite',{email:'other@example.invalid',role:'admin'},adminCookie);
assert.equal(promotionInvite.statusCode,200);
const promotionCode=JSON.parse(promotionInvite.body).code;
assert.equal((await request('signup',{email:'other@example.invalid',password:'test-password-123',role:'admin',adminKey:promotionCode})).statusCode,403);
assert.equal((await request('login',{email:'other@example.invalid',password:'test-password-123',adminKey:promotionCode})).statusCode,403);
assert.equal((await request('promoteToAdmin',{code:promotionCode})).statusCode,401);
const activeStudent=await login('student2@example.invalid');
assert.equal((await request('promoteToAdmin',{code:promotionCode},activeStudent)).statusCode,403);
assert.equal((await request('promoteToAdmin',{code:promotionCode},teacherCookie)).statusCode,403);
assert.equal((await request('promoteToAdmin',{code:'invalid'},otherCookie)).statusCode,403);
const promotion=await request('promoteToAdmin',{code:promotionCode},otherCookie);
assert.equal(promotion.statusCode,200,promotion.body);
assert.equal(JSON.parse(promotion.body).promoted,true);
assert.ok(promotion.headers['Set-Cookie'].includes('Max-Age=0'));
assert.equal((await request('me',{},otherCookie)).statusCode,401);
const promotedCookie=await login('other@example.invalid');
assert.equal(JSON.parse((await request('me',{},promotedCookie)).body).user.role,'admin');
assert.equal((await request('promoteToAdmin',{code:promotionCode},promotedCookie)).statusCode,403);
assert.equal([...tables.wh_workspace.values()].find(row=>row.data?.email==='other@example.invalid'&&row.data?.role==='admin').data.used,true);
console.log('PASS: Settings-only Admin promotion, MFA, email binding, role isolation, old-session revocation.');
console.log('PASS: auth, publish, public question redaction, invite, grading, results, premature finish blocked (mock DB).')})().catch(e=>{console.error(e);process.exit(1)});
