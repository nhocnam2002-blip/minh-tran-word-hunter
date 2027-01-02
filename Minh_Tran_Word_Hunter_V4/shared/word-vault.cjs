'use strict';

const {draw,shuffle}=require('./word-deck.cjs');
const levels=require('./word-vault.json');
const duration=300000;
const ids=levels.map((_,i)=>i+1);
const recordCount=300;
const validId=id=>typeof id==='string'&&/^\d{3}$/.test(id)&&+id>=1&&+id<=recordCount;

function deal(level,entry){
  const selected=draw(level.map(g=>g.id),20/level[0].words.length,entry);
  const deck=shuffle(level.filter(g=>selected.includes(g.id)).flatMap(({id,words})=>words.map(word=>({id,word}))));
  return {deck,matched:[],selected:[],errors:{},remaining:duration,since:null,paused:null};
}
const remaining=(run,now)=>Math.max(0,run.remaining-(run.since===null?0:Math.max(0,now-run.since)));
const reveal=run=>run.selected.map(index=>({index,word:run.deck[index].word}));

function finish(state,mission,now,won){
  const entry=state.entries[mission],run=entry.run;
  const used=duration-remaining(run,now);
  const errors=Object.entries(run.errors).sort((a,b)=>b[1]-a[1]);
  entry.last={won,used,opened:run.matched.length,matched:run.matched,errors};
  if(won){
    entry.best=Math.min(entry.best??duration,used);
    state.wins++;
    state.completedCount=ids.filter(n=>state.entries[n]?.best!=null).length;
  }
  entry.run=null;
}

function view(state,mission,now){
  const progress=ids.map(n=>{
    const e=state.entries[n];
    return {mission:n,completed:e?.best!=null,unlocked:n===1||state.entries[n-1]?.best!=null,
      best:e?.best??null,active:!!e?.run,opened:e?.run?.matched.length||0,hasReport:!!e?.last};
  });
  const result={progress,mission,revision:state.revision,marks:state.marks};
  const entry=state.entries[mission],run=entry?.run;
  if(run){
    const removed=[];
    run.deck.forEach((card,i)=>{if(run.matched.includes(card.id))removed.push(i);});
    result.play={removed,selected:reveal(run),opened:run.matched.length,paused:run.paused,
      remaining:remaining(run,now),running:run.since!==null};
  }else if(entry?.last)result.report=entry.last;
  return result;
}

module.exports=function createVault({db,id,consumeBudget,fail,now=Date.now}){
  return async function vault(user,b){
    const op=b.op,mission=['list','mark'].includes(op)?null:b.mission;
    const key='word-vault-'+user.sub;
    const query='id=eq.'+encodeURIComponent(key);
    const at=now();
    await consumeBudget('word-vault:'+user.sub,240,60);
    const previous=(await db('wh_workspace',query+'&select=data'))[0]?.data;
    const state=previous||{userId:user.sub,entries:{},revision:null,wins:0,completedCount:0,marks:{}};
    const revision=state.revision;
    const stale=()=>fail('Tiến độ đã thay đổi. Hãy mở lại để tiếp tục.',409);
    if(!['list','read'].includes(op)&&revision!==b.revision)stale();
    const expired=ids.filter(n=>state.entries[n]?.run&&remaining(state.entries[n].run,at)===0);
    for(const n of expired)finish(state,n,at,false);
    let dirty=expired.length>0;
    const event={};
    if(op==='mark'){
      if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>recordCount||!b.ids.every(validId)||
        !['saved','known'].includes(b.field)||typeof b.value!=='boolean')fail('Hồ sơ không hợp lệ.');
      for(const k of b.ids){
        const flags=state.marks[k]??={};
        if(b.value)flags[b.field]=true;else delete flags[b.field];
        if(!flags.saved&&!flags.known)delete state.marks[k];
      }
      dirty=true;
    }else if(op!=='list'){
      if(!ids.includes(mission))fail('Nhiệm vụ không hợp lệ.');
      if(mission>1&&state.entries[mission-1]?.best==null)fail('Hãy mở két trước đó.',403);
      const level=levels[mission-1];
      const entry=state.entries[mission]??={};
      const run=entry.run;
      if(expired.includes(mission)){
        event.expired=true;
      }else if(op==='start'){
        if(!run){entry.run=deal(level,entry);dirty=true;}
      }else if(op==='next'&&run?.paused){
        run.paused=null;
        run.since=at;
        dirty=true;
      }else if(op==='flip'&&run&&!run.paused){
        const index=b.index;
        if(!Number.isInteger(index)||index<0||index>=20||run.selected.includes(index)||
          run.matched.includes(run.deck[index].id))fail('Thẻ không hợp lệ.');
        if(run.since===null)run.since=at;
        run.selected.push(index);
        const families=new Set(run.selected.map(i=>run.deck[i].id));
        if(families.size>1){
          for(const k of families)run.errors[k]=(run.errors[k]||0)+1;
          event.miss=reveal(run);
          run.selected=[];
        }else if(run.selected.length===level[0].words.length){
          const family=run.deck[index].id;
          event.match={id:family,cards:reveal(run)};
          run.matched.push(family);
          run.selected=[];
          run.remaining=remaining(run,at);
          run.since=null;
          run.paused=family;
          if(run.matched.length*level[0].words.length===run.deck.length)finish(state,mission,at,true);
        }
        dirty=true;
      }else if(op!=='read')fail('Lượt chơi không hợp lệ. Hãy mở lại nhiệm vụ.',409);
    }
    if(dirty){
      state.revision=id();
      const saved=previous?
        await db('wh_workspace',query+'&data->>revision=eq.'+encodeURIComponent(revision),'PATCH',{data:state}):
        await db('wh_workspace','','POST',{id:key,data:state},true);
      if(!saved.length)stale();
    }
    return {...view(state,mission,now()),...event};
  };
};
