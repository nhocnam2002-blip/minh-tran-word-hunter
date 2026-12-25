'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const create=require('../shared/classroom-learning.cjs');
const bank=require('../shared/decision-bank.json');
const readingSample=require('../shared/reading.cjs').sample;
const uid=()=>crypto.randomUUID(),clone=x=>structuredClone(x);
function fixture(){
 const teacher={sub:uid(),role:'teacher'},other={sub:uid(),role:'teacher'},student={sub:uid(),role:'student'},student2={sub:uid(),role:'student'},outsider={sub:uid(),role:'student'};
 const c1={id:uid(),owner_id:teacher.sub,name:'Class A',archived:false},c2={id:uid(),owner_id:other.sub,name:'Class B',archived:false};
 const scanId=uid(),game={id:'word-example',title:'Word test',questions:[{id:'q',answer:'a'}],published:true};
 const scan={id:'scan-level-'+scanId,data:{title:'Scan test',published:true,playRevision:'scan-v1',count:1}};
 const dgame=bank.games[0];
 const t={wh_classrooms:[c1,c2],wh_classroom_members:[{classroom_id:c1.id,student_id:student.sub,display_name:'Student 1',status:'active'},{classroom_id:c1.id,student_id:student2.sub,display_name:'Student 2',status:'active'},{classroom_id:c2.id,student_id:student.sub,display_name:'Student 1',status:'active'}],wh_classroom_assignments:[],wh_classroom_recipients:[],wh_classroom_attempts:[],wh_classroom_announcements:[],wh_classroom_announcement_reads:[],wh_classroom_live:[],wh_workspace:[scan],wh_sessions:[],wh_results:[]};
 const fail=(m,status=400)=>{throw Object.assign(Error(m),{status});};
 const auth={requireUser:async(e,roles)=>{if(!e.user)fail('Sign in',401);if(!roles.includes(e.user.role))fail('Forbidden',403);return e.user;}};
 const field=(r,key)=>key.split(/->>?/).reduce((v,k)=>v?.[k],r);
 async function db(table,query='',method='GET',body){
  if(table==='rpc/wh_classroom_publish'){
   const a=t.wh_classroom_assignments.find(x=>x.id===body.p_assignment),c=t.wh_classrooms.find(x=>x.id===a?.classroom_id);
   if(!a||c.owner_id!==body.p_owner||c.archived||!['draft','published'].includes(a.status)||body.p_sync&&a.status!=='published')return false;
   a.status='published';
   for(const m of t.wh_classroom_members.filter(x=>x.classroom_id===c.id&&x.status==='active'))if(!t.wh_classroom_recipients.some(r=>r.assignment_id===a.id&&r.student_id===m.student_id))t.wh_classroom_recipients.push({assignment_id:a.id,student_id:m.student_id,display_name:m.display_name,feedback:''});
   return true;
  }
  if(table==='rpc/wh_classroom_latest_attempts')return body.p_students.flatMap(s=>t.wh_classroom_attempts.filter(a=>a.assignment_id===body.p_assignment&&a.student_id===s).slice(-1));
  if(table==='rpc/wh_classroom_overview')return {students:2,assignments:1,unread:1,sessions:0};
  assert.ok(t[table],table);
  const p=new URLSearchParams(query),matches=(r,k,v)=>v.startsWith('eq.')?String(field(r,k))===v.slice(3):v.startsWith('neq.')?String(field(r,k))!==v.slice(4):v.startsWith('in.')?v.slice(4,-1).split(',').includes(String(field(r,k))):true;
  let rows=t[table].filter(r=>[...p].every(([k,v])=>k.startsWith('wh_classroom_assignments.')||matches(r,k,v)));
  if(method==='POST'){const row={id:uid(),created_at:new Date().toISOString(),status:'draft',archived:false,...clone(body)};t[table].push(row);return [clone(row)];}
  if(method==='PATCH'){rows.forEach(r=>Object.assign(r,clone(body)));return clone(rows);}
  const sel=p.get('select');
  if(sel?.includes('!inner(')){rows=rows.map(r=>({...r,wh_classroom_assignments:t.wh_classroom_assignments.find(a=>a.id===r.assignment_id)})).filter(r=>r.wh_classroom_assignments&&[...p].filter(([k])=>k.startsWith('wh_classroom_assignments.')).every(([k,v])=>matches(r.wh_classroom_assignments,k.split('.')[1],v)));}
  rows=rows.slice(Number(p.get('offset')||0),Number(p.get('offset')||0)+Number(p.get('limit')||1000));
  if(sel?.includes(':'))return clone(rows.map(r=>Object.fromEntries(sel.split(',').map(v=>{const [alias,key]=v.split(':');return [alias,field(r,key||alias)];}))));
  return clone(rows);
 }
 const calls=[];
 const dispatch=async(action,b,e,context)=>{
  calls.push({action,b,context,actor:e.user.sub});
  if(action==='start'){t.wh_sessions.push({id:context.id,state:{userId:e.user.sub,game:{id:b.id},solved:1,total:1,index:1,status:'finished'}});t.wh_results.push({id:context.id,result:{userId:e.user.sub,gameId:b.id,completed:true,solved:1,total:1,score:100,date:new Date().toISOString()}});return {session:context.id};}
  if(action==='scanOpen'){t.wh_workspace.push({id:'scan-progress-'+context.id,data:{userId:e.user.sub,levelId:b.id,index:1,wrong:2,completed:true,completedAt:Date.now()}});return {cursor:'server-cursor'};}
  if(action==='decisionStart'){t.wh_workspace.push({id:'decision-attempt-'+context.id,data:{userId:e.user.sub,gameId:b.gameId,answers:[{correct:true},{correct:false}],completed:true,completedAt:Date.now()}});return {attempt:{id:context.id}};}
  if(action==='readingStart'){t.wh_workspace.push({id:'reading-attempt-'+context.id,data:{userId:e.user.sub,testId:b.id,testRevision:context.revision,mode:b.mode,score:3,count:5,index:b.mode==='escape'?5:0,answers:['a','b','c','',''],submittedAt:Date.now(),finishReason:'completed'}});return {attempt:{id:context.id}};}
  if(action==='battleMaps')return {maps:[{kind:'decision',id:dgame.id,title:dgame.title,count:dgame.questions.length}]};
  if(['createRoom','scanRoomCreate','readingCreateRoom','decisionRoomCreate','battleCreate'].includes(action))return {id:uid()};
  if(['roomBoard','scanRoomBoard','readingBoard','decisionRoomBoard'].includes(action))return {board:[{name:'Student 1',score:4,answered:5,correct:4}]};
  if(action==='battleState')return {room:{players:[{name:'Student 1',index:5,score:400,wrong:1,team:1}]}};
  throw Error(action);
 };
 const service=create({db,auth,fail,consumeBudget:async()=>{},published:async id=>{assert.equal(id,game.id);return game;},publishedCards:async()=>[game],dispatch});
 const run=(action,b,user)=>service.run('classroom'+action,b,{user});
 const mk=async(mode,contentId,c=c1,u=teacher,opts={})=>{const {item}=await run('AssignmentCreate',{id:c.id,mode,contentId,allowLate:true,...opts},u);await run('AssignmentPublish',{assignmentId:item.id},u);return item;};
 return {t,teacher,other,student,student2,outsider,c1,c2,game,scan,scanId,dgame,service,run,mk,calls};
}
test('all five native adapters bind only server-created attempts; self-practice and other classrooms stay isolated',async()=>{
 const f=fixture(),{teacher,student,student2,other,c2,game,scanId,dgame,service,run,mk,t}=f;
 for(const [mode,cid,action,body] of [['studio',readingSample.id,'readingStart',{id:readingSample.id,mode:'studio'}],['escape',readingSample.id,'readingStart',{id:readingSample.id,mode:'escape'}],['word',game.id,'start',{id:game.id,practice:'mixed'}],['scan',scanId,'scanOpen',{id:scanId}],['decision',dgame.id,'decisionStart',{gameId:dgame.id}]]){
  const a=await mk(mode,cid);const b=await mk(mode,cid,c2,other);
  await service.launch(action,{...body,classAssignmentId:a.id},{user:student});
  const result=await run('Results',{assignmentId:a.id},teacher);
  assert.equal(result.rows.length,2);
  assert.equal(result.rows.find(r=>r.student_id===student.sub).status,'Completed');
  assert.equal(result.rows.find(r=>r.student_id===student2.sub).status,'Not started');
  assert.equal((await run('Results',{assignmentId:b.id},other)).rows[0].status,'Not started');
  assert.equal((await run('Results',{assignmentId:a.id},student)).rows.length,1);
  await assert.rejects(run('Results',{assignmentId:a.id},other),{status:404});
  assert.equal(t.wh_classroom_attempts.filter(x=>x.assignment_id===a.id).length,1);
 }
});
test('recipient snapshot, deadline, content and assignment status are checked server-side',async()=>{
 const {teacher,other,student,outsider,service,run,mk,c1,t,game,scan,scanId}=fixture();
 const a=await mk('word',game.id,c1,teacher,{dueAt:new Date(Date.now()-1000).toISOString(),allowLate:false});
 await assert.rejects(service.launch('start',{id:game.id,classAssignmentId:a.id},{user:student}),{status:409});
 await run('AssignmentUpdate',{assignmentId:a.id,allowLate:true,dueAt:a.due_at},teacher);
 await assert.rejects(service.launch('start',{id:'different',classAssignmentId:a.id},{user:student}),{status:403});
 await assert.rejects(service.launch('start',{id:game.id,classAssignmentId:a.id},{user:outsider}),{status:404});
 t.wh_classroom_members.push({classroom_id:c1.id,student_id:outsider.sub,status:'active',display_name:'Late joiner'});
 await assert.rejects(service.launch('start',{id:game.id,classAssignmentId:a.id},{user:outsider}),{status:404});
 await run('AssignmentSync',{assignmentId:a.id},teacher);
 await service.launch('start',{id:game.id,classAssignmentId:a.id},{user:outsider});
 assert.equal((await run('Results',{assignmentId:a.id},outsider)).rows[0].late,true);
 await assert.rejects(run('AssignmentFeedback',{assignmentId:a.id,studentId:student.sub,feedback:'x'},other),{status:404});
 await run('AssignmentFeedback',{assignmentId:a.id,studentId:student.sub,feedback:'Well done'},teacher);
 assert.equal((await run('Results',{assignmentId:a.id},student)).rows[0].feedback,'Well done');
 const scanA=await mk('scan',scanId);scan.data.playRevision='new';
 await assert.rejects(service.launch('scanOpen',{id:scanId,classAssignmentId:scanA.id},{user:student}),{status:409});
 await run('AssignmentUpdate',{assignmentId:a.id,status:'closed',allowLate:true},teacher);
 await assert.rejects(service.launch('start',{id:game.id,classAssignmentId:a.id},{user:student}),{status:409});
});
test('announcements and all six classroom Live Room modes are membership-scoped, standalone rooms unaffected',async()=>{
 const {teacher,other,student,outsider,c1,game,scanId,dgame,service,run,t}=fixture();
 await run('AnnouncementCreate',{id:c1.id,title:'Homework',message:'Read the passage.'},teacher);
 const n=(await run('AnnouncementList',{id:c1.id},student)).items[0];assert.equal(n.unread,true);
 await run('AnnouncementRead',{announcementId:n.id},student);assert.equal((await run('AnnouncementList',{id:c1.id},student)).items[0].unread,false);
 await assert.rejects(run('AnnouncementList',{id:c1.id},outsider),{status:404});
 await assert.rejects(run('AnnouncementArchive',{announcementId:n.id},other),{status:404});
 for(const [mode,cid,kind,action,key] of [['word',game.id,null,'joinRoom','roomId'],['scan',scanId,null,'scanRoomJoin','room'],['studio',readingSample.id,null,'readingJoin','roomId'],['escape',readingSample.id,null,'readingJoin','roomId'],['decision',dgame.id,null,'decisionRoomJoin','room'],['battle',dgame.id,'decision','battleJoin','roomId']]){
  const {roomId}=await run('LiveCreate',{id:c1.id,mode,contentId:cid,kind},teacher);
  await service.guardRoom(action,{[key]:roomId},{user:student});
  await assert.rejects(service.guardRoom(action,{[key]:roomId},{user:outsider}),{status:404});
  await assert.rejects(service.guardRoom(action,{[key]:roomId},{}),{status:401});
  if(mode==='battle')await service.guardRoom(action,{[key]:roomId},{user:teacher});
  const record=t.wh_classroom_live.find(x=>x.room_id===roomId);
  await assert.rejects(run('LiveResults',{liveId:record.id},other),{status:404});
  assert.equal((await run('LiveResults',{liveId:record.id},teacher)).board.length,1);
  await service.guardRoom(action,{[key]:uid()},{}); // existing non-class guest flow unchanged
 }
});
test('native scoring distinguishes timeout, blank answers, and independent metrics',()=>{
 const metric=create.metrics;const base={count:5,answers:['a','','','',''],score:1,submittedAt:Date.now(),finishReason:'timeout'};
 assert.equal(metric('studio',base,5).status,'Incomplete');assert.equal(metric('studio',{...base,finishReason:'completed'},5).status,'Completed');
 assert.equal(metric('studio',base,5).answered,1);assert.equal(metric('studio',base,5).score,1);
 assert.equal(metric('escape',{...base,finishReason:'completed',index:2},5).status,'Incomplete');
 assert.equal(metric('scan',{index:2,wrong:7,completed:false},5).wrong,7);
 assert.equal(metric('word',{total:2,score:120,solved:1,index:2,status:'finished'},2,{completed:true,total:2,solved:1,score:120,date:new Date().toISOString()}).points,120);
});
