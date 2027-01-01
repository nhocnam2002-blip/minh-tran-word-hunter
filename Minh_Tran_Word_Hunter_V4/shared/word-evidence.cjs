'use strict';
const {shuffle}=require('./word-deck.cjs');
const cards=require('./word-evidence.json');
const classes=['Noun','Verb','Adjective','Adverb','Pronoun','Preposition','Conjunction','Article','Interjection'];
const pairs=new Set(['change','process','post','human','call','better']);
const missions=[1,2,3,4,5];

function newRun(mission,now,entry){
  // M01–M05 keys remain readable for games already in progress.
  const pool=Object.keys(cards).filter(k=>k.startsWith('P'+mission+'-')&&!entry.lastDeck?.includes(k));
  function sample(keys,count){
    const groups=shuffle([1,2,3].map(n=>shuffle(keys.filter(k=>cards[k].source.includes('Test '+n+' ·')))));
    const picks=[];
    for(let i=0;picks.length<count&&i<keys.length;i++){
      for(const group of groups)if(group[i]&&picks.length<count)picks.push(group[i]);
    }
    return picks;
  }
  const deck=shuffle(mission===4?[
    ...sample(pool.filter(k=>cards[k].contrast),6),
    ...sample(pool.filter(k=>!cards[k].contrast),14)
  ]:sample(pool,20));
  entry.lastDeck=deck;
  return {deck,secured:0,first:{},wrong:0,caught:0,since:now,feedback:null};
}

function timing(run,now){
  const suspicion=run.wrong+run.caught;
  const safe=suspicion>=3?5200:7400, warning=1750, watching=2600;
  const elapsed=Math.max(0,now-run.since)%(safe+warning+watching);
  return {safe,warning,watching,elapsed};
}
const context=key=>({key,text:cards[key].text});
function explain(key){
  const {answer,why,source}=cards[key];
  return {...context(key),answer,why,source};
}

function report(run){
  const groups=classes.map(name=>({name,total:0,correct:0}));
  const mistakes=[];
  let correct=0;
  for(const [key,pick] of Object.entries(run.first)){
    const group=groups.find(g=>g.name===cards[key].answer);
    group.total++;
    if(group.name===pick){group.correct++;correct++;}
    else mistakes.push({...explain(key),pick});
  }
  const total=Object.keys(run.first).length;
  const rank=run.secured<20?'F':correct===20&&!run.caught?'S':correct>=18?'A':'B';
  return {groups,mistakes,correct,total,rank,xp:10*correct,secured:run.secured,wrong:run.wrong,caught:run.caught};
}

function classify(run,mission,body,now,fail){
  const key=run.deck[run.secured];
  if(run.feedback||body.key!==key)fail('Thẻ đã thay đổi. Hãy mở lại nhiệm vụ.',409);
  const clock=timing(run,now);
  const {pick}=body;
  const card=cards[key];
  // One gesture can cause at most one incident. A catch never records a grammar answer.
  if(body.caught===true||clock.elapsed>=clock.safe+clock.warning){
    run.caught++;
    run.feedback={type:'caught'};
  }else{
    if(!classes.slice(0,mission===1?4:9).includes(pick))fail('Ngăn không hợp lệ.');
    if(clock.elapsed>=clock.safe)return false;
    const first=!run.first[key];
    if(first)run.first[key]=pick;
    if(pick===card.answer){
      run.secured++;
      const previous=mission===4&&pairs.has(card.target)&&run.deck.slice(0,run.secured-1)
        .find(k=>cards[k].target===card.target&&cards[k].answer!==card.answer);
      run.feedback={type:'correct',xp:first?10:0,card:explain(key),pair:card.contrast||(previous?explain(previous):null)};
    }else{
      run.wrong++;
      run.feedback={type:'wrong',pick,...(first&&card.hint?{hint:card.hint}:{card:explain(key)})};
    }
  }
  return true;
}

function view(state,mission,now){
  const {entries,revision}=state;
  const progress=missions.map(n=>{
    const entry=entries[n],run=entry?.run;
    return {mission:n,unlocked:n===1||!!entries[n-1]?.best,completed:!!entry?.best,
      best:entry?.best||null,active:!!run,secured:run?.secured??0,last:entry?.last?.rank||null};
  });
  const entry=entries[mission],run=entry?.run;
  const result={progress,revision,mission,report:run?null:entry?.last||null};
  if(run){
    const key=run.deck[run.secured];
    result.play={card:context(key),feedback:run.feedback,secured:run.secured,wrong:run.wrong,caught:run.caught,
      clock:timing(run,now),xp:report(run).xp};
  }
  return result;
}

module.exports=function createWordEvidence({db,fail,id,consumeBudget,now=Date.now}){
  return async function evidence(u,b){
    const {mission,op}=b;
    const key='word-evidence-'+u.sub;
    const query='id=eq.'+encodeURIComponent(key);
    const time=now();
    await consumeBudget('word-evidence:'+u.sub,180,60);
    const previous=(await db('wh_workspace',query+'&select=data'))[0]?.data;
    const state=previous||{userId:u.sub,entries:{},revision:null,awards:[],wins:0};
    if(op==='list')return view(state,null,time);
    if(!missions.includes(mission))fail('Nhiệm vụ không hợp lệ.');
    if(mission>1&&!state.entries[mission-1]?.best)fail('Hãy hoàn thành nhiệm vụ trước.',403);
    const entry=state.entries[mission]??={};
    if(op==='read')return view(state,mission,time);
    if(state.revision!==b.revision)fail('Tiến độ đã thay đổi. Hãy mở lại nhiệm vụ.',409);
    const run=entry.run;
    if(op==='start'){
      if(run)return view(state,mission,time);
      entry.run=newRun(mission,time,entry);
    }else if(op==='continue'&&run?.feedback){
      run.feedback=null;
      run.since=time;
    }else if(op==='move'&&run){
      if(!classify(run,mission,b,time,fail))return {...view(state,mission,time),warning:true};
      if(run.secured===20||run.wrong+run.caught>=5){
        const score=report(run);
        const earned=score.rank==='F'?0:Math.max(0,score.xp-(entry.best?.xp||0));
        if(score.rank!=='F'){
          if(earned>0)state.awards.push({at:time,exp:earned});
          if(!entry.best||earned>0||score.rank==='S')entry.best={rank:score.rank,xp:score.xp};
          state.wins++;
        }
        state.completedCount=missions.filter(n=>state.entries[n]?.best).length;
        entry.last={...score,earned,feedback:run.feedback,finishedAt:time};
        entry.run=null;
      }
    }else fail('Lượt chơi không hợp lệ. Hãy mở lại nhiệm vụ.',409);
    const revision=state.revision;
    state.revision=id();
    const saved=previous?
      await db('wh_workspace',query+'&data->>revision=eq.'+encodeURIComponent(revision),'PATCH',{data:state}):
      await db('wh_workspace','','POST',{id:key,data:state},true);
    if(!saved.length)fail('Tiến độ đã thay đổi. Hãy mở lại nhiệm vụ.',409);
    return view(state,mission,now());
  };
};
