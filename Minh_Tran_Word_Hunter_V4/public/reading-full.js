'use strict';
window.WhReadingFull=({root,esc,button,readingCover,displayTitle,time,call,notice})=>{
  const plan=window.WhReadingPlan;
  const shortTitle=t=>displayTitle(t.title.startsWith(t.source+' – ')?t.title.slice(t.source.length+3):t.title);
  function catalog(tests,completed=[]){
    return plan.papers(tests).map(p=>{
      const search=[p.label,p.label.replace('Orange','CAM'),...p.sections.map(s=>s.title+' '+s.source)].join(' ').toLowerCase();
      const count=p.sections.reduce((n,t)=>n+t.count,0);
      return `<article class="panel rf-card" data-read-category="${p.category}" data-read-search-text="${esc(search)}">
        <header><h3>${esc(p.label)}</h3>${completed.includes('full-'+p.id)?'<span class="tag completed-tag">✓ Completed</span>':''}</header>
        <div class="rf-list">${p.sections.map((s,i)=>`<div>${readingCover(s)}<b>P${i+1}</b><span title="${esc(shortTitle(s))}">${esc(shortTitle(s))}</span></div>`).join('')}</div>
        <footer><span>${count} questions</span>${button('Set up test','full-setup',p.id,'primary')}</footer></article>`;
    }).join('');
  }
  function setup(id){
    const minutes=(label,name,value,min=1)=>`<label>${label}<input required type="number" name="${name}" value="${value}" min="${min}" max="180" step="1" inputmode="numeric"></label>`;
    const dialog=document.createElement('dialog');
    dialog.className='rf-dialog';dialog.setAttribute('aria-labelledby','rf-title');
    dialog.innerHTML=`<form data-full-start="${esc(id)}">
      <header><div><small>FULL TEST</small><h2 id="rf-title">${esc(plan.identity(id).label)}</h2></div><button type="button" class="ghost" aria-label="Close" data-rf-close>×</button></header>
      <div class="rf-options">${['Exam','Strategy'].map((m,i)=>`<label><input type="radio" name="mode" value="${m.toLowerCase()}" ${i?'':'checked'}> ${m} mode</label>`).join('')}</div>
      <div data-exam><h3>60 minutes · 3 passages</h3><p>Move freely between passages. Each 20-minute timer is a guide. Spare time rolls into the next passage. Only the total timer ends your test.</p></div>
      <fieldset data-strategy hidden disabled><legend>Time in minutes</legend>
        <div class="rf-minutes">${minutes('Total','total',55,3)}${[15,18,22].map((m,i)=>minutes('P'+(i+1),'p'+i,m)).join('')}</div>
        <p data-split role="status"></p>
        <label class="rf-lock"><input type="checkbox" name="rollover" checked> Time Rollover</label>
        <p>Carry unused time into the next passage.</p>
        <label class="rf-lock"><input type="checkbox" name="lock"> Lock each passage when its timer ends</label>
        <p data-rule></p>
      </fieldset>
      <p class="rf-hint">Once you finish every question in a passage, its timer stops when you answer in the next passage or stay there for over a minute.</p>
      <p data-rf-error role="alert"></p><button type="submit" class="primary">Start full test</button>
    </form>`;
    root.append(dialog);
    const form=dialog.querySelector('form');
    dialog.querySelector('[data-rf-close]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    form.addEventListener('input',()=>validate(form));
    validate(form);
    dialog.showModal();
  }
  function validate(form){
    const fields=form.elements,mode=fields.mode.value,exam=mode==='exam';
    const group=form.querySelector('[data-strategy]');
    group.hidden=group.disabled=exam;form.querySelector('[data-exam]').hidden=!exam;
    const total=fields.total.valueAsNumber,minutes=[0,1,2].map(i=>fields['p'+i].valueAsNumber);
    const lock=fields.lock.checked,config={mode,total,minutes,lock,rollover:fields.rollover.checked};
    const sum=minutes.reduce((a,b)=>a+b,0),valid=plan.valid(config);
    const split=form.querySelector('[data-split]');
    split.classList.toggle('rf-invalid',!valid);
    split.textContent=!group.querySelector(':invalid')?
      valid?`✓ ${sum} of ${total} minutes allocated`:`${sum} of ${total} minutes allocated. ${sum<total?'Add':'Remove'} ${Math.abs(sum-total)} min.`:
      'Use whole minutes. Total must be 3–180 and each passage needs at least one minute.';
    form.querySelector('[data-rule]').textContent=lock?
      'Closed passages cannot be edited. The test submits when P3 ends.':
      'You can revisit all passages and use any spare time for review until the total timer ends.';
    form.querySelector('[type="submit"]').disabled=!valid;
    return valid?(exam?{mode}:config):null;
  }
  function session(data,{active,paint,finish,now,sync}){
    const sections=data.test.sections;
    let offset=0;
    const drafts=sections.map((s,i)=>{
      const start=offset;offset+=s.questions.length;
      const answers=data.answers.slice(start,offset);
      const items=data.result?.items.slice(start,offset);
      return {answers,annotations:data.marks[i],start,currentQuestion:Math.max(0,answers.findIndex(a=>!a.trim())),
        result:items?{items,total:items.length,score:items.filter(q=>q.correct).length,
          seconds:Math.floor((data.full.closed[i]?.ms??(data.full.stage===i?Math.max(0,data.attempt.submittedAt-data.full.started):0))/1000)}:null};
    });
    let planState=data.full,view=planState.view,revision=data.revision,queue=Promise.resolve(),timeout;
    let pending=false,retryAfter=0,changing=false,handoverSaving=false;
    const count=d=>d.answers.filter(a=>a.trim()).length;
    function header(){
      return `<div class="rf-head"><div class="rf-clocks" role="timer"><div>Total<strong data-reading-clock></strong></div><div><span data-pace-label></span><strong data-pace></strong></div></div>
        <div class="rf-heading"><b>${esc(data.test.source)} · P${view+1} · ${esc(shortTitle(sections[view]))}</b><small data-rf-status role="status"></small></div>
        <div class="row">${button('⛶ Fullscreen','fullscreen')}${button('← Library','library')}</div></div>`;
    }
    function navigation(buttons){
      return `<nav class="read-question-nav rf-nav" aria-label="Question navigation">
        <div class="rf-passages">${sections.map((s,i)=>button('P'+(i+1),'full-passage',String(i))).join('')}</div>
        <div class="read-nav-buttons">${buttons}</div><button type="submit" class="primary read-submit" form="read-studio-answers">Submit test</button></nav>`;
    }
    function counts(){
      root.querySelectorAll('[data-read="full-passage"]').forEach((btn,i)=>{
        const locked=plan.locked(planState,i),d=drafts[i];
        btn.disabled=locked;
        btn.setAttribute('aria-pressed',String(i===view));
        const label='P'+(i+1)+' · '+count(d)+'/'+d.answers.length;
        btn.textContent=(locked?'🔒 ':'')+label;
        btn.setAttribute('aria-label',label+(locked?', locked':''));
      });
    }
    function status(message){
      const el=root.querySelector('[data-rf-status]');
      const extra=planState.closed.at(-1)?.rollover;
      if(el)el.textContent=message+(extra?' · +'+time(Math.ceil(extra/1000))+' carried over':'');
    }
    function tick(){
      if(!active())return;
      const t=now(),p=plan.advance(planState,Math.min(data.deadline,t));
      const expired=t>=data.deadline||(p.stage===3&&p.lock);
      const seconds=end=>time(Math.max(0,Math.ceil((end-t)/1000)));
      root.querySelector('[data-reading-clock]').textContent=seconds(data.deadline);
      root.querySelector('[data-pace-label]').textContent=p.stage<3?'P'+(p.stage+1):p.lock?'P3':'Review';
      root.querySelector('[data-pace]').textContent=p.stage<3?seconds(p.ends):'0:00';
      const blocked=expired||plan.locked(p,view)||changing;
      root.querySelector('.read-workbench').inert=blocked;
      root.querySelector('.rf-nav').inert=blocked;
      if(!changing&&!pending&&t>=retryAfter&&(expired||p.stage!==planState.stage)){
        pending=true;
        save().catch(report).finally(()=>{pending=false;});
      }
    }
    function report(error){
      if(!active())return;
      retryAfter=now()+3000;
      status('Save failed');
      notice(error.message,'error');
    }
    // Send a snapshot in navigation order. Acknowledgements must never overwrite
    // newer typing. Only closed sections take the server's answers unconditionally.
    function save(target=view,submit=false){
      clearTimeout(timeout);
      const answers=drafts.flatMap(d=>d.answers),marks=drafts.map(d=>d.annotations.slice());
      const send=async()=>{
        if(!revision)return;
        if(active())status('Saving…');
        const response=await call(submit?'readingSubmit':'readingDraft',{attemptId:data.attempt.id,revision,answers,marks,view:target});
        if(response.status==='finished'){
          revision=null;clearTimeout(timeout);
          if(active())finish(response);
          return;
        }
        revision=response.revision;
        if(!active())return;
        sync(response.serverNow);
        planState=response.full;
        for(const [i,d] of drafts.entries()){
          if(plan.locked(planState,i))d.answers=response.answers.slice(d.start,d.start+d.answers.length);
        }
        if(view!==planState.view){
          view=planState.view;
          paint(sections[view],drafts[view]);
        }
        counts();tick();
        status(planState.stage===3?'Review time':planState.since!==null?'Next passage open · timer pending':
          planState.mode==='exam'?'Exam mode · Saved':planState.lock?'Strategy · Lock on · Saved':'Strategy · Saved');
      };
      const result=queue.then(send);
      queue=result.catch(()=>{});
      return result;
    }
    function schedule(){
      clearTimeout(timeout);
      if(!handoverSaving&&planState.since!==null&&drafts[view].answers.some(a=>a.trim())){
        handoverSaving=true;
        void save().catch(report).finally(()=>{handoverSaving=false;});
      }else timeout=setTimeout(()=>void save().catch(report),250);
    }
    async function change(target,submit=false){
      if(changing||(!submit&&(target===view||plan.locked(planState,target))))return;
      changing=true;tick();
      try{await save(target,submit);}
      finally{changing=false;tick();}
    }
    function reviewNav(selected){
      return `<div class="rf-review">${drafts.map((d,i)=>button(`P${i+1} · ${d.result.score}/${d.result.total} · ${time(d.result.seconds)}`,'full-review',String(i),i===selected?'primary':'ghost')).join('')}</div>`;
    }
    return {header,navigation,counts,tick,save,schedule,change,reviewNav,data,
      section:i=>({...data,test:sections[i],annotations:drafts[i].annotations,result:drafts[i].result}),
      open:()=>{paint(sections[view],drafts[view]);status(planState.mode==='exam'?'Exam mode · 20 min per passage suggested':planState.lock?'Strategy · Lock on':'Strategy · Lock off');}};
  }
  return {catalog,setup,validate,session};
};
