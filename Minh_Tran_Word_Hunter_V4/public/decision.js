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
  function mount(root,{api,user}){
    dispose();const lifetime=new AbortController();dispose=()=>lifetime.abort();
    const call=(action,body={})=>api(action,body,true),visible=()=>root.isConnected&&!lifetime.signal.aborted;
    let games=[],types=[],category='',query='',state=null,review=null,busy=false;
    let marks=[],selection=null;
    const toolbar=()=>'<div class="row decision-mark-toolbar" role="group" aria-label="Text highlighting"><span>Select text in the question or passage:</span>'+button('Highlight','highlight')+button('Undo','undo-mark')+button('Clear highlights','clear-marks')+'<span data-decision-mark-status role="status"></span></div>';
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
      if(!selected?.rangeCount||selected.isCollapsed)return;
      const range=selected.getRangeAt(0);
      const container=n=>(n.nodeType===1?n:n.parentElement)?.closest('[data-decision-source]');
      const source=container(range.startContainer);
      if(!source||source!==container(range.endContainer)||!root.contains(source)){selection=null;return;}
      const prefix=document.createRange();prefix.selectNodeContents(source);prefix.setEnd(range.startContainer,range.startOffset);
      const start=prefix.toString().length,end=start+range.toString().length;
      selection=start<end?{key:source.dataset.decisionSource,start,end}:null;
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
        marks.push(selection);
      }else if(action==='undo-mark'){
        const keys=new Set([...root.querySelectorAll('[data-decision-source]')].map(el=>el.dataset.decisionSource));
        const index=marks.findLastIndex(m=>keys.has(m.key));if(index>=0)marks.splice(index,1);
      }else {
        const keys=new Set([...root.querySelectorAll('[data-decision-source]')].map(el=>el.dataset.decisionSource));
        marks=marks.filter(m=>!keys.has(m.key));
      }
      redrawMarks();if(box)box.textContent=action==='highlight'?'Highlighted.':action==='undo-mark'?'Last highlight removed.':'Highlights cleared.';
    }
    document.addEventListener('selectionchange',()=>{if(visible())captureSelection();},{signal:lifetime.signal});
    root.addEventListener('pointerdown',event=>{if(event.target.closest('[data-decision="highlight"]')){captureSelection();event.preventDefault();}else if(!event.target.closest('.decision-mark-toolbar'))selection=null;},{signal:lifetime.signal});
    const show=html=>{if(visible())root.innerHTML=html;};
    const status=message=>{const el=root.querySelector('[data-decision-status]');if(el)el.textContent=message;};
    function cards(){
      const gamesShown=games.filter(game=>(!category||game.type===category)&&game.title.toLowerCase().includes(query.toLowerCase()));
      return gamesShown.map(game=>`<article class="panel decision-card"><div class="row"><span class="tag">${esc(types.find(type=>type.id===game.type)?.label)}</span>${game.completed&&user.role==='student'?'<span class="tag completed-tag">✓ Completed</span>':''}</div><h3>${esc(game.title)}</h3><p>${game.count} questions${game.type==='summary'?' · 2 passages':''}</p>${button(user.role==='student'?'Play':'Preview','start',game.id,'primary')}</article>`).join('')||'<div class="empty">No matching activities.</div>';
    }
    async function library(){
      show('<section class="panel">Loading Critical Strike…</section>');
      ({games,types}=await call('decisionList'));state=null;review=null;marks=[];selection=null;
      show(`<section class="panel decision-intro"><h2>Critical Strike</h2><p>Practise choosing answers using the information in the passage. Review the evidence and paraphrases after each answer.</p><div class="row decision-categories">${button('All types','category','','ghost '+(!category?'active':''))}${types.map(type=>button(esc(type.label),'category',type.id,'ghost '+(category===type.id?'active':''))).join('')}</div></section><label class="field"><span>Search activities</span><input type="search" data-decision-search value="${esc(query)}" placeholder="Find an activity"></label><div class="decision-grid" data-decision-grid>${cards()}</div><p data-decision-status role="status"></p>`);
    }
    function questionView(){
      const {question:q,game,attempt}=state;
      const choices=q.type==='tfng'?['TRUE','FALSE','NOT GIVEN']:q.type==='ynng'?['YES','NO','NOT GIVEN']:null;
      const prompt=field(q.question,attempt.answered,'question',q.original?'['+q.original+'] __________':'');selection=null;
      show(`<div class="row decision-top">${button('← Library','library')}<span class="grow"></span><span class="tag">${attempt.answered+1} / ${game.count}</span><span class="tag completed-tag">✓ ${attempt.score}</span></div><div class="progress"><div style="width:${100*attempt.answered/game.count}%"></div></div>
        ${toolbar()}<div class="decision-playing"><section class="panel"><div class="decision-source">${esc(q.source.replace(/ · PDF page \d+$/,''))}</div><h2>${choices?'Statement':'Question'}</h2><div class="decision-question">${prompt}</div>${q.limit?`<p class="notice">${esc(q.limit)}</p>`:''}<form data-decision-form>${choices?`<div class="decision-choices">${choices.map(choice=>`<label class="mode"><input type="radio" name="answer" value="${choice}" required> ${choice}</label>`).join('')}</div>`:`<div class="decision-inputs">${Array.from({length:q.blankCount},(_,i)=>`<label class="field"><span>${q.original?'Question '+q.original:'Answer'+(q.blankCount>1?' '+(i+1):'')}</span><input name="answer" type="text" required maxlength="100" autocomplete="off"></label>`).join('')}</div>`}<button type="submit" class="primary">Submit answer</button><p data-decision-status role="status"></p></form></section><section class="panel"><h2>Corresponding information</h2><p class="decision-evidence">${field(q.evidence,attempt.answered,"passage")}</p></section></div>`);
    }
    function feedbackView(){
      selection=null;
      const {game,attempt}=state;
      show(`<div class="row decision-top">${button('← Library','library')}<span class="grow"></span><span class="tag">${attempt.answered} / ${game.count}</span><span class="tag completed-tag">✓ ${attempt.score}</span></div>${toolbar()}${reviewCard(review,attempt.answered-1,field)}<div class="row">${button(attempt.completed?'View results':'Đã hiểu · Tiếp tục →','next','','primary')}</div><p data-decision-status role="status"></p>`);
    }
    async function next(){
      selection=null;
      state=await call('decisionState',{attemptId:state.attempt.id});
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
        else if(action==='library')await library();
        else if(action==='next')await next();
      }catch(error){status(error.message);}finally{busy=false;}
    },{signal:lifetime.signal});
    root.addEventListener('submit',async event=>{
      if(!event.target.matches('[data-decision-form]'))return;event.preventDefault();if(busy)return;
      busy=true;event.submitter.disabled=true;
      try{const response=await call('decisionAnswer',{attemptId:state.attempt.id,index:state.attempt.answered,values:new FormData(event.target).getAll('answer')});state.attempt=response.attempt;review=response.review;window.WhAnswerSound?.play(review.correct);feedbackView();}
      catch(error){status(error.message);}finally{busy=false;event.submitter.disabled=false;}
    },{signal:lifetime.signal});
    void library().catch(error=>show(`<div class="panel notice">${esc(error.message)}</div>${button('Retry','library')}`));
  }
  return {mount,unmount:()=>dispose()};
})();
