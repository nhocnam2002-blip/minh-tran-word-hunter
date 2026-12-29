'use strict';
const bank=require('./decision-bank.json');
const readingRules=require('./reading-rules.cjs');
const passages=require('./passage-store.cjs');
const {hashedKey}=require('./security.cjs');
const normalize=value=>readingRules.normalize(value).replace(/[‐‑–—]/g,'-');
const kinds=['exam','scan','decision','studio','escape'];
const uuid=/^[a-f0-9-]{36}$/i;
const roomKey=id=>'battle-room-'+id;
const mapKey=id=>'battle-map-'+id;
const playerAlias=(roomId,userId)=>hashedKey(roomId+':'+userId).slice(0,32);
const publicPlayer=(roomId,{id,name,team,index,score,wrong,finishedAt})=>({id:playerAlias(roomId,id),name,team,index,score,wrong,finishedAt});
const player=(id,name,team)=>({id,name,team,index:0,score:0,wrong:0});
function winnerFor(players){
  const [blue,red]=[1,2].map(team=>players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.score,0));
  return blue===red?0:blue>red?1:2;
}

function matchExp(kind,winner,team){
  if(!winner)return 0;
  return team===winner?(kind==='Friendly'?35:40):-15;
}

module.exports=function createBattlefield({db,auth,fail,id,gameCards,published,readingSample,consumeBudget,roomName,rankings,studentExp}){
  const nameOf=user=>String(user.displayName||String(user.email||'Teacher').split('@')[0]).slice(0,60);
  const actor=user=>user.sub||user.sid;
  async function eligibleName(user,name,queued){
    const progress=await studentExp(user.sub);
    if(progress.totalExp===0&&!user.demoStudent){
      if(queued)await db('rpc/wh_battle_cancel','','POST',{p_user:user.sub});
      fail('Earn EXP in a learning mode before joining Battlefield.',403);
    }
    return roomName(user,name,progress);
  }
  const get=async key=>(await db('wh_workspace','id=eq.'+encodeURIComponent(key)+'&select=data'))[0]?.data;
  const cache=new Map();
  async function getMap(roomId){
    let map=cache.get(roomId);
    if(!map){map=await get(mapKey(roomId));if(!map)fail('Battle map unavailable.',404);if(cache.size>=64)cache.delete(cache.keys().next().value);cache.set(roomId,map);}
    return map;
  }
  async function maps(){
    const exam=(await gameCards()).map(g=>({kind:'exam',id:g.id,title:g.title,count:g.count}));
    const scan=(await db('wh_workspace','id=like.scan-level-*&data->>published=eq.true&data->>deletedAt=is.null&or=(data->>studentLibrary.is.null,data->>studentLibrary.eq.true)&select=id,title:data->>title,count:data->count&limit=1000')).map(g=>({kind:'scan',id:g.id.slice(11),title:g.title,count:g.count}));
    const decision=bank.games.map(g=>({kind:'decision',id:g.id,title:g.title,count:g.questions.length}));
    const tests=[{id:readingSample.id,title:readingSample.title,count:readingSample.questions.length},...(await db('wh_workspace','id=like.reading-test-*&data->>published=eq.true&data->>deletedAt=is.null&select=testId:data->>id,title:data->>title,count:data->count&limit=1000')).map(g=>({id:g.testId,title:g.title,count:g.count}))];
    return [...exam,...scan,...decision,...tests.flatMap(g=>['studio','escape'].map(kind=>({...g,kind})))];
  }
  async function snapshot(kind,mapId){
    if(!kinds.includes(kind)||typeof mapId!=='string'||mapId.length>128)fail('Choose a valid map.');
    let map;
    if(kind==='exam'){
      const g=await published(mapId);if(!g.studentLibrary)fail('Map unavailable.',404);
      map={id:mapId,title:g.title,questions:g.questions.map(q=>({prompt:q.prompt,context:q.context,options:q.options.map(o=>({value:o.id,label:o.text})),answers:q.options.filter(o=>o.correct).map(o=>o.id),format:q.options.filter(o=>o.correct).length>1?'many':'choice',hint:q.hint||''}))};
    }else if(kind==='scan'){
      const g=uuid.test(mapId)?await passages.hydrate(db,await get('scan-level-'+mapId),'text',fail):null;
      if(!g||!g.published||g.deletedAt||g.studentLibrary===false)fail('Map unavailable.',404);
      map={id:mapId,title:g.title,passage:g.text,questions:g.targets.map(q=>({prompt:q.clue,format:'scan',start:q.start,end:q.end,quote:q.quote,meaning:q.meaningVi}))};
    }else if(kind==='decision'){
      const g=bank.games.find(g=>g.id===mapId);if(!g)fail('Map unavailable.',404);
      map={id:mapId,title:g.title,questions:g.questions.map(key=>{
        const q=bank.questions[key],options=q.type==='tfng'?['TRUE','FALSE','NOT GIVEN']:q.type==='ynng'?['YES','NO','NOT GIVEN']:[];
        return {prompt:q.question,context:q.evidence,original:q.original,format:options.length?'choice':'blanks',options:options.map(value=>({value,label:value})),answers:q.blanks.length?q.blanks:[[q.answer]],limit:q.limit};
      })};
    }else{
      if(!/^[a-zA-Z0-9_-]{1,100}$/.test(mapId))fail('Map unavailable.',404);
      const g=mapId===readingSample.id?readingSample:await passages.hydrate(db,await get('reading-test-'+mapId),'passage',fail);
      if(!g||!g.published||g.deletedAt)fail('Map unavailable.',404);
      map={id:mapId,title:g.title,passage:g.passage,questions:g.questions.map(q=>{
        const group=(g.questionGroups||[]).find(item=>item.id===q.groupId);
        const groups=group?[{id:group.id,options:group.options}]:[];
        return {prompt:q.prompt,context:group?.content||'',image:group?.image||'',format:q.type==='multiple-answers'?'many':readingRules.optionsFor(q,groups).length?'choice':'text',
          options:readingRules.optionsFor(q,groups),reading:q,groups,limit:q.limit,hint:q.hintSentence||q.hintParagraphs||''};
      })};
    }
    if(!map.questions.length)fail('Map has no questions.');
    return {...map,kind,count:map.questions.length};
  }
  const mapInfo=({id,title,kind,count})=>({id,title,kind,count});
  function questionView(map,index){
    const q=map.questions[index];if(!q)return null;
    const {prompt,context,original,format,options,image,limit}=q;
    return {prompt,context,original,format,options,image,limit,blankCount:format==='blanks'?q.answers.length:0};
  }
  function graded(map,q,value,previous=[]){
    if(q.format==='scan')return value?.start===q.start&&value?.end===q.end;
    const values=Array.isArray(value)?value:[value];
    if(!values.length||values.length>40||values.some(v=>typeof v!=='string'||v.length>2000))fail('Enter a valid answer.');
    if(q.reading){
      if(!readingRules.correct(q.reading,values.join(','),q.groups))return false;
      return !q.reading.pairGroup||!previous.some(item=>map.questions[item.index]?.reading?.pairGroup===q.reading.pairGroup&&item.correct&&normalize(item.value)===normalize(values.join(',')));
    }
    if(map.kind==='decision')return values.length===q.answers.length&&q.answers.every((answers,i)=>answers.some(a=>normalize(a)===normalize(values[i])));
    return q.answers.length===new Set(values).size&&q.answers.every(answer=>values.includes(answer));
  }
  function settle(room,now){
    if(room.status!=='active'||now<room.deadline&&!room.players.every(p=>p.finishedAt))return false;
    room.status='finished';room.finishedAt=now;room.winner=winnerFor(room.players);
    return true;
  }
  async function mutate(roomId,change){
    if(!uuid.test(roomId||''))fail('Room not found.',404);
    for(let attempt=0;attempt<8;attempt++){
      const previous=await get(roomKey(roomId));if(!previous)fail('Room not found.',404);
      const room=structuredClone(previous),result=await change(room);
      if(result===false)return previous;
      room.revision=id();
      const rows=await db('wh_workspace','id=eq.'+roomKey(roomId)+'&data->>revision=eq.'+previous.revision+'&select=id','PATCH',{data:room});
      if(rows.length)return room;
    }
    fail('Room is busy. Please try again.',409);
  }
  function view(room,map,user,includePassage=false){
    const me=room.players.find(p=>p.id===actor(user));
    const {removedPlayers, ...publicRoom}=room;
    return {room:{...publicRoom,host:playerAlias(room.id,room.host),players:room.players.map(player=>publicPlayer(room.id,player))},me:me?publicPlayer(room.id,me):null,actor:playerAlias(room.id,actor(user)),
      serverNow:Date.now(),expChange:me&&room.status==='finished'?matchExp(room.kind,room.winner,me.team):null,question:room.status==='active'&&Date.now()>=room.startedAt&&me&&!me.finishedAt?questionView(map,me.index):null,
      ...(includePassage?{passage:map.passage||''}:{})};
  }
  return async function battlefield(action,b,event){
    const user=await auth.requireUser(event,['student','teacher','admin']),uid=actor(user),name=nameOf(user),student=user.role==='student';
    if(action==='battleMaps')return {maps:await maps()};
    if(action==='battleRankings')return rankings(user);
    if(action==='battleMatch'){
      if(!student)fail('Tournament is available to students only.',403);
      const queued=await get('battle-queue-'+uid);
      if(queued?.roomId){const room=await get(roomKey(queued.roomId));if(room?.status==='active'&&room.deadline>Date.now())return {roomId:room.id};if(room?.status==='active')await mutate(room.id,record=>settle(record,Date.now()));}
      const entrant=await eligibleName(user,name,queued);
      // Only snapshot a randomly chosen map when another student is waiting.
      const waiting=await db('wh_workspace','id=like.battle-queue-*&id=neq.battle-queue-'+uid+'&data->>roomId=is.null&data->>expiresAt=gt.'+Date.now()+'&select=id&limit=1');
      const choices=waiting.length?await maps():[];
      const selected=choices.length?choices[Math.floor(Math.random()*choices.length)]:null;
      if(selected)await consumeBudget('battle-ranked:'+uid,30,3600);
      const map=selected?await snapshot(selected.kind,selected.id):null;
      return db('rpc/wh_battle_match','','POST',{p_user:uid,p_name:entrant,p_map:map,p_room_id:id(),p_now:Date.now()});
    }
    if(action==='battleCancel'){await db('rpc/wh_battle_cancel','','POST',{p_user:uid});return {ok:true};}
    if(action==='battleCreate'){
      await consumeBudget('battle-create:'+uid,30,3600);
      if(!['duel','team'].includes(b.mode))fail('Choose Duel or Team.');
      const map=await snapshot(b.kind,b.mapId),roomId=id(),minutes=Number(b.minutes);
      if(!Number.isInteger(minutes)||minutes<1||minutes>60)fail('Choose 1–60 minutes.');
      const entrant=student?await eligibleName(user,name):name;
      const room={id:roomId,code:roomId.slice(0,8).toUpperCase(),kind:'Friendly',mode:b.mode,status:'waiting',host:uid,helps:b.helps===true,map:mapInfo(map),minutes,createdAt:Date.now(),expiresAt:Date.now()+6*3600000,revision:id(),players:student?[player(uid,entrant,1)]:[]};
      await db('wh_workspace','select=id','POST',[{id:roomKey(roomId),data:room},{id:mapKey(roomId),data:map}],true);
      return {roomId};
    }
    if(action==='battleFind'){
      await consumeBudget('battle-find:'+uid,30,300);
      const code=String(b.code||'').trim().toUpperCase();
      if(!/^[A-F0-9]{8}$/.test(code))fail('Enter a valid 8-character room code.');
      const rows=await db('wh_workspace','id=like.battle-room-*&data->>code=eq.'+code+'&data->>kind=eq.Friendly&data->>status=eq.waiting&data->>expiresAt=gt.'+Date.now()+'&select=id&limit=1');
      if(!rows.length)fail('Room not found.',404);
      return {roomId:rows[0].id.slice(12)};
    }
    const roomId=b.roomId;
    if(!uuid.test(roomId||''))fail('Room not found.',404);
    const map=await getMap(roomId);
    let joinName=name;
    if(action==='battleJoin'&&student){
      const current=await get(roomKey(roomId));
      if(current&&['waiting','active'].includes(current.status)&&current.host!==uid&&!current.players.some(p=>p.id===uid))joinName=await eligibleName(user,name);
    }
    let feedback;
    const room=await mutate(roomId,room=>{
      const me=room.players.find(p=>p.id===uid),host=room.host===uid,now=Date.now();
      if(room.removedPlayers?.includes(uid))fail('You were removed from the room.',403);
      if(action==='battleJoin'){
        if(me||host)return false;
        settle(room,now);
        if(now>=(room.expiresAt||room.createdAt+6*3600000))fail('Room expired.',409);
        if(!student||room.kind!=='Friendly'||!['waiting','active'].includes(room.status))fail('This room is not open to join.',403);
        if(room.players.length>=(room.mode==='duel'?2:40))fail('Room is full.',409);
        const a=room.players.filter(p=>p.team===1).length,b=room.players.length-a;
        room.players.push(player(uid,joinName,a<=b?1:2));return;
      }
      if(!me&&!host)fail('Join this battle first.',403);
      if(action==='battleRemoveStudent'){
        if(student||!host||room.kind!=='Friendly')fail('Only the teacher hosting this room can remove students.',403);
        if(!['waiting','active'].includes(room.status)||now>=(room.expiresAt||room.createdAt+6*3600000)||room.status==='active'&&now>=room.deadline)fail('Room has ended.',409);
        const target=room.players.find(p=>playerAlias(room.id,p.id)===b.playerId&&p.id!==room.host);
        if(!target)fail('Student not found.',404);
        room.removedPlayers=[...(room.removedPlayers||[]),target.id];
        room.players=room.players.filter(p=>p.id!==target.id);
        if(room.status==='active'){
          if(![1,2].every(team=>room.players.some(p=>p.team===team))){
            room.status='finished';room.finishedAt=now;room.winner=0;
          }else settle(room,now);
        }
        return;
      }
      if(settle(room,now))return;
      if(action==='battleState')return false;
      if(['battleTeam','battleRandom','battleStart'].includes(action)){
        if(!host||room.kind!=='Friendly'||room.status!=='waiting')fail('Only the host can manage the lobby.',403);
        if(action==='battleTeam'){
          const target=room.players.find(p=>playerAlias(room.id,p.id)===b.playerId);
          if(!target||![1,2].includes(b.team))fail('Invalid team.');
          target.team=b.team;
        }else if(action==='battleRandom'){
          const shuffled=[...room.players];
          for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
          shuffled.forEach((p,i)=>p.team=i%2+1);
        }else{
          if(!room.players.some(p=>p.team===1)||!room.players.some(p=>p.team===2)||room.mode==='duel'&&room.players.length!==2)fail('Both teams need players.');
          room.status='active';room.startedAt=now+5000;room.deadline=room.startedAt+room.minutes*60000;
        }
        return;
      }
      if(action==='battleAnswer'&&me?.lastRequest===b.request){feedback=me.lastFeedback;return false;}
      if(!me||room.status!=='active'||now<room.startedAt||me.finishedAt)fail('Battle is not active.',409);
      const q=map.questions[me.index];
      if(action==='battleHint'){
        if(!room.helps)fail('Tools are disabled.',403);
        if(me.hintIndex===me.index){feedback={hint:q.hint||q.context||'Read the passage carefully.',range:q.format==='scan'?{start:q.start,end:q.end}:null};return false;}
        me.hintIndex=me.index;feedback={hint:q.hint||q.context||'Read the passage carefully.',range:q.format==='scan'?{start:q.start,end:q.end}:null};return;
      }
      if(action!=='battleAnswer')fail('Unknown action.',404);
      if(typeof b.request!=='string'||!uuid.test(b.request))fail('Invalid answer.');
      if(me.lastRequest===b.request){feedback=me.lastFeedback;return false;}
      if(b.index!==me.index||!q)fail('Question changed. Refresh.',409);
      const correct=graded(map,q,b.value,me.answers||[]),elapsed=now-(me.lastAt||room.startedAt);
      const points=correct?100+(me.hintIndex===me.index?0:Math.max(0,50-Math.floor(elapsed/200))):0;
      me.answers=[...(me.answers||[]),{index:me.index,correct,points,value:b.value}];
      me.score+=points;me.wrong+=Number(!correct);me.index++;me.lastAt=now;
      feedback={correct,points};me.lastRequest=b.request;me.lastFeedback=feedback;
      if(me.index===map.count)me.finishedAt=now;
      settle(room,now);
    });
    return {...view(room,map,user,action==='battleJoin'||b.includePassage===true),feedback};
  };
};

module.exports.winnerFor=winnerFor;
module.exports.matchExp=matchExp;
