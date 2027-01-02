'use strict';
const crypto=require('node:crypto');
const R=require('./decoder-rules.cjs');
const passages=require('./passage-store.cjs');
const q=encodeURIComponent;
const P='decoder-attempt-', E='decoder-exposure-', M='decoder-mark-', RES='decoder-resume-';
const strip=a=>({id:a.id,ordinal:a.ordinal,range:a.range,paragraphId:a.paragraphId});
const stripLesson=(id,l)=>({id,unit:l.unit,title:l.title,subtitle:l.subtitle,objective:l.objective,exampleCount:l.examples.length,taskCount:l.practice.length,revision:l.revision});
const {stable}=R;
function taskIn(p,id){return p.annotations.flatMap(a=>a.tasks).concat(p.discourse.map(d=>d.task).filter(Boolean)).find(t=>t.id===id);}
function countTask(p,level){return level==='passage'?p.discourse.filter(d=>d.task).length:p.annotations.reduce((n,a)=>n+a.tasks.length,0);}
function classroomMetrics(a){const skills={};for(const r of a.rows){const k=r.skill||'other';(skills[k]??=[]).push(r);}return {skills:Object.fromEntries(Object.entries(skills).map(([k,v])=>[k,R.score(v)])),selfChecked:a.rows.filter(r=>r.correct===null).length,count:a.tasks.length,index:a.index,done:a.rows.length,correct:a.rows.filter(r=>r.correct===true&&!r.assisted).length,wrong:a.rows.filter(r=>r.correct===false&&!r.assisted).length,assisted:a.rows.filter(r=>r.assisted).length,completed:a.completed===true,completedAt:a.completedAt};}
module.exports=function createDecoder({db,auth,fail,id=()=>crypto.randomUUID(),consumeBudget=async()=>{},enabled=true,adminOnly=false,content=null}){
 const phrase=require('./phrase-game.cjs').create({db,fail,id,consumeBudget});
 const escapeGame=require('./word-escape.cjs')({db,fail,id,consumeBudget});
 const vault=require('./word-vault.cjs')({db,fail,id,consumeBudget});
 const evidence=require('./word-evidence.cjs')({db,fail,id,consumeBudget});
 const stars=require('./decoder-stars.cjs')({db,fail,consumeBudget});
 let bank=content,lessons=null,loading=null;
 const checkId=x=>{if(!R.validId(x))fail('Invalid Decoder identifier.');return x;};
 const get=async key=>(await db('wh_workspace','id=eq.'+q(key)+'&select=data'))[0]?.data;
 const put=(key,data,ignore=false)=>db('wh_workspace','','POST',{id:key,data},ignore);
 async function ensureBank(){
  if(lessons)return;
  if(!enabled)fail('Decoding Lab is currently unavailable.',503);
  if(!loading)loading=(async()=>{
   bank=bank||await get('decoder-content-pilot-v1');
   if(!bank||bank.version!=='decoder-pilot-1'&&content===null||!bank.passages||!Array.isArray(bank.lessons)||!Array.isArray(bank.patterns))fail('Decoding Lab content is not available.',503);
   lessons=new Map([...bank.lessons.map(x=>['lesson-'+x.id,x]),...bank.patterns.map(x=>['pattern-'+x.id,x])]);
  })().finally(()=>{loading=null;});
  await loading;
 }

 const actorKey=u=>stable('actor',u.sub);
 const exposeKey=(u,source)=>E+actorKey(u)+'-'+stable(source.passageRef,source.sentenceId||source.paragraphId||'all');
 async function readSource(testId,expectedRef){
  checkId(testId);const record=await get('reading-test-'+testId);
  if(!record||record.deletedAt||!record.published)fail('Reading passage is unavailable.',404);
  let source=record;
  if(expectedRef&&record.passageRef!==expectedRef){
   // Existing attempts may continue on their immutable, previously published source. New content always checks current hash.
   if(!/^[a-f0-9]{64}$/.test(expectedRef))fail('Invalid source version.',409);
   source={...record,passage:null,passageRef:expectedRef};
  }
  const t=await passages.hydrate(db,source,'passage',fail);
  if(typeof t.passage!=='string')fail('Passage unavailable.',404);
  const ref=R.hash(t.passage);
  if(expectedRef&&ref!==expectedRef)fail('Passage source version unavailable.',409);
  return {testId,title:record.title,source:record.source,text:t.passage,ref,currentRef:record.passageRef||R.hash(t.passage)};
 }
 async function current(testId){
  const src=await readSource(testId),p=bank.passages[testId];
  if(!p||p.status!=='published'||src.ref!==p.passageRef)fail('This passage has not been annotated for this version.',409);
  return {src,p};
 }
 async function catalog(u){
  const items=[];
  for(let offset=0;offset<10000;offset+=200){
   const rows=await db('wh_workspace','id=like.reading-test-*&data->>published=eq.true&data->>deletedAt=is.null&select=id,title:data->>title,source:data->>source,ref:data->>passageRef&order=id&limit=200&offset='+offset);
   for(const row of rows){
    const id=row.id.slice('reading-test-'.length),p=bank.passages[id],ready=!!p&&p.passageRef===row.ref&&p.status==='published';
    items.push({id,title:row.title,source:row.source,collection:/^vol/i.test(id)||/^VOL\s/i.test(row.source||'')?'VOL':'Orange',status:ready?'ready':p?'stale':'pending',sentenceCount:ready?p.annotations.length:0,paragraphCount:ready?new Set(p.discourse.map(d=>d.paragraphId)).size:0});
   }
   if(rows.length<200)break;
  }
  return items;
 }
 async function resource(resourceId,selection={}){
  await ensureBank();checkId(resourceId);
  const l=lessons.get(resourceId);
  if(l){
   const checked=new Map(),tasks=[];
   for(const link of l.practice){
    const p=bank.passages[link.testId];if(!checked.has(link.testId))checked.set(link.testId,await current(link.testId));
    const t=taskIn(p,link.taskId);if(!t)fail('Lesson task unavailable.',409);tasks.push(t);
   }
   return {resourceId,title:l.title,revision:l.revision,tasks};
  }
  const {src,p}=await current(resourceId);
  const level=selection.level==='passage'?'passage':'sentence';
  let tasks;
  if(level==='passage')tasks=p.discourse.filter(d=>!selection.target||d.paragraphId===selection.target||d.id===selection.target).map(d=>d.task).filter(Boolean);
  else tasks=p.annotations.filter(a=>!selection.target||a.id===selection.target).flatMap(a=>a.tasks);
  if(!tasks.length)fail('No published tasks for this selection.',404);
  return {resourceId,title:src.title,revision:p.revision,tasks,level,target:selection.target||null};
 }
 async function assignmentCatalog(u){
  await ensureBank();const out=[];
  for(const [key,l] of lessons){try{const r=await resource(key);out.push({id:key,title:l.unit+' · '+l.title,count:r.tasks.length,revision:r.revision});}catch(e){if(![404,409].includes(e.status))throw e;}}
  for(const p of (await catalog(u)).filter(x=>x.status==='ready')){const data=bank.passages[p.id];out.push({id:p.id,title:p.title+' · Sentence Decoder',count:countTask(data,'sentence'),revision:data.revision});}
  return out;
 }
 async function own(u,attemptId){checkId(attemptId);const a=await get(P+attemptId);if(!a||a.userId!==u.sub)fail('Decoder attempt not found.',404);return a;}
 async function update(a,next){
  const revision=id();const data={...next,revision,updatedAt:Date.now(),...classroomMetrics(next)};
  if(!((await db('wh_workspace','id=eq.'+q(P+a.id)+'&data->>revision=eq.'+q(a.revision),'PATCH',{data})).length))fail('Decoder progress has changed. Refresh and retry.',409);
  return data;
 }
 function currentTask(a){if(a.completed||!a.tasks[a.index])fail('Attempt complete.',409);return a.tasks[a.index];}
 async function response(a){
  const progress=R.score(a.rows);progress.skills=classroomMetrics(a).skills;
  const base={id:a.id,resourceId:a.resourceId,title:a.title,revision:a.revision,contentRevision:a.contentRevision,level:a.level,target:a.target,index:a.index,total:a.tasks.length,completed:a.completed,progress,assignmentId:a.assignmentId||null};
  if(a.completed)return base;
  const t=currentTask(a),src=await readSource(t.source.testId,t.source.passageRef);
  const hints=t.hints||[];
  return {...base,task:R.publicTask(t),source:{testId:src.testId,title:src.title,source:src.source,text:src.text},hintStage:a.hintStage||0,hint:a.hintStage?{text:hints[Math.min(a.hintStage,hints.length)-1],range:a.hintStage>=2?t.hintRange||null:null}:null,
   feedback:a.feedback||null};
 }
 function reveal(t,src,correct){return {correct,explanation:t.feedback,reference:t.reference||null,expected:t.type==='span'?t.accepted.map(s=>({range:s,text:src.text.slice(s.start,s.end)})):t.type==='choice'?t.options.filter(o=>t.accepted.includes(o.id)).map(o=>({text:o.label,id:o.id})):[],selfCheck:t.type==='translate'};}
 async function analysis(u,b){
  const {src,p}=await current(b.id);
  if(b.level==='passage'){
   const list=p.discourse.filter(d=>!b.target||d.id===b.target||d.paragraphId===b.target);
   if(!list.length)fail('No analysis for this paragraph.',404);
   for(const d of list)await put(exposeKey(u,{passageRef:src.ref,paragraphId:d.paragraphId}),{userId:u.sub,passageRef:src.ref,paragraphId:d.paragraphId},true);
   return {items:list.map(({task,...d})=>d)};
  }
  const a=p.annotations.find(x=>x.id===b.target);if(!a)fail('No analysis for this sentence.',404);
  await put(exposeKey(u,{passageRef:src.ref,sentenceId:a.id}),{userId:u.sub,passageRef:src.ref,sentenceId:a.id},true);
  const {tasks,...safe}=a;return {annotation:safe};
 }
 async function lesson(u,b){
  const l=lessons.get(checkId(b.id));if(!l)fail('Lesson not found.',404);
  const examples=[];
  for(const link of l.examples){
   const {src,p}=await current(link.testId),a=p.annotations.find(x=>x.id===link.sentenceId);
   if(!a)fail('Example not available.',409);
   const {tasks,...safe}=a;
   // Lesson example describes the same source; record prior exposure rather than inflate accuracy.
   await put(exposeKey(u,{passageRef:src.ref,sentenceId:a.id}),{userId:u.sub,passageRef:src.ref,sentenceId:a.id},true);
   examples.push({testId:link.testId,title:src.title,source:src.source,text:src.text.slice(a.range.start,a.range.end),annotation:safe});
  }
  const {practice,examples:refs,...meta}=l;return {lesson:{...meta,id:b.id,taskCount:practice.length,examples}};
 }
 return {resource,assignmentCatalog,run:async(action,b,event,classContext)=>{
  if(!enabled)fail('Decoding Lab is currently unavailable.',503);
  const u=await auth.requireUser(event,['student','teacher','admin']);
  if(!u.sub)fail('Invalid session.',401);
  if((adminOnly||['decoderEvidence','decoderVault','decoderEscape','decoderStars','decoderPhrase'].includes(action))&&u.role!=='admin'&&!u.demoStudent)fail('Decoding Lab is not yet available for this account.',403);
  if(action==='decoderPhrase')return phrase(u,b);
  if(action==='decoderStars')return stars(u,b);
  if(action==='decoderEscape')return escapeGame(u,b);
  if(action==='decoderVault')return vault(u,b);
  if(action==='decoderEvidence')return evidence(u,b);
  await ensureBank();
  if(action==='decoderTeacherProgress'){
   if(!['teacher','admin'].includes(u.role))fail('Teacher access required.',403);
   const offset=b.offset??0;if(!Number.isSafeInteger(offset)||offset<0||offset>100000)fail('Invalid progress page.');
   // Teachers only receive results from active members of their own unarchived classes.
   const roster=new Map();
   if(u.role==='teacher'){
    for(let start=0;;start+=200){
     const members=await db('wh_classroom_members','status=eq.active&wh_classrooms.owner_id=eq.'+q(u.sub)+'&wh_classrooms.archived=eq.false&select=student_id,display_name,wh_classrooms!inner(owner_id,archived)&order=student_id,classroom_id&limit=200&offset='+start);
     for(const m of members)if(m.student_id)roster.set(m.student_id,m.display_name||'Student');
     if(members.length<200)break;
    }
    if(!roster.size)return {attempts:[],next:null};
   }else{
    for(const person of await auth.listUsers())if(person.role==='student')roster.set(person.id,String(person.email||'Student').split('@')[0]);
   }
   // Scope query in batches before returning any personal data; avoid user-supplied ID filters.
   const ids=[...roster.keys()].filter(x=>/^[a-f0-9-]{36}$/i.test(x));
   const results=[];
   const cols='id,userId:data->>userId,title:data->>title,resourceId:data->>resourceId,completed:data->completed,done:data->done,index:data->index,count:data->count,correct:data->correct,wrong:data->wrong,assisted:data->assisted,selfChecked:data->selfChecked,skills:data->skills,createdAt:data->createdAt';
   for(let start=0;start<ids.length;start+=50){
    const list=ids.slice(start,start+50);
    const rows=await db('wh_workspace','id=like.decoder-attempt-*&data->>actorRole=eq.student&data->>userId=in.('+list.map(q).join(',')+')&select='+cols+'&order=data->>createdAt.desc,id&limit='+(offset+101));
    for(const r of rows)if(roster.has(r.userId))results.push({id:r.id,mode:'decoder',gameId:'decoder:'+r.resourceId,title:r.title,name:roster.get(r.userId),started:r.createdAt,total:r.count,done:r.done??r.index,correct:r.correct,wrong:r.wrong,assisted:r.assisted,selfChecked:r.selfChecked,skills:r.skills,status:r.completed?'Completed':'In progress'});
   }
   results.sort((a,b)=>b.started-a.started||a.id.localeCompare(b.id));
   return {attempts:results.slice(offset,offset+100),next:results.length>offset+100?offset+100:null};
  }
  if(action==='decoderCatalog')return {items:await catalog(u),lessons:[...lessons].map(([key,l])=>stripLesson(key,l)),resume:await get(RES+actorKey(u))||null};
  if(action==='decoderPassage'){
   const src=await readSource(b.id),p=bank.passages[b.id],ready=p?.passageRef===src.ref&&p.status==='published',seg=R.segment(src.text);
   return {id:b.id,title:src.title,source:src.source,text:src.text,ref:src.ref,paragraphs:seg.paragraphs,sentences:seg.sentences.map(s=>({...s,available:ready&&p.annotations.some(a=>a.id===s.id)})),annotated:ready?p.annotations.map(strip):[],discourse:ready?p.discourse.map(d=>({id:d.id,paragraphId:d.paragraphId})):[],status:ready?'ready':p?'stale':'pending'};
  }
  if(action==='decoderAnalysis'){await consumeBudget('decoder-analysis:'+u.sub,240,3600);return analysis(u,b);}
  if(action==='decoderLesson'){await consumeBudget('decoder-lesson:'+u.sub,100,3600);return lesson(u,b);}
  if(action==='decoderStart'){
   await consumeBudget('decoder-start:'+u.sub,80,3600);
   if(classContext&&(u.role!=='student'||b.target||b.level==='passage'))fail('Invalid assignment selection.',403);
   const r=await resource(b.id,{level:b.level,target:b.target});
   if(classContext&&r.revision!==classContext.revision)fail('This assignment version has changed.',409);
   const attemptId=classContext?.id||id();
   const a={id:attemptId,userId:u.sub,resourceId:r.resourceId,testId:r.resourceId,testRevision:r.revision,contentRevision:r.revision,mode:'decoder',title:r.title,revision:id(),tasks:r.tasks,level:r.level||'lesson',target:r.target||null,rows:[],index:0,hintStage:0,feedback:null,completed:false,createdAt:Date.now(),updatedAt:Date.now(),assignmentId:classContext?.assignmentId||null,actorRole:u.role};
   await put(P+a.id,{...a,...classroomMetrics(a)},true);
   await put(RES+actorKey(u),{attemptId:a.id,resourceId:a.resourceId,title:a.title,updatedAt:Date.now()});
   return response(a);
  }
  if(action==='decoderAttempt')return response(await own(u,b.id));
  if(action==='decoderSavePosition'){
   const src=await readSource(b.id);const seg=R.segment(src.text);
   const scope=b.level==='passage'?'paragraphs':'sentences';
   if(!seg[scope].some(x=>x.id===b.target))fail('Invalid position.');
   await put(RES+actorKey(u),{passageId:b.id,title:src.title,level:b.level==='passage'?'passage':'sentence',target:b.target,updatedAt:Date.now()});return {ok:true};
  }
  if(action==='decoderMark'){
   const {src}=await current(b.id),seg=R.segment(src.text);
   const target=seg.sentences.find(s=>s.id===b.target)||seg.paragraphs.find(p=>p.id===b.target);if(!target)fail('Invalid bookmark.');
   const key=M+actorKey(u)+'-'+stable(src.ref,b.target);
   if(b.remove===true)await db('wh_workspace','id=eq.'+q(key),'DELETE');
   else await put(key,{userId:u.sub,passageId:b.id,target:b.target,passageRef:src.ref,title:src.title,start:target.start,end:target.end,level:target.id.startsWith('p')?'passage':'sentence',updatedAt:Date.now()});
   return {saved:b.remove!==true};
  }
  if(action==='decoderMarks'||action==='decoderHistory'){
   const prefix=(action==='decoderMarks'?M:P)+ (action==='decoderMarks'?actorKey(u)+'-':'*');
   const fields=action==='decoderMarks'?'data':'id,title:data->>title,resourceId:data->>resourceId,completed:data->completed,done:data->done,index:data->index,count:data->count,correct:data->correct,wrong:data->wrong,assisted:data->assisted,selfChecked:data->selfChecked,skills:data->skills,updatedAt:data->updatedAt';
   const filter='id=like.'+prefix+(action==='decoderMarks'?'*':'')+'&data->>userId=eq.'+q(u.sub)+'&select='+fields+'&order=data->>updatedAt.desc&limit=100';
   const rows=await db('wh_workspace',filter);return {items:action==='decoderMarks'?rows.map(x=>x.data):rows.map(x=>({...x,id:x.id.slice(P.length)}))};
  }
  if(!['decoderSubmit','decoderHint','decoderReveal','decoderRetry','decoderNext'].includes(action))fail('Unknown Decoder action.',404);
  await consumeBudget('decoder-mutate:'+u.sub,600,3600);
  const a=await own(u,b.id);
  if(a.completed)return response(a);
  const t=currentTask(a);
  if(b.taskId!==t.id)fail('Task has changed. Refresh.',409);
  if(a.revision!==b.revision){
   // Network retry of a submit that already succeeded is safe: no duplicate score.
   if(['decoderSubmit','decoderReveal'].includes(action)&&a.feedback)return response(a);
   fail('Attempt changed. Refresh.',409);
  }
  let next={...a,rows:[...a.rows]};
  if(action==='decoderHint'){
   if(a.feedback)return response(a);
   next.hintStage=Math.min(2,(a.hintStage||0)+1);
  }else if(action==='decoderRetry'){
   if(!a.feedback)fail('Submit before retrying.');
   next.feedback=null;next.hintStage=2; // first-attempt record remains immutable.
  }else if(action==='decoderNext'){
   if(!a.feedback)fail('Complete the task before continuing.');
   next.index=a.index+1;next.feedback=null;next.hintStage=0;
   if(next.index===a.tasks.length){next.completed=true;next.completedAt=Date.now();}
  }else{
   if(a.feedback)return response(a);
   const src=await readSource(t.source.testId,t.source.passageRef);
   if(action==='decoderSubmit'){
    if(t.type==='span'&&(!R.range(src.text,b.answer)||!R.contained(b.answer,t.range)))fail('Select text within the task sentence or passage.');
    if(t.type==='choice'&&!t.options.some(o=>o.id===b.answer))fail('Choose an available option.');
    if(t.type==='translate'&&(typeof b.answer!=='string'||!b.answer.trim()||b.answer.length>1800))fail('Enter a short translation to compare.');
   }
   const exposed=!!await get(exposeKey(u,t.source));
   const assisted=exposed||a.hintStage>0||action==='decoderReveal';
   const grade=action==='decoderReveal'?{correct:t.type==='translate'?null:false}:R.grade(t,b.answer,src.text);
   if(!next.rows.some(r=>r.taskId===t.id))next.rows.push({taskId:t.id,skill:t.skill,correct:grade.correct,assisted,answeredAt:Date.now()});
   next.feedback={...reveal(t,src,grade.correct),assisted,priorExposure:exposed,submitted:t.type==='translate'&&action==='decoderSubmit'?b.answer:null};
  }
  return response(await update(a,next));
 }};
};
