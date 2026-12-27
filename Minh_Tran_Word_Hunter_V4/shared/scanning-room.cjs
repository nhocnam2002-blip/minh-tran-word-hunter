'use strict';
const {sentenceHintLimit,answerHintLimit,sentenceRange,answerRange,revealedTarget,timedOut,matchesSelection}=require('./scanning-rules.cjs');
const {clientIp}=require('./security.cjs');

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const roomPrefix='scan-room-';
const playerPrefix=roomId=>'scan-player-'+roomId+'-';
const roomDuration=6*3_600_000;

module.exports=function scanningRooms({db,auth,fail,id,sign,eq,rowById,useHint,hintRange,defaultHintLimit,consumeBudget,roomName=async (_,name)=>name}){
  async function getRoom(roomId){
    if(typeof roomId!=='string'||!uuid.test(roomId))fail('Không tìm thấy phòng.',404);
    const [row]=await db('wh_workspace','id=eq.'+roomPrefix+roomId+'&select=data');
    if(!row?.data)fail('Không tìm thấy phòng.',404);
    return row.data;
  }
  const status=room=>Date.now()>=room.expiresAt||timedOut(room.deadline)?'finished':room.status;
  const summary=room=>({title:room.title,count:room.count,status:status(room),deadline:room.deadline||0,serverNow:Date.now(),minutes:room.timeLimitMin||0,note:room.note||''});
  const tokenFor=(roomId,playerId)=>playerId+'.'+sign('scan-player:'+roomId+':'+playerId);
  async function participant(roomId,token){
    if(typeof token!=='string'||token.length>100)fail('Vui lòng tham gia phòng trước.',401);
    const [playerId,signature,extra]=token.split('.');
    if(!uuid.test(playerId)||!signature||extra!==undefined||!eq(signature,sign('scan-player:'+roomId+':'+playerId)))fail('Lượt chơi không hợp lệ.',403);
    const key=playerPrefix(roomId)+playerId;
    const [row]=await db('wh_workspace','id=eq.'+key+'&select=data');
    if(!row?.data)fail('Không tìm thấy lượt chơi.',404);
    if(row.data.removedAt)fail('Bạn đã bị loại khỏi phòng.',403);
    return {key,playerId,player:row.data};
  }
  async function levelFor(room){
    const level=await rowById(room.levelId,false,true);
    if((level.playRevision||level.revision)!==room.levelRevision)fail('Bài đã thay đổi. Giáo viên cần mở phòng mới.',409);
    return level;
  }
  const scores=player=>({name:player.roomName||player.name,done:player.index,wrong:player.wrong,
    accuracy:player.index+player.wrong?Math.round(100*player.index/(player.index+player.wrong)):0,
    score:player.score,seconds:player.seconds});
  async function board(roomId){
    const results=[];
    const columns='id,name:data->>name,roomName:data->>roomName,index:data->index,wrong:data->wrong,score:data->score,seconds:data->seconds,removed:data->removedAt';
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.'+playerPrefix(roomId)+'*&select='+columns+'&order=id&limit=200&offset='+offset);
      results.push(...rows.filter(row=>!row.removed).map(row=>({id:row.id,...scores(row)})));
      if(rows.length<200)break;
    }
    return results.sort((a,b)=>b.score-a.score||b.done-a.done||b.accuracy-a.accuracy||a.seconds-b.seconds||a.id.localeCompare(b.id));
  }

  return async function handleRoom(action,b,event){
    if(action==='scanRoomCreate'){
      const user=await auth.requireUser(event,['teacher','admin']);
      const level=await rowById(b.id,false);
      const roomId=id();
      const data={owner:user.sub,levelId:b.id,levelRevision:level.playRevision||level.revision,title:level.title,
        count:level.count,status:'waiting',revision:id(),startedAt:0,timeLimitMin:level.timeLimitMin||0,expiresAt:Date.now()+roomDuration};
      await db('wh_workspace','','POST',{id:roomPrefix+roomId,data},true);
      return {id:roomId};
    }
    const room=await getRoom(b.room);
    if(action==='scanRoomInfo')return {room:summary(room)};
    if(['scanRoomBoard','scanRoomStart','scanRoomEnd','scanRoomTime','scanRoomRemove','scanRoomNote'].includes(action)){
      const host=await auth.requireUser(event,['teacher','admin']);
      if(room.owner!==host.sub&&host.role!=='admin')fail('Bạn không quản lý phòng này.',403);
      if(action==='scanRoomBoard'){
        return {room:summary(room),board:await board(b.room)};
      }
      if(status(room)==='finished')fail('Phòng đã kết thúc.',409);
      if(action==='scanRoomRemove'){
        if(typeof b.player!=='string'||!b.player.startsWith(playerPrefix(b.room))||!uuid.test(b.player.slice(playerPrefix(b.room).length)))fail('Không tìm thấy học sinh.',404);
        const [row]=await db('wh_workspace','id=eq.'+b.player+'&select=data');
        if(!row?.data||row.data.removedAt)fail('Không tìm thấy học sinh.',404);
        const removed=await db('wh_workspace','id=eq.'+b.player+'&data->>revision=eq.'+row.data.revision,'PATCH',{data:{...row.data,revision:id(),removedAt:Date.now()}});
        if(!removed.length)fail('Trạng thái học sinh đã thay đổi. Thử lại.',409);
        return {ok:true};
      }
      const startedAt=Date.now();
      let next={...room,revision:id()};
      if(action==='scanRoomStart'){
        if(room.status!=='waiting')fail('Phòng đã bắt đầu.',409);
        await levelFor(room);
        next={...next,status:'active',startedAt,deadline:room.timeLimitMin?startedAt+room.timeLimitMin*60_000:0};
      }else if(action==='scanRoomEnd')next.status='finished';
      else if(action==='scanRoomTime'){
        if(!Number.isInteger(b.minutes)||b.minutes<0||b.minutes>180)fail('Nhập thời gian từ 0–180 phút.');
        next.timeLimitMin=b.minutes;if(room.status==='active')next.deadline=b.minutes?Date.now()+b.minutes*60_000:0;
      }else if(action==='scanRoomNote'){
        if(typeof b.note!=='string'||b.note.length>500)fail('Ghi chú quá dài.');
        next.note=b.note.trim();
      }
      const condition=room.revision?'&data->>revision=eq.'+room.revision:'&data->>status=eq.'+room.status;
      const rows=await db('wh_workspace','id=eq.'+roomPrefix+b.room+condition,'PATCH',{data:next});
      if(!rows.length)fail('Trạng thái phòng đã thay đổi.',409);
      return {room:summary(next)};
    }
    if(action==='scanRoomJoin'){
      const authorization=event.headers?.authorization||event.headers?.Authorization||event.headers?.['x-reasy-session']||event.headers?.['X-Reasy-Session'];
      const user=authorization?await auth.requireUser(event,['teacher','admin','student']):null;
      const name=user?.role==='student'?String(user.displayName||String(user.email||'Student').split('@')[0]).slice(0,60):typeof b.name==='string'?b.name.trim().slice(0,60):'';
      if(!name)fail('Vui lòng nhập tên để vào phòng.');
      if(user?.role==='student'){
        const existing=await db('wh_workspace','id=like.'+playerPrefix(b.room)+'*&data->>userId=eq.'+encodeURIComponent(user.sub)+'&select=id,data&limit=1');
        if(existing.length){
          if(existing[0].data.removedAt)fail('Bạn đã bị loại khỏi phòng.',403);
          return {token:tokenFor(b.room,existing[0].id.slice(playerPrefix(b.room).length))};
        }
      }
      if(status(room)!=='waiting')fail('Phòng đã bắt đầu hoặc kết thúc.',409);
      await consumeBudget('scan-join:'+b.room+':'+clientIp(event),600,300);
      await consumeBudget('scan-room-capacity:'+b.room,250,21600);
      await levelFor(room);
      const playerId=id();
      const data={name,createdAt:Date.now(),revision:id(),index:0,correct:[],wrong:0,wrongAtStep:0,score:0,seconds:0,lastCorrectAt:0,
        ...(user?.role==='student'?{userId:user.sub,levelId:room.levelId,completed:false,roomName:await roomName(user,name)}:{})};
      await db('wh_workspace','','POST',{id:playerPrefix(b.room)+playerId,data},true);
      return {token:tokenFor(b.room,playerId)};
    }
    const {key,playerId,player}=await participant(b.room,b.token);
    if(action==='scanRoomPulse')return {room:summary(room)};
    if(action==='scanRoomState'){
      if(status(room)==='waiting')return {room:summary(room)};
      const level=await levelFor(room);
      const {title,book,test,passage,pdfPage,text,targets}=level;
      const hintLimit=level.hintLimit??defaultHintLimit;
      const [row]=await db('wh_workspace','id=eq.scan-hints-'+playerId+'&select=data');
      const used=row?.data.used??[];
      const sentences=row?.data.sentences??[];
      const answers=row?.data.answers??[];
      return {
        room:summary(room),
        level:{title,book,test,passage,pdfPage,text,hintLimit,targets:targets.map(({kind,clue})=>({kind,clue}))},
        completed:player.correct,remaining:hintLimit-used.length,wrong:player.wrong,
        hint:targets[player.index]&&used.includes(player.index)?hintRange(text,targets[player.index]):null,
        sentenceRemaining:sentenceHintLimit-sentences.length,
        sentenceHint:targets[player.index]&&sentences.includes(player.index)?sentenceRange(text,targets[player.index]):null,
        answerRemaining:answerHintLimit-answers.length,
        answerHint:targets[player.index]&&answers.includes(player.index)?answerRange(text,targets[player.index]):null,
      };
    }
    if(action==='scanRoomRank'){
      const list=await board(b.room);
      const rank=list.findIndex(item=>item.id===key);
      return {room:summary(room),...scores(player),rank:rank<0?null:rank+1,total:list.length};
    }
    if(status(room)!=='active')fail('Phòng đang chờ hoặc đã kết thúc.',409);
    const level=await levelFor(room);
    const target=level.targets[player.index];
    if(action==='scanRoomAnswer'&&typeof b.request==='string'&&b.request===player.lastRequest)return player.lastResponse;
    if(!target||b.index!==player.index)fail('Câu hỏi đã thay đổi. Hãy mở lại lượt chơi.',409);
    if(action==='scanRoomHint'){
      const kind=b.kind==='answer'?'answer':b.kind==='sentence'?'sentence':'paragraph';
      const remaining=await useHint(playerId,player.index,kind==='answer'?answerHintLimit:kind==='sentence'?sentenceHintLimit:level.hintLimit??defaultHintLimit,kind);
      return {range:(kind==='answer'?answerRange:kind==='sentence'?sentenceRange:hintRange)(level.text,target),remaining};
    }
    if(action==='scanRoomAnswer'){
      if(typeof b.request!=='string'||!uuid.test(b.request))fail('Lượt trả lời không hợp lệ.');
      const {start,end}=b;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>level.text.length)fail('Chọn một vùng hợp lệ trong bài đọc.');
      const correct=matchesSelection(level.text,target,start,end);
      const now=Date.now();
      const response={correct,index:player.index,completed:correct&&player.index+1===room.count,wrong:player.wrong+Number(!correct),...(correct?revealedTarget(target,player.index):{})};
      const next={...player,revision:id(),lastRequest:b.request,lastResponse:response,
        seconds:Math.max(0,Math.floor((now-room.startedAt)/1000))};
      if(correct){
        const delay=now-(player.lastCorrectAt||room.startedAt);
        const bonus=player.wrongAtStep?0:Math.max(0,60-Math.floor(delay/250));
        next.score+=100+bonus;
        next.index++;
        if(next.userId&&next.index===room.count){next.completed=true;next.completedAt=now;}
        next.correct=[...player.correct,revealedTarget(target,player.index)];
        next.wrongAtStep=0;
        next.lastCorrectAt=now;
      }else{
        next.wrong++;
        next.wrongAtStep++;
      }
      const updated=await db('wh_workspace','id=eq.'+key+'&data->>revision=eq.'+player.revision,'PATCH',{data:next});
      if(!updated.length)fail('Đang xử lý câu trả lời. Bạn thử lại nhé.',409);
      return response;
    }
    fail('Unknown action.',404);
  };
};

