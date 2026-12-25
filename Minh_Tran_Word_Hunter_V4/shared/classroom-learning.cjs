'use strict';
const crypto=require('node:crypto');
const modes={word:'start',scan:'scanOpen',studio:'readingStart',escape:'readingStart',decision:'decisionStart',decoder:'decoderStart'};
const roomActions={word:'createRoom',scan:'scanRoomCreate',studio:'readingCreateRoom',escape:'readingCreateRoom',decision:'decisionRoomCreate',battle:'battleCreate'};
const joinActions={joinRoom:'roomId',readingJoin:'roomId',scanRoomJoin:'room',decisionRoomJoin:'room',battleJoin:'roomId'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const cleanId=/^[a-zA-Z0-9_-]{1,128}$/;
const q=encodeURIComponent;
function canonical(x){if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));return x;}
const fingerprint=x=>crypto.createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
const decisionBank=require('./decision-bank.json');
const decisionVersion=id=>{const game=decisionBank.games.find(g=>g.id===id);return game?fingerprint({game,questions:game.questions.map(k=>decisionBank.questions[k])}):null;};
const readingSample=require('./reading.cjs').sample;
const roomPrefix={word:'room-',scan:'scan-room-',studio:'reading-room-',escape:'reading-room-',decision:'decision-room-',battle:'battle-room-'};
const nativePrefix={scan:'scan-progress-',studio:'reading-attempt-',escape:'reading-attempt-',decision:'decision-attempt-',decoder:'decoder-attempt-'};
function metrics(mode,native,total,result){
  if(!native&&!result)return {status:'Unavailable',score:null,total,answered:null,wrong:null,completedAt:null};
  if(mode==='word'){
    const s=native||{},r=result||s.result;
    const done=r?.completed===true,expired=!done&&(!!r||s.status==='finished'||s.game?.minutes&&Date.now()>s.started+s.game.minutes*60000);
    return {status:done?'Completed':expired?'Incomplete':'In progress',score:r?.solved??s.solved??0,total:r?.total??s.total??total,answered:s.index??r?.total??0,wrong:s.wrongCount??null,points:r?.score??s.score??null,completedAt:r?.date||null};
  }
  const n=native||{};
  if(mode==='decoder')return {status:n.completed?'Completed':'In progress',score:n.correct??0,total:n.count??total,answered:n.done??n.index??0,wrong:n.wrong??0,assisted:n.assisted??0,completedAt:n.completedAt?new Date(n.completedAt).toISOString():null};
  const reading=mode==='studio'||mode==='escape';
  const submitted=reading?!!n.submittedAt:!!n.completed;
  const timeout=!!n.deadline&&Date.now()>=n.deadline;
  const completed=reading?submitted&&n.finishReason!=='timeout'&&(mode==='studio'||n.index===n.count):submitted;
  const answered=mode==='decision'?n.answers?.length||0:mode==='studio'?n.answers?.filter(Boolean).length||0:n.index||0;
  const score=mode==='decision'?(n.answers||[]).filter(a=>a.correct===true).length:mode==='scan'?n.index||0:submitted?n.score??n.correct??0:mode==='escape'?n.index||0:null;
  return {status:completed?'Completed':submitted||timeout?'Incomplete':'In progress',score,total:n.count??total,answered,wrong:n.wrong??(mode==='decision'?answered-score:null),completedAt:reading?n.submittedAt?new Date(n.submittedAt).toISOString():null:n.completedAt?new Date(n.completedAt).toISOString():null};
}
module.exports=({db,auth,fail,consumeBudget,published,publishedCards,decoder=null,dispatch,newId=()=>crypto.randomUUID()})=>{
  const staff=u=>u.role==='teacher'||u.role==='admin';
  const id=v=>{if(typeof v!=='string'||!uuid.test(v))fail('Invalid classroom record.');return v;};
  const label=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||required&&!v.trim())fail('Check the text fields.');return v.trim();};
  const page=b=>{const p=b.offset??0;if(!Number.isSafeInteger(p)||p<0||p>100000)fail('Invalid page.');return p;};
  const paging=b=>'&limit=51&offset='+page(b);
  const first=async(table,filter)=>(await db(table,filter))[0];
  const ws=async key=>(await first('wh_workspace','id=eq.'+q(key)+'&select=data'))?.data;
  const classRow=async(u,cid,write=false)=>{
    const c=await first('wh_classrooms','id=eq.'+id(cid)+'&select=id,owner_id,archived,name');
    if(!c)fail('Classroom not found.',404);
    if(staff(u)){if(c.owner_id!==u.sub)fail('Classroom not found.',404);}
    else if(!await first('wh_classroom_members','classroom_id=eq.'+c.id+'&student_id=eq.'+q(u.sub)+'&status=eq.active&select=student_id'))fail('Classroom not found.',404);
    if(write&&(!staff(u)||c.archived))fail('An active classroom owned by you is required.',403);
    return c;
  };
  const assignment=async(u,aid,write=false)=>{
    const a=await first('wh_classroom_assignments','id=eq.'+id(aid)+'&select=*');if(!a)fail('Assignment not found.',404);
    const c=await classRow(u,a.classroom_id,write);
    if(!staff(u)&&(!await first('wh_classroom_recipients','assignment_id=eq.'+a.id+'&student_id=eq.'+q(u.sub)+'&select=student_id')||a.status==='draft'))fail('Assignment not found.',404);
    return {a,c};
  };
  function deadline(b){
    if(b.dueAt==null||b.dueAt==='')return null;
    if(typeof b.dueAt!=='string'||!Number.isFinite(Date.parse(b.dueAt)))fail('Invalid deadline.');
    return new Date(b.dueAt).toISOString();
  }
  async function content(mode,cid,owner){
    if(typeof cid!=='string'||!cleanId.test(cid))fail('Invalid activity.');
    if(mode==='decoder'&&decoder){const r=await decoder.resource(cid);return {title:r.title,revision:r.revision,total:r.tasks.length};}
    if(mode==='word'){const g=await published(cid);if(owner&&g.ownerId&&g.ownerId!==owner&&g.studentLibrary!==true)fail('Activity is not shared with you.',403);return {title:g.title,revision:fingerprint(g),total:g.questions.length};}
    if(mode==='decision'){const g=decisionBank.games.find(g=>g.id===cid);if(g)return {title:g.title,revision:decisionVersion(cid),total:g.questions.length};}
    if(mode==='scan'){const g=await ws('scan-level-'+cid);if(g?.published&&!g.deletedAt){if(owner&&g.ownerId&&g.ownerId!==owner&&g.studentLibrary===false)fail('Activity is not shared with you.',403);return {title:g.title,revision:g.playRevision||g.revision,total:g.count};}}
    if(mode==='studio'||mode==='escape'){const g=cid===readingSample.id?readingSample:await ws('reading-test-'+cid);if(g?.published&&!g.deletedAt)return {title:g.title,revision:g.revision,total:g.count??g.questions?.length};}
    fail('Activity is unavailable or unpublished.',404);
  }
  async function catalog(mode,event,owner){
    if(mode==='decoder'&&decoder)return decoder.assignmentCatalog({sub:owner});
    if(mode==='word')return db('rpc/wh_classroom_word_catalog','','POST',{p_owner:owner});
    if(mode==='scan')return (await dispatch('scanList',{},event)).levels.filter(g=>g.published&&(g.ownerId===owner||g.studentLibrary!==false||!g.ownerId)).map(g=>({id:g.id,title:g.title,count:g.count}));
    if(mode==='decision')return decisionBank.games.map(g=>({id:g.id,title:g.title,count:g.questions.length}));
    if(mode==='studio'||mode==='escape')return (await dispatch('readingList',{},event)).tests.filter(g=>g.published).map(g=>({id:g.id,title:g.title,count:g.count}));
    if(mode==='battle')return (await dispatch('battleMaps',{},event)).maps;
    fail('Invalid learning mode.');
  }
  async function results(a,recipients){
    if(!recipients.length)return [];
    const links=await db('rpc/wh_classroom_latest_attempts','','POST',{p_assignment:a.id,p_students:recipients.map(r=>r.student_id)});
    const ids=links.map(l=>l.native_id).filter(v=>uuid.test(v));
    const filter=ids.length?'id=in.('+ids.join(',')+')':'';
    const native=new Map(),final=new Map();
    if(ids.length&&a.mode==='word'){
      for(const r of await db('wh_sessions',filter+'&select=id,userId:state->>userId,gameId:state->game->>id,minutes:state->game->minutes,started:state->started,status:state->>status,solved:state->solved,index:state->index,total:state->total,score:state->score,wrongCount:state->wrongCount,roomId:state->>roomId,deletedAt:state->deletedAt'))native.set(r.id,{...r,game:{id:r.gameId,minutes:r.minutes}});
      for(const r of await db('wh_results',filter+'&select=id,userId:result->>userId,gameId:result->>gameId,completed:result->completed,solved:result->solved,total:result->total,score:result->score,date:result->>date'))final.set(r.id,r);
    }else if(ids.length){
      const prefix=nativePrefix[a.mode];
      const columns='id,userId:data->>userId,levelId:data->>levelId,testId:data->>testId,testRevision:data->>testRevision,gameId:data->>gameId,mode:data->>mode,roomId:data->>roomId,count:data->count,score:data->score,correct:data->correct,assisted:data->assisted,done:data->done,index:data->index,wrong:data->wrong,answers:data->answers,deadline:data->deadline,submittedAt:data->submittedAt,finishReason:data->>finishReason,completed:data->completed,completedAt:data->completedAt,removedAt:data->removedAt';
      for(const r of await db('wh_workspace','id=in.('+ids.map(v=>prefix+v).join(',')+')&select='+columns))native.set(r.id.slice(prefix.length),r);
    }
    return recipients.map(r=>{
      const link=links.find(l=>l.student_id===r.student_id),n=native.get(link?.native_id),f=final.get(link?.native_id);
      const valid=(!n||n.userId===r.student_id&&(a.mode==='word'?n.game?.id:a.mode==='scan'?n.levelId:a.mode==='decision'?n.gameId:n.testId)===a.content_id&&(!['studio','escape','decoder'].includes(a.mode)||n.mode===a.mode&&n.testRevision===a.content_revision)&&!n.roomId&&!n.deletedAt&&!n.removedAt)&&(!f||f.userId===r.student_id&&f.gameId===a.content_id);
      const m=link&&valid?metrics(a.mode,n,a.total,f):{status:'Not started',score:null,total:a.total,answered:null,wrong:null,completedAt:null};
      return {...r,...m,nativeId:link&&valid?link.native_id:null,late:!!(m.completedAt&&a.due_at&&Date.parse(m.completedAt)>Date.parse(a.due_at))};
    });
  }
  async function launch(action,b,event){
    const u=await auth.requireUser(event,['student']);
    const {a,c}=await assignment(u,b.classAssignmentId);
    if(c.archived||a.status!=='published')fail('Assignment is closed.',409);
    if(a.due_at&&Date.now()>Date.parse(a.due_at)&&!a.allow_late)fail('Assignment deadline has passed.',409);
    if(modes[a.mode]!==action)fail('This activity does not match the assignment.',403);
    const expectedId=a.mode==='decision'?b.gameId:b.id;
    if(expectedId!==a.content_id||b.roomId||b.only?.length||a.mode==='word'&&b.practice&&b.practice!=='mixed'||(a.mode==='studio'||a.mode==='escape')&&b.mode!==a.mode)fail('This activity does not match the assignment.',403);
    if(a.mode==='decoder'&&decoder){
      const links=await db('rpc/wh_classroom_latest_attempts','','POST',{p_assignment:a.id,p_students:[u.sub]});
      const link=links.find(x=>x.student_id===u.sub&&uuid.test(x.native_id));
      if(link){const n=await ws('decoder-attempt-'+link.native_id);if(n&&n.userId===u.sub&&n.assignmentId===a.id&&n.testId===a.content_id&&n.testRevision===a.content_revision&&!n.completed)return dispatch('decoderAttempt',{id:n.id},event);}
    }
    const current=await content(a.mode,a.content_id);
    if(!['studio','escape'].includes(a.mode)&&current.revision!==a.content_revision)fail('This activity has changed. Ask your teacher to assign the new version.',409);
    await consumeBudget('class-start:'+u.sub,60,3600);
    const nativeId=newId(),context={id:nativeId,revision:a.content_revision,assignmentId:a.id};
    const payload={...b};delete payload.classAssignmentId;
    const response=await dispatch(action,payload,event,context);
    await db('wh_classroom_attempts','','POST',{assignment_id:a.id,student_id:u.sub,native_id:nativeId,mode:a.mode});
    return response;
  }
  async function guardRoom(action,b,event){
    const key=joinActions[action];if(!key||!uuid.test(b[key]||''))return;
    const live=await first('wh_classroom_live','room_id=eq.'+q(b[key])+'&select=classroom_id');
    if(!live)return;
    const u=await auth.requireUser(event,action==='battleJoin'?['teacher','admin','student']:['student']);
    const c=await classRow(u,live.classroom_id);
    if(c.archived)fail('This classroom is archived.',403);
  }
  function liveSummary(r,native){
    if(!native)return {...r,status:'Unavailable'};
    const now=Date.now(),finished=native.closed||native.reveal||native.status==='finished'||native.deadline&&now>=native.deadline||native.expiresAt&&now>=native.expiresAt||native.created&&now-native.created>=21600000;
    return {...r,status:finished?'Finished':native.startedAt||native.started||native.status==='active'?'Active':'Waiting'};
  }
  async function run(action,b,event){
    const u=await auth.requireUser(event,['teacher','admin','student']);
    if(action==='classroomOverview'){const c=await classRow(u,b.id);return db('rpc/wh_classroom_overview','','POST',{p_classroom:c.id,p_student:staff(u)?null:u.sub});}
    if(action==='classroomAssignmentCatalog'||action==='classroomLiveCatalog'){
      if(action==='classroomLiveCatalog'&&b.mode==='decoder')fail('Decoding Lab is self-paced only.');
      await classRow(u,b.id,true);const items=await catalog(b.mode,event,u.sub);
      const needle=String(b.search||'').toLowerCase().slice(0,100);
      const matched=items.filter(x=>String(x.title).toLowerCase().includes(needle));
      return {items:matched.slice(page(b),page(b)+50),hasMore:matched.length>page(b)+50};
    }
    if(action==='classroomAssignmentList'){
      const c=await classRow(u,b.id);
      let rows;
      if(staff(u))rows=await db('wh_classroom_assignments','classroom_id=eq.'+c.id+'&select=*&order=created_at.desc,id'+paging(b));
      else rows=(await db('wh_classroom_recipients','student_id=eq.'+q(u.sub)+'&wh_classroom_assignments.classroom_id=eq.'+c.id+'&wh_classroom_assignments.status=neq.draft&select=wh_classroom_assignments!inner(*)&order=created_at.desc,assignment_id'+paging(b))).map(r=>r.wh_classroom_assignments);
      return {items:rows.slice(0,50),hasMore:rows.length>50};
    }
    if(action==='classroomAssignmentCreate'){
      const c=await classRow(u,b.id,true);
      if(!Object.hasOwn(modes,b.mode))fail('Invalid assignment mode.');
      await consumeBudget('class-assignment:'+u.sub,60,3600);
      const g=await content(b.mode,b.contentId,u.sub);
      if(!g.revision||!Number.isInteger(g.total)||g.total<1)fail('Activity cannot be versioned.',409);
      const [a]=await db('wh_classroom_assignments','','POST',{classroom_id:c.id,mode:b.mode,content_id:b.contentId,content_revision:g.revision,title:label(b.title||g.title,180,true),instructions:label(b.instructions??'',2000),total:g.total,due_at:deadline(b),allow_late:b.allowLate===true});
      return {item:a};
    }
    if(action==='classroomAssignmentPublish'||action==='classroomAssignmentSync'||action==='classroomAssignmentUpdate'){
      const {a}=await assignment(u,b.assignmentId,true);
      if(action==='classroomAssignmentUpdate'){
        if(a.status==='archived')fail('Archived assignment is read-only.');
        const patch={title:label(b.title||a.title,180,true),instructions:label(b.instructions??a.instructions,2000),due_at:deadline(b),allow_late:b.allowLate===true};
        if(b.status!==undefined){if(!['closed','archived'].includes(b.status))fail('Invalid status.');patch.status=b.status;}
        if(!((await db('wh_classroom_assignments','id=eq.'+a.id+'&status=eq.'+a.status,'PATCH',patch)).length))fail('Assignment changed. Retry.',409);
      }else{
        if(!await db('rpc/wh_classroom_publish','','POST',{p_assignment:a.id,p_owner:u.sub,p_sync:action==='classroomAssignmentSync'}))fail('Assignment cannot be published.',409);
      }
      return {ok:true};
    }
    if(action==='classroomResults'){
      const {a}=await assignment(u,b.assignmentId);
      const rows=await db('wh_classroom_recipients','assignment_id=eq.'+a.id+(staff(u)?'':'&student_id=eq.'+q(u.sub))+'&select=student_id,display_name,feedback&order=display_name,student_id'+paging(b));
      return {assignment:a,rows:await results(a,rows.slice(0,50)),hasMore:rows.length>50};
    }
    if(action==='classroomAssignmentFeedback'){
      const {a}=await assignment(u,b.assignmentId,true);
      const r=await db('wh_classroom_recipients','assignment_id=eq.'+a.id+'&student_id=eq.'+id(b.studentId),'PATCH',{feedback:label(b.feedback,2000)});
      if(!r.length)fail('Student not found.',404);return {ok:true};
    }
    if(action==='classroomAnnouncementList'){
      const c=await classRow(u,b.id);
      const rows=await db('wh_classroom_announcements','classroom_id=eq.'+c.id+'&archived=eq.false&select=*&order=created_at.desc,id'+paging(b));
      let read=new Set();
      if(!staff(u)&&rows.length)read=new Set((await db('wh_classroom_announcement_reads','student_id=eq.'+q(u.sub)+'&announcement_id=in.('+rows.map(r=>r.id).join(',')+')&select=announcement_id')).map(r=>r.announcement_id));
      return {items:rows.slice(0,50).map(r=>({...r,unread:!staff(u)&&!read.has(r.id)})),hasMore:rows.length>50};
    }
    if(action==='classroomAnnouncementCreate'){
      const c=await classRow(u,b.id,true);await consumeBudget('class-announcement:'+u.sub,60,3600);
      await db('wh_classroom_announcements','','POST',{classroom_id:c.id,title:label(b.title,120,true),message:label(b.message,3000,true)});return {ok:true};
    }
    if(action==='classroomAnnouncementRead'||action==='classroomAnnouncementArchive'){
      const a=await first('wh_classroom_announcements','id=eq.'+id(b.announcementId)+'&archived=eq.false&select=id,classroom_id');if(!a)fail('Announcement unavailable.',404);
      await classRow(u,a.classroom_id,action==='classroomAnnouncementArchive');
      if(action==='classroomAnnouncementRead'){if(staff(u))fail('Student required.',403);await db('wh_classroom_announcement_reads','','POST',{announcement_id:a.id,student_id:u.sub},true);}
      else await db('wh_classroom_announcements','id=eq.'+a.id,'PATCH',{archived:true});
      return {ok:true};
    }
    if(action==='classroomLiveList'){
      const c=await classRow(u,b.id);const rows=await db('wh_classroom_live','classroom_id=eq.'+c.id+'&select=*&order=created_at.desc,id'+paging(b));
      const visible=rows.slice(0,50),keys=visible.map(r=>roomPrefix[r.mode]+r.room_id);
      const native=keys.length?await db('wh_workspace','id=in.('+keys.join(',')+')&select=id,closed:data->closed,reveal:data->reveal->>at,startedAt:data->startedAt,started:data->started,status:data->>status,deadline:data->deadline,expiresAt:data->expiresAt,created:data->created'):[];
      return {items:visible.map(r=>liveSummary(r,native.find(n=>n.id===roomPrefix[r.mode]+r.room_id))),hasMore:rows.length>50};
    }
    if(action==='classroomLiveResults'){
      const live=await first('wh_classroom_live','id=eq.'+id(b.liveId)+'&select=*');
      if(!live||!staff(u))fail('Teacher access required.',403);
      await classRow(u,live.classroom_id);
      const mode=live.mode,roomId=live.room_id;
      const native=await dispatch(mode==='word'?'roomBoard':mode==='scan'?'scanRoomBoard':mode==='decision'?'decisionRoomBoard':mode==='battle'?'battleState':'readingBoard',mode==='word'?{id:roomId}:mode==='scan'||mode==='decision'?{room:roomId}:{roomId},event);
      const list=mode==='battle'?native.room.players:native.board;
      const board=list.map(p=>({name:p.name,status:p.status||(p.finishedAt||p.completed||p.submittedAt?'Completed':native.room?.status==='finished'?'Incomplete':'In progress'),answered:p.answered??p.done??p.index??p.cleared??null,correct:mode==='battle'||mode==='scan'?p.index??p.done:mode==='decision'?p.score:mode==='word'?p.solved:p.correct,points:['word','scan','battle'].includes(mode)?p.score:null,wrong:p.wrong??null,team:p.team??null}));
      if(mode==='studio')board.sort((x,y)=>(y.correct??0)-(x.correct??0)||(y.answered??0)-(x.answered??0));
      return {title:live.title,mode,board};
    }
    if(action==='classroomLiveCreate'){
      const c=await classRow(u,b.id,true);if(!Object.hasOwn(roomActions,b.mode))fail('Invalid room mode.');
      await consumeBudget('class-live:'+u.sub,30,3600);
      let title,params;
      if(b.mode==='battle'){const map=(await catalog('battle',event,u.sub)).find(m=>m.id===b.contentId&&m.kind===b.kind);if(!map)fail('Map not found.',404);title=map.title;params={kind:map.kind,mapId:map.id,mode:'team',minutes:Number(b.minutes)||20,helps:true};}
      else{const g=await content(b.mode,b.contentId,u.sub);title=g.title;params=b.mode==='word'?{gameId:b.contentId,practice:'mixed',motion:'static',speed:'Normal',sound:true,mascot:true}:b.mode==='decision'?{gameId:b.contentId,minutes:Number(b.minutes)||20}:{id:b.contentId,...(['studio','escape'].includes(b.mode)?{mode:b.mode}:{})};}
      const response=await dispatch(roomActions[b.mode],params,event);
      const roomId=response.roomId||response.room?.id||response.id;
      if(!uuid.test(roomId||''))fail('Native room could not be created.',502);
      await db('wh_classroom_live','','POST',{classroom_id:c.id,mode:b.mode,room_id:roomId,title});return {roomId,mode:b.mode};
    }
    fail('Unknown classroom learning action.',404);
  }
  return {run,launch,guardRoom};
};
module.exports.fingerprint=fingerprint;
module.exports.decisionVersion=decisionVersion;
module.exports.metrics=metrics;
