'use strict';
const modes=['exam','scan','studio','escape','decision','battle','decoder'];
const bank=require('./decision-bank.json');
const games=new Map(bank.games.map(g=>[g.id,g]));
const dateNumber=value=>typeof value==='number'?value:value?Date.parse(value)||0:0;
const nameFrom=email=>String(email||'').split('@')[0].slice(0,100);
const safeId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value);
const range=(done,total)=>Math.max(0,Math.min(Number(total)||0,Number(done)||0));
module.exports=function extras({db,auth,fail,hash,consumeBudget}){
  const digest=value=>hash(value).toString('hex');
  const get=async key=>(await db('wh_workspace','id=eq.'+encodeURIComponent(key)+'&select=data'))[0]?.data;
  const getMeta=async(key,fields)=>(await db('wh_workspace','id=eq.'+encodeURIComponent(key)+'&select='+fields))[0];
  let peopleCache=null;
  async function names(){
    if(peopleCache?.until>Date.now())return peopleCache.map;
    const map=new Map((await auth.listUsers()).map(u=>[u.id,{name:nameFrom(u.email),role:u.role}]));
    peopleCache={until:Date.now()+60000,map};return map;
  }
  async function vocabulary(action,b,event){
    const user=await auth.requireUser(event,['student']);
    const prefix='vocab-'+digest(user.sub)+'-';
    if(action==='vocabList'){
      const items=[];
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.'+prefix+'*&select=data&order=id&limit=200&offset='+offset);
        items.push(...rows.map(r=>r.data));if(rows.length<200)return {items};
      }
    }
    if(action==='vocabRemove'){
      if(typeof b.key!=='string'||! /^[a-f0-9]{64}$/.test(b.key))fail('Invalid bookmark.');
      await db('wh_workspace','id=eq.'+prefix+b.key,'DELETE');return {saved:false};
    }
    if(action!=='vocabSave'||!modes.includes(b.mode))fail('Invalid vocabulary mode.');
    const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
    const term=text(b.term,250),meaning=text(b.meaning,500),context=text(b.context,600),title=text(b.title,200);
    if(!term||typeof b.term!=='string'||b.term.trim().length>250)fail('Select a word or short phrase (up to 250 characters).');
    await consumeBudget('vocab:'+user.sub,300,3600);
    const key=digest(JSON.stringify([b.mode,term.toLocaleLowerCase().replace(/\s+/g,' ')]));
    const previous=await get(prefix+key);
    const item={key,mode:b.mode,term,meaning:meaning||previous?.meaning||'',context:context||previous?.context||'',title:title||previous?.title||'',date:new Date().toISOString()};
    await db('wh_workspace','','POST',{id:prefix+key,data:item});return {saved:true,item};
  }
  async function progress(b,event){
    const actor=await auth.requireUser(event,['teacher','admin']);
    const admin=actor.role==='admin',offset=b.offset??0;
    if(!Number.isSafeInteger(offset)||offset<0||!['scanSolo','scanRoom','decision','battle'].includes(b.source))fail('Invalid progress page.');
    // Critical Strike and student-created tournaments are global activities with no teacher assignment.

    const prefix={scanSolo:'scan-progress-',scanRoom:'scan-player-',decision:'decision-attempt-',battle:'battle-room-'}[b.source];
    const fields={
      scanSolo:'id,userId:data->>userId,name:data->>name,levelId:data->>levelId,index:data->index,wrong:data->wrong,completed:data->completed,createdAt:data->createdAt,deadline:data->deadline,cursor:data->response->>cursor',
      scanRoom:'id,removedAt:data->removedAt,userId:data->>userId,name:data->>name,levelId:data->>levelId,index:data->index,wrong:data->wrong,completed:data->completed,createdAt:data->createdAt',
      decision:'id,roomId:data->>roomId,removedAt:data->removedAt,userId:data->>userId,actorRole:data->>actorRole,name:data->>name,gameId:data->>gameId,answers:data->answers,completed:data->completed,createdAt:data->>createdAt',
      battle:'id,room:data',
    }[b.source];
    const ownerFilter=b.source==='battle'&&!admin?'&data->>host=eq.'+encodeURIComponent(actor.sub):'';
    const rows=await db('wh_workspace','id=like.'+prefix+'*&select='+fields+ownerFilter+'&order=id&limit=100&offset='+offset);
    const attempts=[],metaCache=new Map();
    async function meta(key,fields){
      const cacheKey=key+'|'+fields;if(!metaCache.has(cacheKey))metaCache.set(cacheKey,getMeta(key,fields));return metaCache.get(cacheKey);
    }
    async function student(row){
      if(row.name)return row.name;
      if(!row.userId)return 'Guest';
      return (await names()).get(row.userId)?.name||'Unknown student';
    }
    for(const row of rows){
      if(b.source==='battle'){
        const room=row.room;
        if(!room?.startedAt||!room.map||!admin&&room.host!==actor.sub)continue;
        for(const p of room.players||[]){
          const total=room.map.count,done=range(p.index,total),wrong=Number(p.wrong)||0;
          attempts.push({id:row.id+':'+digest(String(p.id)).slice(0,16),mode:'battle',gameId:'battle:'+room.map.id,title:room.map.title,name:p.name||'Player',started:room.startedAt,total,done,correct:Math.max(0,done-wrong),wrong,status:done===total?'Completed':room.deadline&&Date.now()>=room.deadline?'Time expired':room.status==='finished'?'Ended':'In progress'});
        }continue;
      }
      if(b.source==='decision'){
        if(row.removedAt)continue;
        let room=null;if(row.roomId){if(!safeId(row.roomId))continue;room=await meta('decision-room-'+row.roomId,'owner:data->>owner,startedAt:data->startedAt,deadline:data->deadline,expiresAt:data->expiresAt,status:data->>status');if(!room||!room.startedAt||!admin&&room.owner!==actor.sub)continue;}else if(!admin)continue;
        const game=games.get(row.gameId);if(!game||['admin','teacher'].includes(row.actorRole)||!row.actorRole&&['admin','teacher'].includes((await names()).get(row.userId)?.role))continue;
        const answers=Array.isArray(row.answers)?row.answers:[],done=answers.length,correct=answers.filter(a=>a.correct===true).length;
        attempts.push({id:row.id,mode:'decision',gameId:'decision:'+game.id,title:game.title,name:await student(row),started:dateNumber(row.createdAt),total:game.questions.length,done,correct,wrong:done-correct,status:row.completed?'Completed':room?.deadline&&Date.now()>=room.deadline?'Time expired':room&&(room.status==='finished'||Date.now()>=room.expiresAt)?'Ended':'In progress'});
        continue;
      }
      let room=null,levelId=row.levelId,deadline=Number(row.deadline)||0,started=dateNumber(row.createdAt);
      if(b.source==='scanRoom'){
        if(row.removedAt)continue;
        const roomId=row.id.slice('scan-player-'.length,'scan-player-'.length+36);if(!safeId(roomId))continue;
        room=await meta('scan-room-'+roomId,'owner:data->>owner,levelId:data->>levelId,title:data->>title,count:data->count,startedAt:data->startedAt,deadline:data->deadline,expiresAt:data->expiresAt,status:data->>status');
        if(!room||!room.startedAt||!admin&&room.owner!==actor.sub)continue;
        levelId=room.levelId;deadline=room.deadline||0;started=room.startedAt;
      }else if(row.cursor){
        // Legacy cursors come from server-written records, not a client request.
        try{const saved=JSON.parse(Buffer.from(row.cursor.split('.')[0],'base64url').toString());if(row.id==='scan-progress-'+saved.run){levelId=levelId||saved.levelId;row.userId=row.userId||saved.user;deadline=deadline||saved.deadline||0;}}catch{}
      }
      if(!safeId(levelId))continue;
      const level=await meta('scan-level-'+levelId,'ownerId:data->>ownerId,title:data->>title,count:data->count');
      if(!room&&(!level||!admin&&level.ownerId!==actor.sub))continue;
      const total=Number(room?.count??level?.count)||0,done=range(row.index,total);
      const label=row.completed||total>0&&done===total?'Completed':deadline&&Date.now()>=deadline?'Time expired':room&&(room.status==='finished'||Date.now()>=room.expiresAt)?'Ended':'In progress';
      attempts.push({id:row.id,mode:'scan',gameId:'scan:'+levelId,title:room?.title||level?.title||'Scanning Zone',name:await student(row),started,total,done,correct:done,wrong:Number(row.wrong)||0,status:label});
    }
    return {attempts,next:rows.length===100?offset+100:null};
  }
  async function feedback(action,b,event){
    const user=await auth.requireUser(event,['admin']);
    const key='inbox-seen-'+digest(user.sub);
    if(action==='feedbackUnread'){
      const [latest,seen]=await Promise.all([db('wh_workspace','id=like.feedback-*&select=id,createdAt:data->>createdAt&order=data->>createdAt.desc,id.desc&limit=1'),get(key)]);
      const id=latest[0]?.id;return {unread:!!id&&id!==seen?.id};
    }
    if(action==='feedbackSeen'){
      if(typeof b.id!=='string'||!/^feedback-[0-9a-f]{64}-[0-9a-f-]{36}$/.test(b.id))fail('Invalid feedback.');
      const [row]=await db('wh_workspace','id=eq.'+b.id+'&select=id,createdAt:data->>createdAt');if(!row)fail('Feedback not found.',404);
      const seen=await get(key);
      if(!seen||String(row.createdAt)>String(seen.createdAt)||row.createdAt===seen.createdAt&&row.id>=seen.id)await db('wh_workspace','','POST',{id:key,data:{id:row.id,createdAt:row.createdAt}});
      return {saved:true};
    }
    fail('Unknown feedback action.',404);
  }
  return {vocabulary,progress,feedback};
};
