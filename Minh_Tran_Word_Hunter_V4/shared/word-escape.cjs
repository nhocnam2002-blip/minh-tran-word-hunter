'use strict';

const {randomInt}=require('node:crypto');
const bank=require('./word-escape.json');
const missions=Object.keys(bank);
const prior={'02':'01','03':'02','04':'03','05':'04','05B':'04'};
const unlocked=(s,m)=>!prior[m]||!!s.entries[prior[m]]?.won;
const elapsed=(run,time)=>run.used+(run.since===null?0:Math.max(0,time-run.since));

function report(entry){
  const first=Object.values(entry.first).filter(Boolean).length;
  const wrong=Object.keys(entry.mistakes).map(Number);
  return {first,captures:entry.captures,review:wrong.map(i=>({i,count:entry.mistakes[i].count,
    practiced:entry.mistakes[i].practiced||0,correct:entry.mistakes[i].correct||0})),...entry.last};
}
function question(m,i,flip){
  const {text,options,ref}=bank[m][i];
  return {i,text,options:flip?[options[1],options[0]]:[...options],ref};
}
function feedback(m,i,choice,xp){
  const {text,options,correct,vi,why,ref}=bank[m][i];
  return {i,text,options,choice,correct,vi,why,ref,xp,ok:choice===correct};
}
function view(s,m){
  const progress=missions.map(id=>{
    const e=s.entries[id];
    return {id,unlocked:unlocked(s,id),completed:!!e?.won,active:!!e?.run,opened:e?.run?.i||0,
      best:e?.best??null,report:!!e?.last,missed:Object.keys(e?.mistakes||{}).length};
  });
  const v={mission:m,progress,revision:s.revision,completed:s.completedCount};
  const e=s.entries[m];
  if(!e)return v;
  if(e.last&&!e.run)v.report=report(e);
  const r=e.run;
  if(r)v.play=r.feedback?{feedback:r.feedback,opened:r.i}:{...question(m,r.i,r.flips[r.i]),opened:r.i,paused:r.since===null};
  return v;
}
module.exports=function createEscape({db,id,consumeBudget,fail,now=Date.now}){
  return async function escape(u,b){
    await consumeBudget('word-escape:'+u.sub,180,60);
    const key='word-escape-'+u.sub,query='id=eq.'+encodeURIComponent(key);
    const previous=(await db('wh_workspace',query+'&select=data'))[0]?.data;
    const s=previous||{userId:u.sub,entries:{},revision:null,awards:[],wins:0,completedCount:0};
    const {op,mission:m}=b,time=now();
    if(op==='list')return view(s,null);
    if(!missions.includes(m))fail('Nhiệm vụ không hợp lệ.');
    if(!unlocked(s,m))fail('Hãy hoàn thành nhiệm vụ trước.',403);
    if(op==='read')return view(s,m);
    const stale=()=>fail('Tiến độ đã thay đổi. Hãy tải lại nhiệm vụ.',409);
    if(b.revision!==s.revision)stale();
    const e=s.entries[m]??={first:{},awarded:{},captures:0,mistakes:{}};
    const r=e.run;
    let review;
    if(op==='start'){
      if(!r){
        e.practice=null;
        const flips=bank[m].map(()=>randomInt(2));
        if(e.flips?.every((f,i)=>f===flips[i]))flips[0]^=1;
        e.flips=flips;
        e.run={i:0,flips,used:0,since:time};
      }else if(!r.feedback&&r.since===null)r.since=time;
      else return view(s,m);
    }else if(op==='pause'&&r&&!r.feedback){
      r.used=elapsed(r,time);r.since=null;
    }else if(op==='continue'&&r?.feedback){
      r.feedback=null;r.since=time;
    }else if(op==='choose'&&r&&!r.feedback&&r.since!==null){
      if(b.i!==r.i||![0,1].includes(b.side))stale();
      const i=r.i,choice=b.side^r.flips[i],ok=bank[m][i].correct===choice;
      r.used=elapsed(r,time);r.since=null;
      e.first[i]??=ok;
      let xp=0;
      if(ok){
        if(!e.awarded[i]){
          e.awarded[i]=true;xp=100;s.awards.push({at:time,exp:xp});
        }
        r.i++;
      }else{
        const miss=e.mistakes[i]??={count:0};
        miss.choice=choice;miss.count++;miss.flip=r.flips[i];
        e.captures++;
      }
      const result=feedback(m,i,choice,xp);
      if(ok&&r.i<10)r.feedback=result;
      else{
        e.last={won:ok,used:r.used,opened:r.i,feedback:result};
        e.run=null;
        if(ok){
          e.won=true;e.best=Math.min(e.best??r.used,r.used);s.wins++;
          // Either final route completes the fifth stage.
          s.completedCount=['01','02','03','04'].filter(n=>s.entries[n]?.won).length+
            Number(!!(s.entries['05']?.won||s.entries['05B']?.won));
        }
      }
    }else if(op==='review'||op==='practice'){
      const i=b.i,error=e.mistakes[i];
      if(!Number.isInteger(i)||!error||r)fail('Chưa thể ôn câu này.');
      if(op==='review'){
        error.flip^=1;
        e.practice={i,flip:error.flip};
        review=question(m,i,error.flip);
      }else{
        if(e.practice?.i!==i||![0,1].includes(b.side))stale();
        const note=typeof b.note==='string'?b.note.trim():'';
        if(note.length<3||note.length>400)fail('Hãy giải thích manh mối trong 3–400 ký tự.');
        review={feedback:feedback(m,i,b.side^e.practice.flip,0)};
        error.note=note;error.practiced=(error.practiced||0)+1;
        if(review.feedback.ok)error.correct=(error.correct||0)+1;
        e.practice=null;
      }
    }else stale();
    const revision=s.revision;
    s.revision=id();
    const saved=previous?
      await db('wh_workspace',query+'&data->>revision=eq.'+encodeURIComponent(revision),'PATCH',{data:s}):
      await db('wh_workspace','','POST',{id:key,data:s},true);
    if(!saved.length)stale();
    const result=view(s,m);
    if(review&&!review.feedback)delete result.report;
    return {...result,review};
  };
};
