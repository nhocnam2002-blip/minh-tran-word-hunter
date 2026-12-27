'use strict';
// Presentation only: all actual scores, completions and feature permissions come
// from the existing authenticated Reasy API. No new progress is written.
window.WhAdventureLearning=(()=>{
  const ordered=['library','hunting-area','scanning-zone','decoding-lab','critical-strike','training-ground','escape-room','battlefield','archive','mastery-hub'];
  const modeAreas={scanning:'scanning-zone',studio:'training-ground',escape:'escape-room',decision:'critical-strike',decoder:'decoding-lab'};
  let account=null,state=null,toastTimer=0;
  const key=(user,suffix)=>'reasy-adventure:'+user.sub+':'+suffix;
  function read(user,suffix,fallback){try{return JSON.parse(localStorage.getItem(key(user,suffix)))??fallback;}catch{return fallback;}}
  function write(user,suffix,value){try{localStorage.setItem(key(user,suffix),JSON.stringify(value));}catch{}}
  function get(user){
    if(account!==user){account=user;state={seen:new Set(),greeted:false,latest:null,actual:new Set(),stats:null,updated:0,pending:null};document.querySelector('.ra-learning-notice')?.remove();}
    return state;
  }
  function preferences(user){const s=get(user),greet=!s.greeted;s.greeted=true;return {greet,motion:read(user,'motion',true)!==false,onMotionChange:value=>write(user,'motion',!!value),previousAvailability:read(user,'availability',{}),onAvailabilityChange:value=>write(user,'availability',value)};}
  function visited(user,id){if(id==='library'||id==='mastery-hub'){const old=read(user,'visited',[]);write(user,'visited',[...new Set([...(Array.isArray(old)?old:[]),id])]);}}
  function recommend(user,s,isAvailable){
    const visitedAreas=read(user,'visited',[]),seen=Array.isArray(visitedAreas)?visitedAreas:[];
    if(s.latest?.kind==='review'&&Date.now()-s.latest.at<86400000&&isAvailable('archive'))return 'archive';
    const learningBegun=s.actual.size>0 || s.stats&&Object.values(s.stats).some(n=>n>0);
    if(!learningBegun&&!seen.includes('library')&&isAvailable('library'))return 'library';
    if(!s.stats)return null;
    return ordered.find(id=>id!=='library'&&id!=='mastery-hub'&&id!=='archive'&&id!=='battlefield'&&isAvailable(id)&&!s.actual.has(id))||
      (isAvailable('battlefield')&&!s.actual.has('battlefield')?'battlefield':isAvailable('archive')?'archive':isAvailable('mastery-hub')?'mastery-hub':null);
  }
  function snapshot(user,s,isAvailable){
    return {completed:[...s.actual],recommended:recommend(user,s,isAvailable),feedback:s.latest&&Date.now()-s.latest.at<120000?s.latest.kind:null};
  }
  function progress(user,api,isAvailable,studentGames){
    const s=get(user);
    if(studentGames?.some(g=>g.completed===true))s.actual.add('hunting-area');
    if(s.pending)return s.pending.then(()=>snapshot(user,s,isAvailable));
    if(s.updated && Date.now()-s.updated<30000)return Promise.resolve(snapshot(user,s,isAvailable));
    // The mode stats endpoint already counts completed attempts per signed-in student.
    const pending=Promise.allSettled([api('studentModeStats',{},true),api('studentMilestones',{},true)]).then(([modes,milestones])=>{
      if(account!==user)return;
      if(modes.status==='fulfilled'&&modes.value?.modes){
        s.stats=modes.value.modes;
        for(const [mode,area] of Object.entries(modeAreas))if(Number(s.stats[mode])>0)s.actual.add(area);
      }
      if(milestones.status==='fulfilled'){
        const m=milestones.value;
        if(Number(m?.games)>0)s.actual.add('hunting-area');
        if(Number(m?.battlefield?.wins)+Number(m?.battlefield?.losses)>0)s.actual.add('battlefield');
      }
      s.updated=Date.now();
    }).finally(()=>{if(s.pending===pending)s.pending=null;});
    s.pending=pending;
    return pending.then(()=>snapshot(user,s,isAvailable));
  }
  function notify(user,kind,vi){
    document.querySelector('.ra-learning-notice')?.remove();
    const notice=document.createElement('div');notice.className='ra-learning-notice'+(read(user,'motion',true)===false?' ra-still':'');notice.setAttribute('role','status');
    const portrait=document.createElement('span');portrait.className='ra-learning-portrait';portrait.setAttribute('aria-hidden','true');
    const content=document.createElement('div'),title=document.createElement('strong'),body=document.createElement('span');
    title.textContent=kind==='review'?(vi?'Đừng nản nhé, chiến binh!':'Keep going, warrior!'):(vi?'Làm tốt lắm, chiến binh!':'Well done, warrior!');
    body.textContent=kind==='review'?(vi?'Hãy quay lại Kho lưu trữ để ôn những câu còn sai.':'Revisit Archive to review the questions you missed.'):(vi?'Bạn vừa hoàn thành một thử thách trên Reasy Island.':'You just completed a challenge on Reasy Island.');
    content.append(title,body);
    const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label',vi?'Đóng':'Dismiss');close.onclick=()=>notice.remove();
    notice.append(portrait,content,close);document.body.append(notice);
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>notice.remove(),6500);
  }
  function result(user,action,value,payload,vi){
    if(user?.role!=='student'||!user.adventure?.active)return;
    const s=get(user);let area=null,id='',completed=false,review=false;
    if(action==='finish'&&value.result){
      const r=value.result;area='hunting-area';id=payload.session||r.id;completed=r.completed===true;
      review=Number.isFinite(r.accuracy)&&r.accuracy<70&&r.total>=3;
    }else if(['scanAnswer','scanRoomAnswer'].includes(action)){
      area='scanning-zone';id=payload.id||payload.roomId||payload.cursor||'scan';completed=value.completed===true;
      review=Number(value.wrong)>=5&&(completed||Number(value.wrong)===5);
      if(!completed&&review)id+=':review';
    }else if(action==='decisionAnswer'&&value.attempt?.completed){
      const a=value.attempt;area='critical-strike';id=a.id;completed=true;review=a.answered>=3&&a.score/a.answered<.7;
    }else if(['readingSubmit','readingAnswer','readingState'].includes(action)&&value.attempt?.submittedAt&&Date.now()-Number(value.attempt.submittedAt)<90000){
      const a=value.attempt;area=a.mode==='escape'?'escape-room':'training-ground';id=a.id;completed=a.mode==='studio'||(a.count>0&&a.cleared>=a.count);
      review=a.mode==='escape'?Number(a.wrong)>=5: a.count>=3&&a.score/a.count<.7;
    }else if(action==='decoderNext'&&value.completed===true){
      area='decoding-lab';id=value.id;completed=true;const p=value.progress;review=p?.unassisted>=3&&p.correct/p.unassisted<.7;
    }else if(['battleState','battleAnswer','battleJoin'].includes(action)&&value.me&&value.room?.status==='finished'){
      area='battlefield';id=value.room.id;completed=!!value.me.finishedAt;review=Number(value.me.wrong)>=5;
    }
    if(!area||!id||(!completed&&!review))return;
    const event=area+':'+id+':'+(completed?'finish':'review');
    if(s.seen.has(event))return;s.seen.add(event);
    if(s.seen.size>160)s.seen.delete(s.seen.values().next().value);
    if(completed)s.actual.add(area);
    s.latest={kind:review?'review':'congrats',at:Date.now()};s.updated=0;
    notify(user,s.latest.kind,vi);
  }
  return {preferences,visited,progress,result};
})();
