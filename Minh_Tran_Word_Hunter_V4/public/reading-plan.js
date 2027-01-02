'use strict';
// Shared pure transitions. Only the server persists times or grants access to answers.
(function(root,build){
  if(typeof module==='object'&&module.exports)module.exports=build();
  else root.WhReadingPlan=build();
})(typeof window==='object'?window:null,()=>{
  const minute=60000;
  function identity(key){
    const match=/^(cam[1-9]\d*|vol[1-9]\d*|real-exams)-t([1-9]\d*)$/.exec(key);
    if(!match)return null;
    const book=match[1],orange=book.startsWith('cam'),volume=book==='real-exams'?1:Number(book.slice(3));
    const label=(orange?'Orange ':'VOL ')+volume+' · Test '+match[2];
    return {id:key,category:orange?'orange':'vol',volume,number:Number(match[2]),label};
  }
  function papers(tests){
    const groups=new Map();
    for(const test of tests){
      if(!test.published||!test.count)continue;
      const match=/^(.+)-p([123])$/.exec(test.id);
      const info=match&&identity(match[1]);
      if(!info)continue;
      if(!groups.has(info.id))groups.set(info.id,{...info,sections:[null,null,null]});
      groups.get(info.id).sections[Number(match[2])-1]=test;
    }
    return Array.from(groups.values()).filter(t=>t.sections.every(Boolean))
      .sort((a,b)=>b.volume-a.volume||a.number-b.number);
  }
  function valid(config){
    if(!config)return false;
    if(config.mode==='exam')return true;
    return config.mode==='strategy'&&Number.isInteger(config.total)&&config.total>=3&&config.total<=180&&
      Array.isArray(config.minutes)&&config.minutes.length===3&&config.minutes.every(m=>Number.isInteger(m)&&m>0)&&
      config.minutes.reduce((a,b)=>a+b,0)===config.total&&typeof config.lock==='boolean'&&
      (config.rollover===undefined||typeof config.rollover==='boolean');
  }
  function start(config,now){
    if(!valid(config))throw Error('Invalid reading schedule.');
    const exam=config.mode==='exam',minutes=exam?[20,20,20]:config.minutes.slice();
    return {mode:config.mode,minutes,total:exam?60:config.total,lock:!exam&&config.lock,rollover:exam||config.rollover!==false,view:0,
      stage:0,since:null,started:now,ends:now+minutes[0]*minute,closed:[]};
  }
  function close(p,at){
    const stage=p.stage+1,early=at<p.ends;
    const rollover=p.rollover&&stage<3?p.ends-at:0;
    return {...p,stage,started:at,ends:stage<3?at+p.minutes[stage]*minute+rollover:null,since:null,
      closed:[...p.closed,{ms:at-p.started,early,rollover}],
      view:p.lock&&p.view<stage?Math.min(2,stage):p.view};
  }
  function advance(plan,now){
    let p=plan;
    // Reconstruct every boundary, including while the tab was suspended or offline.
    while(p.stage<3){
      const at=Math.min(p.ends,p.since===null?Infinity:p.since+minute+1);
      if(now<at)break;
      p=close(p,at);
    }
    return p;
  }
  function locked(p,i){return p.lock&&i<p.stage;}
  function visit(plan,now,view,complete,answeredNext){
    const p=advance(plan,now);
    if(locked(p,view))view=p.view;
    const eligible=p.stage<2&&view===p.stage+1&&complete;
    const next={...p,view,since:eligible?(p.since??now):null};
    return eligible&&answeredNext?close(next,now):next;
  }
  return {identity,papers,valid,start,advance,visit,locked};
});
