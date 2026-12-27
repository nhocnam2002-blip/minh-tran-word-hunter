'use strict';
const crypto=require('node:crypto');
const bank=require('./decision-bank.json');
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim();
const publicItem=q=>({id:q.id,type:q.type,source:q.source,question:q.question,evidence:q.evidence,limit:q.limit,original:q.original,blankCount:q.blanks.length});
const gamesById=new Map(bank.games.map(game=>[game.id,game]));
const attemptKey=id=>'decision-attempt-'+id;
const uuid=/^[a-f0-9-]{36}$/i;

module.exports=function createDecision({db,auth,fail,id,consumeBudget=async()=>{},roomName=async (_,name)=>name}){
  const item=(game,index)=>bank.questions[game.questions[index]];
  const gameInfo=game=>({id:game.id,type:game.type,title:game.title,count:game.questions.length});
  const summary=attempt=>({id:attempt.id,gameId:attempt.gameId,answered:attempt.answers.length,score:attempt.answers.filter(answer=>answer.correct).length,completed:attempt.completed});
  const review=(q,answer)=>({source:q.source,question:q.question,evidence:q.evidence,answer:q.answer,chosen:answer.values,correct:answer.correct,...q.study});
  const roomKey=room=>'decision-room-'+room;
  const roomStatus=room=>room.status==='finished'||Date.now()>=room.expiresAt||room.deadline&&Date.now()>=room.deadline?'finished':room.status;
  const roomSummary=room=>({id:room.id,title:room.title,count:room.count,status:roomStatus(room),deadline:room.deadline||0,serverNow:Date.now(),minutes:room.minutes,note:room.note||''});
  async function getRoom(roomId){
    if(typeof roomId!=='string'||!uuid.test(roomId))fail('Room not found.',404);
    const [row]=await db('wh_workspace','id=eq.'+roomKey(roomId)+'&select=data');
    if(!row?.data)fail('Room not found.',404);
    return row.data;
  }
  function minutes(value){if(!Number.isInteger(value)||value<0||value>180)fail('Enter 0–180 minutes (0 = unlimited).');return value;}
  const playerId=(room,user)=>{const h=crypto.createHash('sha256').update(room+':'+user).digest('hex').slice(0,32);return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);};
  async function roomPlayer(room,user){
    const [row]=await db('wh_workspace','id=eq.'+attemptKey(playerId(room.id,user.sub))+'&select=data');
    if(row?.data?.removedAt)fail('You were removed from the room.',403);
    return row?.data;
  }
  function playerState(room,attempt){
    const game=gamesById.get(room.gameId),status=roomStatus(room);
    return {room:roomSummary(room),game:gameInfo(game),attempt:summary(attempt),...(status==='waiting'?{}:status==='finished'||attempt.completed?{review:attempt.answers.map((answer,i)=>review(item(game,i),answer))}:{question:publicItem(item(game,attempt.answers.length))})};
  }
  async function hostRoom(action,b,user,room){
    if(!['teacher','admin'].includes(user.role)||room.owner!==user.sub&&user.role!=='admin')fail('You do not manage this room.',403);
    const game=gamesById.get(room.gameId);
    if(action==='decisionRoomBoard'){
      const list=await db('wh_workspace','id=like.decision-attempt-*&data->>roomId=eq.'+room.id+'&select=data&order=id&limit=250');
      const board=list.map(r=>r.data).filter(p=>!p.removedAt).map(p=>({id:p.id,name:p.roomName||p.name,answered:p.answers.length,score:p.answers.filter(a=>a.correct).length,completed:p.completed,answers:p.answers.map(a=>a.correct)}));
      return {room:roomSummary(room),board:board.sort((a,b)=>b.score-a.score||b.answered-a.answered||a.name.localeCompare(b.name))};
    }
    if(['decisionRoomDetail','decisionRoomRemove'].includes(action)){
      if(typeof b.player!=='string'||!uuid.test(b.player))fail('Student not found.',404);
      const [row]=await db('wh_workspace','id=eq.'+attemptKey(b.player)+'&select=data');
      const p=row?.data;if(!p||p.roomId!==room.id||p.removedAt)fail('Student not found.',404);
      if(action==='decisionRoomDetail')return {name:p.roomName||p.name,questions:game.questions.map((_,i)=>({number:i+1,question:item(game,i).question,chosen:p.answers[i]?.values??[],correct:p.answers[i]?.correct??null}))};
      if(roomStatus(room)==='finished')fail('Room has ended.',409);
      const updated=await db('wh_workspace','id=eq.'+attemptKey(p.id)+'&data->>revision=eq.'+p.revision,'PATCH',{data:{...p,removedAt:Date.now(),revision:id()}});if(!updated.length)fail('Student changed. Retry.',409);
      return {ok:true};
    }
    if(roomStatus(room)==='finished')fail('Room has ended.',409);
    let next={...room,revision:id()};
    if(action==='decisionRoomStart'){
      if(room.status!=='waiting')fail('Room already started.',409);
      next={...next,status:'active',startedAt:Date.now(),deadline:room.minutes?Date.now()+room.minutes*60000:0};
    }else if(action==='decisionRoomEnd')next.status='finished';
    else if(action==='decisionRoomTime'){next.minutes=minutes(b.minutes);if(room.status==='active')next.deadline=next.minutes?Date.now()+next.minutes*60000:0;}
    else if(action==='decisionRoomNote'){if(typeof b.note!=='string'||b.note.length>500)fail('Note is too long.');next.note=b.note.trim();}
    else fail('Unknown action.',404);
    const rows=await db('wh_workspace','id=eq.'+roomKey(room.id)+'&data->>revision=eq.'+room.revision,'PATCH',{data:next});if(!rows.length)fail('Room changed. Retry.',409);
    return {room:roomSummary(next)};
  }
  async function roomAction(action,b,user){
    if(action==='decisionRoomCreate'){
      if(!['teacher','admin'].includes(user.role))fail('Teacher access required.',403);
      const game=gamesById.get(b.gameId);if(!game)fail('Activity not found.',404);
      const room={id:id(),owner:user.sub,gameId:game.id,title:game.title,count:game.questions.length,status:'waiting',minutes:minutes(b.minutes??20),expiresAt:Date.now()+6*3600000,revision:id(),note:''};
      await db('wh_workspace','','POST',{id:roomKey(room.id),data:room},true);return {id:room.id};
    }
    const room=await getRoom(b.room);
    if(action==='decisionRoomInfo')return {room:roomSummary(room)};
    if(action==='decisionRoomJoin'){
      if(user.role!=='student')fail('Sign in as a student to join.',403);
      let attempt=await roomPlayer(room,user);
      if(!attempt){
        if(roomStatus(room)!=='waiting')fail('Room has already started or ended.',409);
        await consumeBudget('decision-room-capacity:'+room.id,250,21600);
        attempt={id:playerId(room.id,user.sub),userId:user.sub,name:String(user.displayName||String(user.email||'Student').split('@')[0]).slice(0,100),actorRole:user.role,roomId:room.id,gameId:room.gameId,answers:[],completed:false,revision:id(),createdAt:new Date().toISOString()};
        attempt.roomName=await roomName(user,attempt.name);
        await db('wh_workspace','','POST',{id:attemptKey(attempt.id),data:attempt},true);
        attempt=await roomPlayer(room,user);
      }
      return playerState(room,attempt);
    }
    if(action==='decisionRoomPulse'){
      const p=await roomPlayer(room,user);if(!p)fail('Join the room first.',403);
      return {room:roomSummary(room)};
    }
    return hostRoom(action,b,user,room);
  }
  async function ownAttempt(b,user){
    if(typeof b.attemptId!=='string'||!uuid.test(b.attemptId))fail('Invalid attempt.');
    const [row]=await db('wh_workspace','id=eq.'+attemptKey(b.attemptId)+'&select=data');
    if(!row?.data||row.data.userId!==user.sub)fail('Attempt not found.',404);
    if(row.data.removedAt)fail('You were removed from the room.',403);
    return row.data;
  }
  return async function decision(action,b,event,classContext){
    const user=await auth.requireUser(event,['student','teacher','admin']);
    if(action.startsWith('decisionRoom'))return roomAction(action,b,user);
    if(action==='decisionList'){
      const completed=new Set();
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.decision-attempt-*&data->>userId=eq.'+encodeURIComponent(user.sub)+'&data->>completed=eq.true&select=gameId:data->>gameId&order=id&limit=200&offset='+offset);
        rows.forEach(row=>completed.add(row.gameId));if(rows.length<200)break;
      }
      return {types:bank.types,games:bank.games.map(g=>({...gameInfo(g),completed:completed.has(g.id)}))};
    }
    if(action==='decisionStart'){
      const game=gamesById.get(b.gameId);if(!game)fail('Activity not found.',404);
      const attempt={id:classContext?.id||id(),userId:user.sub,name:String(user.displayName||String(user.email||'').split('@')[0]).slice(0,100),actorRole:user.role,gameId:game.id,answers:[],completed:false,revision:id(),createdAt:new Date().toISOString()};
      await db('wh_workspace','','POST',{id:attemptKey(attempt.id),data:attempt},true);
      return {attempt:summary(attempt),game:gameInfo(game),question:publicItem(item(game,0))};
    }
    if(!['decisionAnswer','decisionState'].includes(action))fail('Unknown action.',404);
    const attempt=await ownAttempt(b,user),game=gamesById.get(attempt.gameId),index=attempt.answers.length;
    if(attempt.roomId){const room=await getRoom(attempt.roomId);if(action==='decisionState')return playerState(room,attempt);if(roomStatus(room)!=='active')fail('Room is waiting or has ended.',409);}
    if(action==='decisionState')return {attempt:summary(attempt),game:gameInfo(game),...(attempt.completed?{review:attempt.answers.map((answer,i)=>review(item(game,i),answer))}:{question:publicItem(item(game,index))})};
    if(!Number.isInteger(b.index)||b.index<0||b.index>=game.questions.length)fail('Invalid question.');
    if(b.index<index)return {attempt:summary(attempt),review:review(item(game,b.index),attempt.answers[b.index])};
    if(attempt.completed||b.index!==index)fail('Question changed. Reload and try again.',409);
    const q=item(game,index),count=q.blanks.length||1;
    if(!Array.isArray(b.values)||b.values.length!==count||b.values.some(value=>typeof value!=='string'||value.length>100||!value.trim()))fail('Enter an answer for each blank.');
    const values=b.values.map(value=>value.trim());
    const correct=q.blanks.length?q.blanks.every((options,i)=>options.some(option=>normalize(option)===normalize(values[i]))):normalize(q.answer)===normalize(values[0]);
    const answer={values,correct};
    const next={...attempt,revision:id(),answers:[...attempt.answers,answer],completed:index+1===game.questions.length,...(index+1===game.questions.length?{completedAt:Date.now()}: {})};
    const rows=await db('wh_workspace','id=eq.'+attemptKey(attempt.id)+'&data->>revision=eq.'+attempt.revision,'PATCH',{data:next});
    if(!rows.length)fail('Answer already processed. Please retry.',409);
    return {attempt:summary(next),review:review(q,answer)};
  };
};
