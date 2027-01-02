'use strict';

const DAY=86400000,MINUTE=60000;
const intervals=[1,3,7,14,30,60,120];
const ratings=['again','hard','good','easy'];
const cardMode=(kind,mode)=>kind==='question'?(mode==='decoder'?'decoder':'exam'):mode;
function nextSchedule(previous,rating,now){
  const level=Math.max(0,Math.min(intervals.length,Number(previous?.level)||0));
  let nextLevel=level,delay;
  if(rating==='again'){nextLevel=0;delay=10*MINUTE;}
  else if(rating==='hard'){nextLevel=Math.max(0,level-1);delay=Math.max(.5,Math.floor((intervals[Math.max(0,level-1)]||1)/2))*DAY;}
  else{
    nextLevel=Math.min(intervals.length,level+(rating==='easy'?2:1));
    delay=intervals[nextLevel-1]*DAY;
  }
  return {level:nextLevel,dueAt:now+delay,lastReviewedAt:now,lastRating:rating,version:(previous?.version||0)+1};
}
module.exports=function create({db,auth,fail,hash,consumeBudget,clock=Date.now}){
  const get=async id=>(await db('wh_workspace','id=eq.'+id+'&select=data'))[0]?.data;
  const readAll=async(prefix,select)=>{
    const list=[];
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.'+prefix+'*&select='+select+'&order=id&limit=200&offset='+offset);
      list.push(...rows);if(rows.length<200)return list;
    }
  };
  return async function run(action,b,event){
    const user=await auth.requireUser(event,['student']),owner=hash(user.sub).toString('hex');
    const source={question:'star-'+owner+'-',vocab:'vocab-'+owner+'-'},prefix='srs-'+owner+'-';
    const now=clock();
    if(action==='starredReviewList'){
      const [questions,words,schedules]=await Promise.all([
        readAll(source.question,'id,mode:data->>mode'),readAll(source.vocab,'id,mode:data->>mode'),
        readAll(prefix,'id,data')
      ]);
      const lookup=new Map(schedules.map(r=>[r.id,r.data]));
      const items=[];
      for(const [kind,rows] of [['question',questions],['vocab',words]]){
        for(const row of rows){
          const key=row.id.slice(source[kind].length);
          if(!/^[a-f0-9]{64}$/.test(key))continue;
          const schedule=lookup.get(prefix+kind+'-'+key);
          items.push({kind,key,mode:cardMode(kind,row.mode),dueAt:schedule?.dueAt||0,version:schedule?.version||0,level:schedule?.level||0});
        }
      }
      return {items,serverNow:now};
    }
    if(!Object.hasOwn(source,b.kind)||typeof b.key!=='string'||!/^[a-f0-9]{64}$/.test(b.key))fail('Invalid review card.');
    const item=await get(source[b.kind]+b.key);
    if(!item)fail('This card is no longer saved.',404);
    if(action==='starredReviewCard')return {item};
    if(action!=='starredReviewRate'||!ratings.includes(b.rating)||!Number.isSafeInteger(b.version)||b.version<0)fail('Invalid review rating.');
    const scheduleId=prefix+b.kind+'-'+b.key,previous=await get(scheduleId);
    if((previous?.version||0)!==b.version||previous?.dueAt>now)fail('This card has already been reviewed. Refresh your review list.',409);
    await consumeBudget('starred-review:'+user.sub,400,3600);
    const schedule=nextSchedule(previous,b.rating,now);
    const written=previous
      ?await db('wh_workspace','id=eq.'+scheduleId+'&data->>version=eq.'+b.version,'PATCH',{data:schedule})
      :await db('wh_workspace','','POST',{id:scheduleId,data:schedule},true);
    if(!written.length)fail('This card has already been reviewed. Refresh your review list.',409);
    return {kind:b.kind,key:b.key,mode:cardMode(b.kind,item.mode),...schedule,serverNow:now};
  };
};
module.exports.nextSchedule=nextSchedule;
