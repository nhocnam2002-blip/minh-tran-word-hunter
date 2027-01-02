'use strict';
(() => {
  const {topics,objective,missions,rules}=window.WhWordLesson;
  const classes=['Noun','Verb','Adjective','Adverb','Pronoun','Preposition','Conjunction','Article','Interjection'];
  const states=['Undetected','Uneasy','Curious','Suspicious','Critical','Identity Exposed'];
  const ranks={S:'Ghost Agent',A:'Elite Agent',B:'Skilled Agent',F:'Exposed'};
  const esc=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const bold=text=>esc(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  const number=n=>String(n).padStart(2,'0');
  const btn=(action,label,style='primary',disabled=false)=>`<button type="button" class="${style}" data-wc="${action}" ${disabled?'disabled':''}>${label}</button>`;
  const lamp=`<svg viewBox="0 0 440 176" class="wc-scene" aria-hidden="true">
    <defs>
      <linearGradient id="wc-light" x2="0" y2="1"><stop stop-color="#ffe4a0" stop-opacity=".75"/><stop offset="1" stop-color="#ffe4a0" stop-opacity="0"/></linearGradient>
      <linearGradient id="wc-suit" x2=".8" y2="1"><stop stop-color="#516d78"/><stop offset="1" stop-color="#283e50"/></linearGradient>
    </defs>
    <path d="M0 153H440V176H0z" fill="#d7ae75"/>
    <path d="M12 147h106m210-8h97m-408 26h110m191-2h86" stroke="#9c7148" stroke-width="3" opacity=".35"/>
    <g fill="#8da8ac" stroke="#47636b" stroke-width="2">
      <rect x="345" y="56" width="76" height="94" rx="5"/><path d="M346 86h74m-74 31h74"/>
      <path d="M372 68h22v7h-22zm0 31h22v7h-22zm0 31h22v7h-22z" fill="#f5dfb4"/>
    </g>
    <path d="M147 150V95q0-19 17-19h101q22 0 22 19v55" fill="#284149"/>
    <g class="wc-officer">
      <path fill="url(#wc-suit)" stroke="#233c4b" stroke-width="3" d="M135 154l8-32q8-18 54-25h38q52 6 58 25l9 32Z"/>
      <path fill="#faf3da" d="M191 100l25 47 25-47z"/><path fill="#243544" d="M207 110l7 8-4 17 6 12 7-12-5-17 7-8z"/>
      <path d="M190 101l-17 15 12 2-6 7 31 24zm53 0 17 15-12 2 6 7-31 24z" fill="#708e98"/>
      <path fill="#f7d184" d="M268 122l10 3v9l-10 7-10-7v-9z"/>
      <g class="wc-head">
        <rect x="175" y="28" width="82" height="80" rx="34" fill="#273947"/>
        <circle cx="175" cy="76" r="10" fill="#ce845a"/><circle cx="257" cy="76" r="10" fill="#ce845a"/>
        <path fill="#bd724e" d="M179 44h74l-2 50q0 8-10 14l-14 8h-22l-14-8q-10-6-10-14z"/>
        <path fill="#e7a26f" d="M180 44h72l-2 39-7 5-3 13-14 9h-20l-14-9-3-13-7-5z"/>
        <path fill="#6c392e" opacity=".4" d="M180 50h72l-2 21-27 8h-14l-27-8z"/>
        <path fill="#263945" d="M177 57h8l-2 24-6-9zm78 0h-8l2 24 6-9z"/>
        <g class="wc-face">
          <path fill="#a6513e" d="M235 53l5 1-5 24-6 16 3-19z"/>
          <path d="M231 86l6 2m-4-6 6 2" fill="none" stroke="#823f34" stroke-width="1.5"/>
          <path fill="#783c31" d="M186 65l25 8-4 9-15-2zm60 0-25 8 4 9 15-2z"/>
          <path fill="#ffedca" d="M188 69l21 6q-13 10-21-6zm56 0-21 6q13 10 21-6z"/>
          <g class="wc-eyes">
            <g fill="#151e23"><circle cx="200" cy="75" r="3.9"/><circle cx="232" cy="75" r="3.9"/></g>
            <path stroke="#ffdfae" stroke-width="2" stroke-linecap="round" d="M201 74h.1m32 0h.1"/>
          </g>
          <path class="wc-brows" d="M186 63l22 8m16 0 22-8" fill="none" stroke="#2c2221" stroke-width="6" stroke-linecap="square"/>
          <path fill="#b26343" d="M215 72l-6 13 6 3 8-3-4-1z"/>
          <path fill="#372525" d="M215 89q-12-5-22 9l15-4 8 1 8-1 15 4q-10-14-22-9z"/>
          <path fill="none" d="M206 101q10-6 20 0" stroke="#482a26" stroke-width="3" stroke-linecap="round"/>
          <path fill="#4d3730" d="M210 106h12l-2 7h-8z"/>
        </g>
        <path d="M174 50l-17-17q-5-6 4-10l48-14q7-2 14 0l48 14q9 4 4 10l-17 17" fill="url(#wc-suit)" stroke="#263a49" stroke-width="3"/>
        <path d="M174 45h84v7h-84z" fill="#efb953"/><path d="M174 52h84q-6 13-42 12t-42-12" fill="#203441"/>
        <path fill="#ffd682" d="M216 17l13 5-2 13-11 7-11-7-2-13z"/><path fill="#453236" d="M216 20q-13 10-5 13l4-1-2 5h6l-2-5 4 1q8-3-5-13z"/>
      </g>
    </g>
    <g fill="none" stroke="#344d53" stroke-width="7" stroke-linecap="round"><path d="M42 149l-14-78 55-37 17 12M19 150h54"/></g>
    <path fill="url(#wc-light)" d="M80 67l52-19 65 111H63Z"/><path d="M77 71q-3-38 19-40t38 18z" fill="#43857b" stroke="#315158" stroke-width="3"/><path d="M82 72l50-19" stroke="#ffda78" stroke-width="5"/>
    <path d="M117 150l-8-49h88l8 49z" fill="#5b747c" stroke="#304e54" stroke-width="3"/><circle cx="156" cy="127" r="6" fill="#bad3cc"/>
    <path d="M202 151h35" stroke="#304e54" stroke-width="4"/><path d="M306 126h14q8 12-10 14" fill="none" stroke="#faf1dd" stroke-width="5"/><rect x="281" y="119" width="30" height="32" rx="6" fill="#faf1dd"/>
  </svg>`;
  const glove=`<svg viewBox="0 0 106 105" aria-hidden="true">
    <path fill="#172c38" d="M6 105l14-43 43 8 12 35"/>
    <path d="M15 70l-4-35q0-7 7-6l6 18-5-32q1-9 10-5l8 28-5-33q4-9 11-2l10 31-3-23q4-11 11-3l10 40q15-20 23-14t-4 17L62 86z" fill="#253743" stroke="#13242d" stroke-width="3"/>
    <path d="M28 51l29-7 6 12-28 7zm-8 26 44 10" fill="#42555f" stroke="#596a71" stroke-width="3"/><path fill="#c5904b" d="M33 78l17 4-2 7-17-4z"/>
  </svg>`;
  function knowledge(){
    return `<article class="wc-lesson">
      <header class="wc-hero"><div><small>WORD · BÀI 1.0</small><h3>Word Classification</h3><p>${objective}</p></div>
        <div class="wc-index" aria-hidden="true"><b>Noun</b><b>Verb</b><b>Adjective</b><b>Adverb</b></div>
      </header>
      ${topics.map(({title,body},i)=>`<details class="wc-unit" ${i===0?'open':''}><summary>${title}</summary><div class="wc-copy">${body}</div></details>`).join('')}
    </article>`;
  }
  function library(progress){
    const done=progress.filter(p=>p.completed).length;
    const next=progress.find(p=>!p.completed);
    return `<header class="wc-hero wc-brief"><div><small>WORD CLASSIFICATION · OPERATION UNDERCOVER</small>
      <h3>Steal the Evidence</h3><p>Đánh cắp bằng chứng · ${done}/5 nhiệm vụ đã hoàn thành</p>
      ${next?btn('start-'+next.mission,(next.active||done?'Tiếp tục':'Bắt đầu')+' · Mission '+number(next.mission)):'<strong>✓ Đã hoàn thành chiến dịch</strong>'}</div>${lamp}</header>
      <details class="wc-unit"><summary>Luật chơi</summary><div class="wc-copy">${rules}
      <p>Chọn thẻ rồi chạm ngăn hoặc kéo thả. Khi có cảnh báo, giữ yên và đợi tín hiệu Safe. Không giới hạn thời gian đọc.</p>
      <p>Mỗi thẻ đúng ngay lần đầu được 10 XP. Bị phát hiện không tính là lỗi từ loại. Khi qua nhiệm vụ, Reasy chỉ cộng phần XP vượt kỷ lục cũ vào tài khoản học sinh.</p></div></details>
      <div class="wc-missions">${progress.map(p=>{
        const m=missions[p.mission-1];
        const status=p.completed?'✓ Hoàn thành · '+p.best.rank+' · '+p.best.xp+' XP':p.active?'Đang chơi':p.unlocked?p.last==='F'?'Thử lại':'Đã mở':'Khóa';
        const action=p.active?'Tiếp tục · '+p.secured+'/20':p.completed?'Chơi lại':p.last?'Thử lại':'Bắt đầu';
        return `<article class="wc-mission ${p.completed?'wc-done':p.unlocked?'wc-open':''}">
          <div class="wc-meta"><small>MISSION ${m.n}</small><b>${status}</b></div>
          <h4>${m.name}</h4><p>${m.vi}</p><div class="wc-stars" aria-label="${p.mission} sao">${m.brief.split(' · ')[0]}</div>
          <p>${m.brief.split(' · ')[1]}</p><p lang="en"><em>${esc(m.instruction)}</em></p><div class="wc-actions">
          ${btn('start-'+p.mission,p.unlocked?action:'Qua Mission '+number(p.mission-1),p.unlocked?'primary':'ghost',!p.unlocked)}
          ${p.last&&!p.active?btn('read-'+p.mission,'Báo cáo','ghost'):''}</div></article>`;
      }).join('')}</div>`;
  }
  function doubleAgent(f){
    return f?.pair?`<div class="wc-pair"><strong>Double Agent Found! · So sánh hai cách dùng</strong>${[f.card,f.pair].map(c=>`<p>${bold(c.text)} · ${c.answer}</p>`).join('')}</div>`:'';
  }
  function feedback(f,card){
    const title=f.type==='caught'?'The guard saw you!':f.type==='wrong'?'Incorrect classification. Suspicion +1.':'Evidence secured!'+(f.xp?' +10 XP':'');
    return `<section class="wc-feedback" role="status"><h3>${title}</h3>
      ${!f.card?'<p>'+bold(card.text)+'</p>':''}
      ${f.type==='caught'?'<p>Bị phát hiện khi chuyển tài liệu. Nghi ngờ tăng 1, điểm từ loại giữ nguyên.</p>':
      f.hint?'<p>Gợi ý · '+esc(f.hint)+'</p>':`<p>${bold(f.card.text)} · <b>${f.card.answer}</b></p><p>${esc(f.card.why)}</p>`}
      ${doubleAgent(f)}
      ${f.type==='caught'?'':window.WhWordHub.star('evidence:'+(f.card||card).key)}
      <div class="wc-next">${btn('continue',f.type==='correct'?'Thẻ tiếp theo':'Thử lại')}</div></section>`;
  }
  function report(r,mission,review){
    const grade=(correct,total)=>total?correct+'/'+total+' · '+Math.round(100*correct/total)+'%':'Chưa có dữ liệu';
    const failed=r.rank==='F';
    return `<section class="wc-report"><div class="wc-meta"><h3>${failed?'Identity exposed!':'Mission complete!'}</h3><b>${r.rank} · ${ranks[r.rank]}</b></div>
      ${!failed?'<p><b>Evidence secured!'+(r.feedback.xp?' +10 XP':'')+'</b> · '+bold(r.feedback.card.text)+' → '+esc(r.feedback.card.answer)+'</p><p>'+esc(r.feedback.card.why)+'</p>'+window.WhWordHub.star('evidence:'+r.feedback.card.key):''}
      ${doubleAgent(r.feedback)}
      <h4>Stealth Performance</h4>
      <p>Files ${r.secured}/20 · Bị bắt ${r.caught} lần · Phân loại sai ${r.wrong} lần · Suspicion ${r.caught+r.wrong}/5</p>
      <h4>Academic Performance</h4><p>Đúng lần đầu · ${grade(r.correct,r.total)} · ${r.xp}/200 XP</p>
      <div class="wc-stats">${r.groups.map(g=>`<div><b>${g.name}</b><span>${grade(g.correct,g.total)}</span></div>`).join('')}</div>
      ${review?r.mistakes.map(c=>`<article><p>${bold(c.text)}</p><p>Đã chọn <b>${c.pick}</b> → Đáp án <b>${c.answer}</b></p><p>${esc(c.why)}</p>${window.WhWordHub.star('evidence:'+c.key)}</article>`).join('')||'<p>Không có lỗi phân loại.</p>':''}
      <div class="wc-actions">${btn('review',review?'Ẩn chi tiết':'Review Mistakes','ghost')}
        ${btn('start-'+mission,'Retry','ghost')}${!failed&&mission<5?btn('start-'+(mission+1),'Mission '+number(mission+1)+' →'):btn('exit','Danh sách nhiệm vụ')}</div>
    </section>`;
  }

  function meter(suspicion,secured,xp){
    return `<div class="wc-meter"><b>Files ${number(secured)}/20</b><span>Suspicion ${suspicion}/5 · ${states[suspicion]}</span>
      <span class="wc-pips" aria-hidden="true">${[1,2,3,4,5].map(n=>'<i class="'+(n<=suspicion?'on':'')+'"></i>').join('')}</span><b>${xp} XP</b></div>`;
  }
  function board(play,mission){
    const {secured,card,feedback:f,wrong,caught,xp}=play;
    const suspicion=wrong+caught;
    return meter(suspicion,secured,xp)+`
      <div class="wc-office" data-alert="${suspicion}" data-phase="${f?'Paused':'Safe'}">
        ${lamp}<span class="wc-signal" role="status">${f?'Paused':'Safe'}</span>
        <div class="wc-track"><div></div></div>
      </div>
      ${f?feedback(f,card):`<div class="wc-desk">
        <div class="wc-document"><span class="wc-hand">${glove}</span>
          <button class="wc-file" type="button" aria-pressed="false"><small>CONFIDENTIAL · ${card.key}</small><span>${bold(card.text)}</span></button>
          <span class="wc-hand">${glove}</span>
        </div>
        <div class="wc-hint" role="status">Kéo thẻ hoặc chọn thẻ rồi chạm ngăn khi Safe.</div>
        <div class="wc-case">${classes.map((name,i)=>`<button type="button" data-bin="${name}" ${mission===1&&i>=4?'disabled':''}>${name}${mission===1&&i>=4?'<small>Khóa</small>':''}</button>`).join('')}</div>
      </div>`}`;
  }

  // Pointer capture keeps a stationary card in hand across the guard's turn.
  function interact(dialog,play,send){
    const file=dialog.querySelector('.wc-file'), office=dialog.querySelector('.wc-office');
    const signal=office.querySelector('.wc-signal'), track=office.querySelector('.wc-track div');
    const hint=dialog.querySelector('.wc-hint');
    const clock=play.clock, start=performance.now()-clock.elapsed;
    let pointer,selected=false,frame,last,over;
    function phase(){
      const t=(performance.now()-start)%(clock.safe+clock.warning+clock.watching);
      const [name,left,duration]=t<clock.safe?['Safe',clock.safe-t,clock.safe]:
        t<clock.safe+clock.warning?['Warning',clock.safe+clock.warning-t,clock.warning]:
        ['Watching',clock.safe+clock.warning+clock.watching-t,clock.watching];
      if(last!==name){
        signal.textContent=name;
        office.dataset.phase=last=name;
        hint.textContent=name==='Safe'?(selected?'Chọn ngăn phù hợp.':'Kéo thẻ hoặc chọn thẻ rồi chạm ngăn khi Safe.'):
          name==='Warning'?'Dừng tay. Bảo vệ sắp quay lại.':'Giữ yên thẻ, bạn vẫn có thể đọc.';
      }
      track.style.transform='scaleX('+left/duration+')';
      return name;
    }
    function tick(){phase();frame=requestAnimationFrame(tick);}
    tick();
    function reset(){
      const id=pointer?.id;
      pointer=null;
      if(id!=null&&file.hasPointerCapture(id))file.releasePointerCapture(id);
      file.style.transform='';
      file.classList.remove('moving');
      over?.classList.remove('over');
      over=null;
    }
    function move(bin){
      const state=phase();
      reset();
      if(state==='Warning')return;
      if(state==='Watching')send({caught:true});
      else if(bin&&!bin.disabled)send({pick:bin.dataset.bin});
    }
    const controller=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
    on(file,'pointerdown',e=>{
      if(e.button!==0||!e.isPrimary)return;
      file.setPointerCapture(e.pointerId);
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
    });
    on(file,'pointermove',e=>{
      if(!pointer||pointer.id!==e.pointerId)return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      if(Math.hypot(dx-pointer.dx,dy-pointer.dy)<5)return;
      const state=phase();
      if(state==='Watching'){move();return;}
      if(state==='Warning')return;
      Object.assign(pointer,{dx,dy,moving:true});
      file.classList.add('moving');
      file.style.transform='translate('+dx+'px,'+dy+'px) scale(.68)';
      over?.classList.remove('over');
      over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-bin]:enabled');
      over?.classList.add('over');
    });
    function select(){
      selected=!selected;
      file.setAttribute('aria-pressed',String(selected));
      last=null;phase();
    }
    on(file,'pointerup',e=>{
      if(!pointer||pointer.id!==e.pointerId)return;
      if(pointer.moving){
        const bin=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-bin]:enabled');
        if(bin)move(bin);else reset();
      }else{reset();select();}
    });
    on(file,'lostpointercapture',reset);
    on(file,'pointercancel',reset);
    on(file,'click',e=>{if(e.detail===0)select();});
    on(dialog,'click',e=>{
      const bin=e.target.closest('[data-bin]:enabled');
      if(!bin)return;
      if(selected)move(bin);else hint.textContent='Chọn tài liệu trước khi xếp vào vali.';
    });
    return ()=>{cancelAnimationFrame(frame);controller.abort();reset();};
  }

  let dispose;
  function unmount(){dispose?.();dispose=null;}
  function mount(root,{section,api}){
    unmount();
    if(section==='Knowledge'){root.innerHTML=knowledge();return;}
    const dialog=document.createElement('dialog');
    dialog.className='wc-dialog';
    dialog.setAttribute('aria-label','Steal the Evidence');
    root.innerHTML='<div class="wc-library"></div>';
    const list=root.firstElementChild;
    root.append(dialog);
    let current,busy=false,closed=false,review=false,stop;
    function clean(){stop?.();stop=null;}
    function exit(){
      clean();
      dialog.close();
      dialog.replaceChildren();
      if(current)root.querySelector('[data-wc="start-'+current.mission+'"]')?.focus();
    }
    function show(){
      clean();
      const {mission,play,report:result}=current;
      const m=missions[mission-1];
      const exposed=!play&&result.rank==='F';
      dialog.innerHTML=`<header class="wc-top"><div><small>MISSION ${m.n} · ${m.vi}</small><h3>${m.name}</h3></div>${btn('exit','← Missions','ghost tiny')}</header>
        ${play?board(play,mission):`${exposed?'<div class="wc-office" data-alert="5" data-phase="Watching">'+lamp+'</div>':''}${report(result,mission,review)}`}`;
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
      if(play&&!play.feedback){
        stop=interact(dialog,play,payload=>request('move',mission,{key:play.card.key,...payload}));
        dialog.querySelector('.wc-file').focus({preventScroll:true});
        if(current.warning)dialog.querySelector('.wc-hint').textContent='Chưa xếp thẻ. Hãy đợi Safe rồi thử lại.';
      }else{
        const target=dialog.querySelector('[data-wc="continue"], [data-wc="review"]');
        target?.focus({preventScroll:true});
        if(review)dialog.querySelector('.wc-report article')?.scrollIntoView({block:'nearest'});
      }
    }
    async function request(op,mission,extra){
      if(busy||closed)return;
      busy=true;
      clean();
      const area=dialog.open?dialog:list;
      area.setAttribute('aria-busy','true');
      if(!current)list.innerHTML='<p role="status">Đang tải tiến độ…</p>';
      try{
        const response=await api('decoderEvidence',{op,mission,revision:current?.revision,...extra},true);
        if(closed)return;
        current=response;
        review=false;
        if(!response.play||!dialog.open)list.innerHTML=library(response.progress);
        if(response.play||response.report)show();
        else if(dialog.open)exit();
      }catch(error){
        if(closed)return;
        if(dialog.open)exit();
        current=null;
        list.innerHTML=`<div class="panel" role="alert"><p>${esc(error.message)}</p>${btn('reload','Tải lại tiến độ')}</div>`;
      }finally{
        area.removeAttribute('aria-busy');
        busy=false;
      }
    }
    function handle(e){
      const button=e.target.closest('[data-wc]');
      if(!button||busy)return;
      const [op,value]=button.dataset.wc.split('-');
      if(op==='exit'){exit();list.innerHTML=library(current.progress);list.querySelector('[data-wc="start-'+current.mission+'"]')?.focus();return;}
      if(op==='review'){review=!review;show();return;}
      if(op==='reload'){request('list');return;}
      request(op,value?Number(value):current.mission);
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)dialog.querySelector('[data-wc="exit"]').click();});
    root.addEventListener('click',handle);
    dispose=()=>{closed=true;clean();root.removeEventListener('click',handle);dialog.close();dialog.remove();};
    request('list');
  }
  window.WhWordEvidence={mount,unmount,glove,lamp};
})();
