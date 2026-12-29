'use strict';

window.WhDecision=(()=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button=(label,act,id='',cls='ghost')=>`<button type="button" data-decision="${act}" data-id="${esc(id)}" class="${cls}">${label}</button>`;
  const reviewCard=(review,index,field)=>`<article class="panel decision-review">
    <div class="decision-source">${esc(review.source.replace(/ · PDF page \d+$/,''))}</div>
    <h3>${field(review.question,index,"question")}</h3><div class="row"><span class="tag ${review.correct?'completed-tag':'warn'}">${esc(review.answer)}</span><span class="muted">${review.correct?'✓ Correct':'Your answer: '+esc(review.chosen.join(' / '))}</span></div>
    <hr><section class="decision-review-section decision-review-evidence"><h3>Evidence</h3><p class="decision-evidence">${field(review.evidence,index,"passage")}</p></section>
    <section class="decision-review-section decision-review-paraphrase"><h3>Paraphrase</h3><div class="tablewrap"><table><thead><tr><th>Question</th><th>Passage</th></tr></thead><tbody>${review.pairs.length?review.pairs.map(pair=>`<tr><td>${esc(pair[0])}</td><td>${esc(pair[1])}</td></tr>`).join(''):'<tr><td>Ý chính của câu hỏi</td><td>Đối chiếu trực tiếp với đoạn Evidence.</td></tr>'}</tbody></table></div></section>
    <section class="decision-review-section decision-review-explanation"><h3>Explanation</h3><p>${esc(review.explanation)}</p></section><section class="decision-review-section decision-review-distractor"><h3>Distractor</h3><p>${esc(review.distractor)}</p></section><section class="decision-review-section decision-review-strategy"><h3>Test-taking strategy</h3><p>${esc(review.strategy)}</p></section>
  </article>`;
  let dispose=()=>{};
  function mount(root,{api,user,roomId,host,copy,assignment,content}){
    dispose();const lifetime=new AbortController();let roomPoll,tick;dispose=()=>{lifetime.abort();clearInterval(roomPoll);clearInterval(tick);};
    const call=(action,body={})=>api(action,body,true),visible=()=>root.isConnected&&!lifetime.signal.aborted;
    let games=[],types=[],category='',query='',state=null,review=null,busy=false;
    let marks=[],selection=null,room=null,lastBoard='',polling=false,roomFinished=false;
    const roomCall=(action,body={})=>call('decisionRoom'+action,{room:roomId,...body});
    const roomLink=()=>location.origin+'/decision-making/room/'+roomId;
    const back=()=>roomId?'<a href="/decision-making">← Critical Strike</a>':button('← Library','library');
    const roomBanner=()=>roomId?'<div class="row"><span class="tag">Live Room</span><span class="tag" data-room-time></span><span data-room-note role="status"></span></div>':'';
    function updateBanner(){
      const time=root.querySelector('[data-room-time]'),note=root.querySelector('[data-room-note]');
      if(time&&room){const left=Math.max(0,Math.ceil((room.localDeadline-Date.now())/1000));time.textContent=room.status==='waiting'?(room.minutes?room.minutes+' min':'No time limit'):room.deadline?'Time left '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'No time limit';}
      if(note)note.textContent=room?.note?'Teacher: '+room.note:'';
    }
    function setRoom(value){room={...value,localDeadline:value.deadline?Date.now()+value.deadline-value.serverNow:0};updateBanner();}
    function renderHost(result){
      setRoom(result.room);
      const board=result.board;
      const snapshot=JSON.stringify([room.status,room.deadline,room.minutes,room.note,board]);
      if(snapshot===lastBoard||root.querySelector('dialog[open]')||root.contains(document.activeElement)&&document.activeElement.matches('[data-room-input]'))return;
      lastBoard=snapshot;
      show(`<section class="panel scan-room-head"><div><span class="tag">Live Room</span><h1>${esc(room.title)}</h1><p>${room.status==='waiting'?'Waiting for students':room.status==='active'?'In progress':'Ended'} · ${board.length} students</p></div><a href="/decision-making">← Critical Strike</a><div class="row">${button('Copy join link','room-copy','','primary')}${room.status==='waiting'?button('Start room','room-start','','primary'):room.status==='active'?button('End room','room-end'):''}</div><input value="${esc(roomLink())}" readonly aria-label="Student join link">${room.status!=='finished'?`<div class="row"><label class="field"><span>${room.status==='active'?'Set remaining minutes (0 = unlimited)':'Time limit in minutes (0 = unlimited)'}</span><input data-room-input data-room-minutes type="number" min="0" max="180" value="${room.status==='active'?(room.deadline?Math.max(1,Math.ceil((room.deadline-room.serverNow)/60000)):0):room.minutes}"></label>${button('Set time','room-time')}<span class="tag" data-room-time></span></div><div class="row"><label class="field"><span>Teacher note to class</span><input data-room-input data-room-note-input maxlength="500" value="${esc(room.note)}"></label>${button('Send note','room-note')}${button('Clear note','room-clear-note')}</div>`:''}<p data-decision-status role="status"></p></section><section class="panel"><h2>Student progress</h2>${board.length?`<div class="tablewrap"><table><thead><tr><th>Student</th><th>Status</th><th>Answered</th><th>Live answers</th><th>Score</th><th>Actions</th></tr></thead><tbody>${board.map(p=>`<tr><td><span class="live-student-name">${esc(p.name)}${room.status!=='finished'?`<button type="button" class="ghost live-remove-student" data-decision="room-remove" data-id="${esc(p.id)}" title="Remove from room" aria-label="Remove ${esc(p.name)} from room">×</button>`:''}</span></td><td>${p.completed?'Completed':room.status==='waiting'?'Waiting':room.status==='finished'?'Ended':'In progress'}</td><td>${p.answered}/${room.count}</td><td><div class="read-live-answers">${Array.from({length:room.count},(_,i)=>`<span title="Question ${i+1}: ${p.answers[i]===true?'Correct':p.answers[i]===false?'Incorrect':'Unanswered'}" class="read-live-answer ${p.answers[i]===true?'correct':p.answers[i]===false?'incorrect':''}">${i+1}</span>`).join('')}</div></td><td>${p.score}/${room.count}</td><td><div class="row">${button('View details','room-detail',p.id)}</div></td></tr>`).join('')}</tbody></table></div>`:'<p>No students yet.</p>'}</section>`);
      updateBanner();
    }
    function renderDetails(result){
      const dialog=document.createElement('dialog');dialog.className='panel';dialog.style.maxWidth='min(900px,95vw)';dialog.innerHTML=`<div class="row"><h2>${esc(result.name)}</h2><span class="grow"></span><button type="button" data-room-close>Close</button></div><div class="tablewrap"><table><thead><tr><th>Question</th><th>Student answer</th><th>Result</th></tr></thead><tbody>${result.questions.map(q=>`<tr><td>${q.number}. ${esc(q.question)}</td><td>${esc(q.chosen.join(' / ')||'—')}</td><td>${q.correct===true?'Correct':q.correct===false?'Incorrect':'Unanswered'}</td></tr>`).join('')}</tbody></table></div>`;
      root.append(dialog);dialog.querySelector('[data-room-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
    }
    function waiting(){show(`<section class="panel"><span class="tag">Live Room</span><h1>${esc(room.title)}</h1><p>Waiting for the teacher to start…</p>${roomBanner()}<p data-decision-status role="status"></p></section>`);updateBanner();}
    function results(){roomFinished=true;show(`<section class="panel hero"><div><span class="tag">${state.attempt.completed?'Completed':'Room ended'}</span><h2>${esc(state.game.title)}</h2><p>${state.attempt.score} / ${state.game.count} correct</p></div>${back()}</section>${toolbar()}${(state.review||[]).map((item,index)=>reviewCard(item,index,field)).join('')}`);}
    function renderRoomState(value){state=value;setRoom(value.room);if(room.status==='waiting')waiting();else if(room.status==='finished'||state.attempt.completed)results();else{questionView();updateBanner();}}
    async function refreshRoom(){
      if(!visible()||busy||polling||document.hidden)return;polling=true;
      try{
        if(host){const result=await roomCall('Board');if(!busy)renderHost(result);return;}
        if(!state||roomFinished)return;
        const value=await roomCall('Pulse');const previous=room?.status;setRoom(value.room);
        if(previous==='waiting'&&room.status!=='waiting'||room.status==='finished')renderRoomState(await call('decisionState',{attemptId:state.attempt.id}));
      }catch(error){if(error.status===403||error.status===404){clearInterval(roomPoll);show(`<section class="panel"><p>${esc(error.message)}</p>${back()}</section>`);}else status(error.message);}
      finally{polling=false;}
    }
    async function setupRoom(){
      const result=await roomCall(host?'Board':'Join');
      if(!visible())return;
      if(host)renderHost(result);
      else renderRoomState(result);
      roomPoll=setInterval(refreshRoom,3000);tick=setInterval(updateBanner,1000);
    }
    const toolbar=()=>'<div class="row decision-mark-toolbar" role="group" aria-label="Text highlighting"><span>Select text to highlight automatically.</span>'+button('Undo','undo-mark')+button('Clear highlights','clear-marks')+'<span data-decision-mark-status role="status"></span></div>';
    const markup=(text,key,blank='')=>{
      const ranges=marks.filter(mark=>mark.key===key);
      const start=blank?text.indexOf(blank):-1;
      const cuts=[...new Set([0,text.length,...ranges.flatMap(m=>[m.start,m.end]),...(start>=0?[start,start+blank.length]:[])])].sort((a,b)=>a-b);
      return cuts.slice(0,-1).map((a,i)=>{
        const b=cuts[i+1],part=esc(text.slice(a,b));
        return ranges.some(m=>m.start<=a&&m.end>=b)?'<mark class="decision-user-mark">'+part+'</mark>':start>=0&&a>=start&&b<=start+blank.length?'<mark class="decision-blank">'+part+'</mark>':part;
      }).join('');
    };
    const field=(text,index,scope,blank='')=>{
      const key=index+':'+scope;
      return '<span class="decision-mark-source" data-decision-source="'+key+'" data-blank="'+esc(blank)+'">'+markup(String(text??''),key,blank)+'</span>';
    };
    function captureSelection(){
      const selected=window.getSelection();
      selection=null;
      if(!selected?.rangeCount||selected.isCollapsed)return;
      const range=selected.getRangeAt(0);
      const container=n=>(n.nodeType===1?n:n.parentElement)?.closest('[data-decision-source]');
      const source=container(range.startContainer);
      if(!source||source!==container(range.endContainer)||!root.contains(source)){selection=null;return;}
      const prefix=document.createRange();prefix.selectNodeContents(source);prefix.setEnd(range.startContainer,range.startOffset);
      const start=prefix.toString().length,end=start+range.toString().length;
      selection=start<end&&range.toString().trim()?{key:source.dataset.decisionSource,start,end}:null;
    }
    function redrawMarks(){
      for(const source of root.querySelectorAll('[data-decision-source]'))source.innerHTML=markup(source.textContent,source.dataset.decisionSource,source.dataset.blank);
      selection=null;window.getSelection()?.removeAllRanges();
    }
    function markAction(action){
      const box=root.querySelector('[data-decision-mark-status]');
      if(action==='highlight'){
        captureSelection();
        if(!selection){if(box)box.textContent='Select a phrase first.';return;}
        if(!marks.some(m=>m.key===selection.key&&m.start<=selection.start&&m.end>=selection.end))marks.push(selection);
      }else if(action==='undo-mark'){
        const keys=new Set([...root.querySelectorAll('[data-decision-source]')].map(el=>el.dataset.decisionSource));
        const index=marks.findLastIndex(m=>keys.has(m.key));if(index>=0)marks.splice(index,1);
      }else {
        const keys=new Set([...root.querySelectorAll('[data-decision-source]')].map(el=>el.dataset.decisionSource));
        marks=marks.filter(m=>!keys.has(m.key));
      }
      redrawMarks();if(box)box.textContent=action==='highlight'?'Highlighted.':action==='undo-mark'?'Last highlight removed.':'Highlights cleared.';
    }
    let selecting=false,markTimer;
    function autoHighlight(){if(!visible()||selecting)return;captureSelection();if(selection)markAction('highlight');}
    document.addEventListener('selectionchange',()=>{
      clearTimeout(markTimer);if(visible()&&!selecting)markTimer=setTimeout(autoHighlight,400);
    },{signal:lifetime.signal});
    root.addEventListener('pointerdown',event=>{
      clearTimeout(markTimer);selecting=!!event.target.closest('[data-decision-source]');selection=null;
    },{signal:lifetime.signal});
    document.addEventListener('pointerup',event=>{
      const wasSelecting=selecting;selecting=false;
      if(wasSelecting&&event.button===0){clearTimeout(markTimer);if(event.pointerType==='mouse')requestAnimationFrame(autoHighlight);else markTimer=setTimeout(autoHighlight,500);}
    },{signal:lifetime.signal});
    document.addEventListener('pointercancel',()=>{selecting=false;},{signal:lifetime.signal});
    lifetime.signal.addEventListener('abort',()=>clearTimeout(markTimer),{once:true});
    const show=html=>{if(visible())root.innerHTML=html;};
    const status=message=>{const el=root.querySelector('[data-decision-status]');if(el)el.textContent=message;};
    function cover(game){
      const type=['tfng','ynng','sentence','summary','note'].includes(game.type)?game.type:'general';
      return `<div class="read-cover decision-cover" aria-hidden="true"><span class="read-cover-placeholder">📖</span>
        <img src="/critical-strike-covers/${type}.webp" alt="" width="320" height="320" loading="lazy" decoding="async"></div>`;
    }
    root.addEventListener('error',event=>{
      if(event.target.matches?.('.decision-cover img'))event.target.remove();
    },{capture:true,signal:lifetime.signal});
    function cards(){
      const gamesShown=games.filter(game=>(!category||game.type===category)&&window.WhCoreUtils.matchesCatalog(game.title,query));
      return gamesShown.map(game=>`<article class="panel decision-card read-illustrated-test">${cover(game)}<div class="read-illustrated-content"><div class="read-card-badges"><span class="tag">${esc(types.find(type=>type.id===game.type)?.label)}</span>${game.completed&&user.role==='student'?'<span class="tag completed-tag">✓ Completed</span>':''}</div><h3>${esc(game.title)}</h3><p>${game.count} questions${game.type==='summary'?' · 2 passages':''}</p><div class="row read-actions">${button(user.role==='student'?'Play':'Preview','start',game.id,'primary')}${user.role!=='student'?button('Live Room','room-create',game.id):''}</div></div></article>`).join('')||'<div class="empty">No matching activities.</div>';
    }
    async function library(){
      show('<section class="panel">Loading Critical Strike…</section>');
      ({games,types}=await call('decisionList'));state=null;review=null;marks=[];selection=null;
      show(`<section class="panel decision-intro"><h2>Critical Strike</h2><p>Practise choosing answers using the information in the passage. Review the evidence and paraphrases after each answer.</p><div class="row decision-categories">${button('All types','category','','ghost '+(!category?'active':''))}${types.map(type=>button(esc(type.label),'category',type.id,'ghost '+(category===type.id?'active':''))).join('')}</div></section><label class="field"><span>Search activities</span><input type="search" data-decision-search value="${esc(query)}" placeholder="Find an activity"></label><div class="decision-grid read-illustrated-grid" data-decision-grid>${cards()}</div><p data-decision-status role="status"></p>`);
    }
    function questionView(){
      const {question:q,game,attempt}=state;
      const choices=q.type==='tfng'?['TRUE','FALSE','NOT GIVEN']:q.type==='ynng'?['YES','NO','NOT GIVEN']:null;
      const prompt=field(q.question,attempt.answered,'question',q.original?'['+q.original+'] __________':'');selection=null;
      show(`<div class="row decision-top">${back()}<span class="grow"></span><span class="tag">${attempt.answered+1} / ${game.count}</span><span class="tag completed-tag">✓ ${attempt.score}</span></div><div class="progress"><div style="width:${100*attempt.answered/game.count}%"></div></div>
        ${roomBanner()}${toolbar()}<div class="decision-playing"><section class="panel"><div class="decision-source">${esc(q.source.replace(/ · PDF page \d+$/,''))}</div><h2>${choices?'Statement':'Question'}</h2><div class="decision-question">${prompt}</div>${q.limit?`<p class="notice">${esc(q.limit)}</p>`:''}<form data-decision-form>${choices?`<div class="decision-choices">${choices.map(choice=>`<label class="mode"><input type="radio" name="answer" value="${choice}" required> ${choice}</label>`).join('')}</div>`:`<div class="decision-inputs">${Array.from({length:q.blankCount},(_,i)=>`<label class="field"><span>${q.original?'Question '+q.original:'Answer'+(q.blankCount>1?' '+(i+1):'')}</span><input name="answer" type="text" required maxlength="100" autocomplete="off"></label>`).join('')}</div>`}<button type="submit" class="primary">Submit answer</button><p data-decision-status role="status"></p></form></section><section class="panel"><h2>Corresponding information</h2><p class="decision-evidence">${field(q.evidence,attempt.answered,"passage")}</p></section></div>`);
    }
    function feedbackView(){
      selection=null;
      const {game,attempt}=state;
      show(`<div class="row decision-top">${back()}<span class="grow"></span><span class="tag">${attempt.answered} / ${game.count}</span><span class="tag completed-tag">✓ ${attempt.score}</span></div>${roomBanner()}${toolbar()}${reviewCard(review,attempt.answered-1,field)}<div class="row">${button(attempt.completed?'View results':'Đã hiểu · Tiếp tục →','next','','primary')}</div><p data-decision-status role="status"></p>`);
    }
    async function next(){
      selection=null;
      state=await call('decisionState',{attemptId:state.attempt.id});
      if(roomId){renderRoomState(state);return;}
      if(state.attempt.completed){
        show(`<section class="panel hero"><div><span class="tag completed-tag">✓ Completed</span><h2>${esc(state.game.title)}</h2><p>${state.attempt.score} / ${state.game.count} correct</p></div>${button('← Critical Strike','library','','primary')}</section>${toolbar()}${state.review.map((item,index)=>reviewCard(item,index,field)).join('')}`);
      }else questionView();
    }
    root.addEventListener('input',event=>{if(event.target.matches('[data-decision-search]')){query=event.target.value;root.querySelector('[data-decision-grid]').innerHTML=cards();}},{signal:lifetime.signal});
    root.addEventListener('click',async event=>{
      const trigger=event.target.closest('[data-decision]');if(!trigger||busy)return;
      const action=trigger.dataset.decision;busy=true;
      try{
        if(action==='category'){category=trigger.dataset.id;root.querySelectorAll('[data-decision="category"]').forEach(button=>button.classList.toggle('active',button===trigger));root.querySelector('[data-decision-grid]').innerHTML=cards();}
        else if(['highlight','undo-mark','clear-marks'].includes(action))markAction(action);
        else if(action==='start'){marks=[];selection=null;state=await call('decisionStart',{gameId:trigger.dataset.id});questionView();}
        else if(action==='room-create'){const r=await roomCall('Create',{gameId:trigger.dataset.id});location.assign('/decision-making/room/'+r.id+'?host=1');}
        else if(action==='room-copy')await (copy?copy(roomLink()):navigator.clipboard.writeText(roomLink()));
        else if(action==='room-detail')renderDetails(await roomCall('Detail',{player:trigger.dataset.id}));
        else if(action.startsWith('room-')){
          const actionMap={'room-start':'Start','room-end':'End','room-time':'Time','room-note':'Note','room-clear-note':'Note','room-remove':'Remove'};
          if(action==='room-remove'&&!confirm('Remove this student from the room?'))return;
          if(action==='room-end'&&!confirm('End the room for all students?'))return;
          const time=root.querySelector('[data-room-minutes]'),note=root.querySelector('[data-room-note-input]');
          if(action==='room-time'&&(!time.value.trim()||!time.checkValidity()))throw Error('Enter 0–180 minutes.');
          const body=action==='room-time'?{minutes:Number(time.value)}:action==='room-note'?{note:note.value}:action==='room-clear-note'?{note:''}:action==='room-remove'?{player:trigger.dataset.id}:{};
          await roomCall(actionMap[action],body);lastBoard='';renderHost(await roomCall('Board'));
        }
        else if(action==='library')await library();
        else if(action==='next')await next();
      }catch(error){status(error.message);}finally{busy=false;}
    },{signal:lifetime.signal});
    root.addEventListener('submit',async event=>{
      if(!event.target.matches('[data-decision-form]'))return;event.preventDefault();if(busy)return;
      busy=true;event.submitter.disabled=true;
      try{const response=await call('decisionAnswer',{attemptId:state.attempt.id,index:state.attempt.answered,values:new FormData(event.target).getAll('answer')});state.attempt=response.attempt;review=response.review;window.WhAnswerSound?.play(review.correct);feedbackView();updateBanner();}
      catch(error){status(error.message);}finally{busy=false;event.submitter.disabled=false;}
    },{signal:lifetime.signal});
    if(!roomId&&assignment&&content&&user?.role==='student'){show('<section class="panel">Opening assignment…</section>');void call('decisionStart',{gameId:content,classAssignmentId:assignment}).then(result=>{state=result;questionView();}).catch(error=>show('<section class="panel notice">'+esc(error.message)+'</section>'));return;}
    void (roomId?setupRoom():library()).catch(error=>show(`<div class="panel notice">${esc(error.message)}</div>${back()}`));
  }
  return {mount,unmount:()=>{const cleanup=dispose;dispose=()=>{};cleanup();}};
})();
