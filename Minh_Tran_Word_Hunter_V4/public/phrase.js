'use strict';

window.WhPhrase=(()=>{
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=n=>String(n).padStart(2,'0');
  const btn=(op,text,cls='primary')=>`<button type="button" data-np="${op}" class="${cls}">${text}</button>`;
  const hub=window.WhWordHub;
  const badge=`<span class="wc-index" aria-hidden="true"><b>the</b><b>key</b><b>to</b><b>success</b></span>`;
  const brief='Nhận diện danh từ trung tâm, tách các lớp bổ nghĩa và dịch đúng cả cụm trong ngữ cảnh.';
  function knowledge(root,edition){
    const {intro,road,units}=window.WhPhraseLesson;
    const catalog=()=>`<div class="wc-lesson wf-choices">
      <button type="button" class="wc-hero wf-choice" data-np="lesson">
      <span class="wf-text"><small>PHRASE · BÀI 2</small><b>Noun Phrase</b><span>${brief}</span><strong>10 bài · Mở bài học →</strong></span>${badge}</button></div>`;
    const lesson=()=>`${btn('back','← Danh sách bài học','ghost tiny wf-back')}
      <article class="wc-lesson np-lesson">
      <header class="wc-hero"><div><small>PHRASE · BÀI 2</small><h3>Noun Phrase · Cụm danh từ</h3><p>${brief}</p></div>${badge}</header>
      <div class="wc-unit wc-copy">${intro}</div>
      <details class="wc-unit"><summary>Lộ trình · 10 bài học</summary><div class="wc-copy">${road}</div></details>
      ${units.map(({id,title,body})=>`<details class="wc-unit" data-unit="${id}" ${id==='start'?'open':''}>
      <summary>${esc(title)}</summary><div class="wc-copy">${body}${btn('top','↑ Lộ trình','ghost tiny')}</div></details>`).join('')}
      <div class="wc-actions"><button type="button" data-lab="Game" class="primary">Luyện tập · The Mastermind Files →</button></div></article>`;
    function click(e){
      const op=e.target.closest('[data-np]')?.dataset.np;
      const link=e.target.closest('a[href^="#"]');
      if(op==='back'||op==='lesson'){
        root.innerHTML=op==='back'?catalog():lesson();
        if(op==='lesson'&&edition)window.WhKnowledgeEditor.decorate(root,edition,'phrase');
        if(op==='back'&&edition)window.WhKnowledgeEditor.catalog(root,edition);
        root.querySelector('button').focus({preventScroll:true});
        if(root.getBoundingClientRect().top<0)root.scrollIntoView();
      }else if(link||op==='top'){
        e.preventDefault();
        const target=link?root.querySelector('[data-unit="'+link.hash.slice(1)+'"]'):root.querySelector('details');
        if(!target)return;
        target.open=true;target.querySelector('summary').focus({preventScroll:true});target.scrollIntoView();
      }
    }
    root.innerHTML=catalog();
    if(edition)window.WhKnowledgeEditor.catalog(root,edition);
    root.addEventListener('click',click);
    return ()=>root.removeEventListener('click',click);
  }

  const portrait='<img class="np-portrait" src="/mastermind-portrait.webp" width="128" height="128" alt="Chân dung ông trùm">';
  const silhouette=`<svg viewBox="0 0 100 100" aria-hidden="true">
    <path fill="#16252e" d="M5 100v-8q1-9 27-18l2-11 3-2-2-7q-6-2-7-14l2-2-1-12Q29 5 50 5t21 21l-1 12 2 2q-1 12-7 14l-2 7 3 2 2 11q26 9 27 18v8z"/>
    <path fill="#2c414d" d="M20 100l17-16-5-10 18 26 18-26-5 10 17 16z"/></svg>`;
  const art=spot=>`<svg class="np-art" viewBox="0 0 260 126" aria-hidden="true">
    <g transform="translate(27 2) rotate(-5 103 60)">
      <path fill="${spot?'#426f82':'#94603e'}" d="M0 14Q0 5 10 5H75L94 20H200Q210 20 210 30V110H0Z"/>
      <rect x="6" y="24" width="198" height="88" rx="5" fill="#fff7df"/>
      ${spot?[30,81,132].map(x=>`<svg x="${x}" y="34" width="50" height="50">${silhouette}</svg>`).join('')+
        '<path stroke="#d1af7f" stroke-width="4" d="M25 91H188M25 100H105"/>':
        '<path stroke="#d1af7f" stroke-width="5" d="M22 40H164M22 54H136M22 68H87"/><rect x="20" y="77" width="170" height="25" rx="4" fill="#253f4d"/><path stroke="#ffda88" stroke-dasharray="10 8" stroke-width="5" d="M29 90H184"/>'}
      <path stroke="#b8682f" stroke-width="14" stroke-linecap="round" d="M183 73l37 48"/>
      <circle cx="166" cy="57" r="34" stroke="#264655" stroke-width="8" fill="#75d5ef" fill-opacity=".3"/>
      <path stroke="#fff" stroke-linecap="round" stroke-width="5" fill="none" d="M146 54q4-15 18-18"/>
    </g></svg>`;

  function catalog(progress){
    return `<div class="wc-lesson wf-choices np-games">
      <header class="wf-operation"><img src="/mastermind-files.webp" width="2172" height="724" alt="The Mastermind Files">${btn('stars','★ Starred Zone','ghost')}</header>
      ${progress.map(({key,title,done,won,unlocked,missions},i)=>`<button class="wc-hero wf-choice ${i?'wf-gold':''}" type="button" data-np="${key}" ${unlocked?'':'disabled'}>
      <span class="wf-text"><small>GAME 0${i+1} · ${i?'ĐỊNH DANH':'XÁC ĐỊNH'} ÔNG TRÙM</small>
      <b>${esc(title)}</b><span>${i?'Đã có chân dung nhưng tên thật vẫn bị che. Ghép đúng 5 thẻ dịch để mở một chữ cái.':'USB chứa 45 cụm từ. Mỗi từ là một nghi phạm. Tìm danh từ trung tâm để nhận diện người đứng đầu đường dây.'}</span>
      <span class="np-trail">${missions.map(({title},m)=>`<span class="${done>=(m+1)*15?'np-cleared':''}">${done>=(m+1)*15?'✓':num(m+1)} ${esc(title)}</span>`).join('')}</span>
      <strong>${!unlocked?'Hoàn thành Game 01 để mở':(won?'✓ Đã hoàn thành · ':'')+(done===45?'Xem kết quả':done?'Tiếp tục · '+done+'/45':'3 nhiệm vụ · Vào game')+' →'}</strong></span>
      ${art(!i)}</button>`).join('')}
      <p class="np-rules">Không giới hạn thời gian. Mỗi game cho phép sai 5 lần trong cả 3 nhiệm vụ. Sai lần thứ 6, bạn sẽ chơi lại riêng game đó.</p></div>`;
  }
  function board(p){
    return `<div class="np-board ${p.done===45?'np-final':''}"><div class="np-pinboard">
      <div class="np-map" aria-hidden="true"></div><div class="np-note" aria-hidden="true"></div>
      <div class="np-photo np-suspect" aria-hidden="true">${silhouette}</div>
      <div class="np-photo np-suspect np-right" aria-hidden="true">${silhouette}</div>
      <svg class="np-threads" viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="1" d="M77 48L206 30 300 102M116 118L300 20M524 37L397 117 300 20M501 118L300 47"/>
        ${[[77,48],[206,30],[116,118],[524,37],[397,117],[501,118]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/>`).join('')}
      </svg><div class="np-photo np-boss">${portrait}</div></div>
      <div class="np-name" aria-label="Đã mở ${Math.floor(p.done/5)} trên 9 chữ">${[...p.name].map((c,i)=>`<b class="${p.solved&&p.done===5*(i+1)?'np-flip':''}">${c}</b>`).join('')}</div></div>`;
  }
  function options(p,spot){
    return p.options.map((text,i)=>{
      const miss=p.missed.includes(i),ok=p.feedback?.correct===i;
      return `<button type="button" class="np-option ${miss?'np-wrong':ok?'np-right-answer':''}" data-pick="${i}" ${miss||p.solved?'disabled':''}>
        ${spot?ok?portrait:silhouette:''}<span><b>${spot?num(i+1):'ABC'[i]}</b> ${esc(text)}</span>
        ${miss?'<i aria-label="Sai">✕</i>':''}</button>`;
    }).join('');
  }
  function highlight(text,term,tag){
    const at=text.indexOf(term);
    return at<0?esc(text):esc(text.slice(0,at))+'<'+tag+'>'+esc(term)+'</'+tag+'>'+esc(text.slice(at+term.length));
  }
  const fifth='Bạn đã dùng hết 5 lượt sai. Sai thêm một lần, bạn sẽ phải chơi lại game này.';
  function response(p,spot){
    if(!p.solved)return `<div role="status" class="np-hint">${p.clue?'<p>'+esc(p.clue)+'</p>':''}${p.errors===5?'<b>'+fifth+'</b>':''}</div>`;
    const f=p.feedback;
    const meaning=spot?esc(f.meaning):highlight(f.meaning,f.emphasis,'strong');
    const final=p.done===45;
    return `<section class="np-feedback" role="status">
      ${final&&!spot?`<div class="np-stamp">IDENTITY CONFIRMED · ĐÃ ĐỊNH DANH ÔNG TRÙM</div>
         <p>“Ta biết hắn là ai rồi. Giờ hãy tìm xem hắn đã ra lệnh cho ai, ai thực hiện và chuyện gì xảy ra sau đó.”</p>`:
        `<div class="np-stamp">${spot?'ĐÃ XÁC ĐỊNH':'ĐÃ GHÉP THẺ'}</div>`}
      ${!spot&&p.done%5===0?'<p class="np-reveal">Đã mở chữ thứ '+(p.done/5)+' · <b>'+esc(p.name[p.done/5-1])+'</b></p>':''}
      <p>${spot?'Vị trí '+(f.correct+1)+' · ':''}<strong>${esc(f.head)}</strong> · ${meaning}</p>
      <p>${esc(f.reason)} <button class="ghost tiny" type="button" data-np="reference">${esc(f.lesson)} ↗</button></p>
      <div class="np-reference wc-lesson" hidden></div>
      ${p.finish&&!(final&&!spot)?'<p><b>✓ '+esc(p.finish)+'</b></p>':''}
      ${hub.star(p.game+':'+p.i)}
      <div class="np-actions">${final?btn(spot?'unmask':'sentence',spot?'Game 02 · Unmask the Mastermind →':'Mở hồ sơ tiếp theo · Sentence Level →')+btn('restart','Chơi lại game này','ghost'):btn('next',p.finish?'Nhiệm vụ tiếp theo →':'Câu tiếp theo →')}</div></section>`;
  }

  function play(data){
    const p=data.play,spot=p.game==='spot',meta=data.progress.find(g=>g.key===p.game);
    const m=Math.floor(p.i/15),mission=meta.missions[m];
    const title=`<header class="wc-top">
      <div><small>${esc(meta.title)} · MISSION ${num(m+1)}</small><h3>${esc(mission.title)} · ${esc(mission.subtitle)}</h3></div>
      ${btn('close','← Game','ghost tiny')}</header>
      <div class="np-meter"><b>Câu ${num(p.i%15+1)}/15</b><progress max="45" value="${p.done}" aria-label="Tiến độ"></progress><span>${p.done}/45</span>
      <b>${p.errors>5?'6 lỗi':'Lỗi '+p.errors+'/5'}</b></div>`;
    if(p.errors>5)return title+`<section class="np-end" role="alert"><div class="np-stamp">GAME OVER</div>
      <h3>Lộ danh tính điều tra viên. Hồ sơ đã bị khoá. Chơi lại để tiếp tục truy tìm ông trùm.</h3>
      <p>Đã hoàn thành ${p.done}/45 câu.</p>${btn('restart','Chơi lại game này')}</section>`;
    const instruction=spot?'Chọn danh từ trung tâm của cả cụm.':'Chọn thẻ tên dịch đúng toàn bộ cụm. Giữ nguyên điều mà cụm đang gọi tên.';
    return title+`<div class="np-case">
      ${spot?'':board(p)}
      <div class="np-intro"><p>${instruction}</p>
      ${p.i%15===0?'<span>'+esc(p.tip)+'</span>':''}
      <h2 lang="en">${p.solved&&!spot?highlight(p.phrase,p.feedback.head,'u'):esc(p.phrase)}</h2>
      ${p.context?'<span>Ngữ cảnh · '+esc(p.context)+'</span>':''}</div>
      <div class="${spot?'np-wall':'np-desk'}" role="group" aria-label="${instruction}">${options(p,spot)}</div>
      ${response(p,spot)}</div>`;
  }
  function game(root,api,openSentence){
    const release=hub.connectStars(root,api);
    const panel=document.createElement('div'),dialog=document.createElement('dialog');
    dialog.className='wc-dialog np-dialog';dialog.setAttribute('aria-label','The Mastermind Files');
    root.replaceChildren(panel,dialog);
    let active=true,busy=false,data;
    function close(){
      if(!active||busy)return;
      dialog.close();
      panel.innerHTML=catalog(data.progress);
      panel.querySelector('[data-np="'+data.play.game+'"]').focus({preventScroll:true});
    }
    async function send(op,game,choice){
      if(busy)return;
      busy=true;dialog.setAttribute('aria-busy','true');
      if(!dialog.open)panel.setAttribute('aria-busy','true');
      const previous=dialog.scrollTop;
      try{
        const result=await api('decoderPhrase',{op,game,choice,revision:data?.revision},true);
        if(!active)return;
        data=result;
        if(op==='list'){
          panel.innerHTML=catalog(data.progress);
          return;
        }
        dialog.innerHTML=play(data);
        if(!dialog.open)dialog.showModal();
        const focus=dialog.querySelector('[data-np=next],.np-actions button,.np-end button,[data-pick]:not(:disabled)');
        focus?.focus({preventScroll:true});
        if(op!=='pick')dialog.scrollTop=0;
        else{
          dialog.scrollTop=previous;
          const notice=dialog.querySelector('.np-feedback,.np-hint,.np-end');
          if(notice&&notice.getBoundingClientRect().bottom>innerHeight)notice.scrollIntoView({block:'nearest'});
          if(data.play.game==='unmask'&&data.play.done===45)dialog.scrollTop=0;
        }
      }catch(err){
        if(!active)return;
        const view=dialog.open?dialog:panel;
        view.innerHTML=`<div role="alert" class="np-end"><p>${esc(err.message)}</p>${btn(dialog.open?'refresh':'list','Tải lại hồ sơ')}</div>`;
      }finally{
        busy=false;dialog.removeAttribute('aria-busy');panel.removeAttribute('aria-busy');
      }
    }
    function click(e){
      const b=e.target.closest('button[data-np],button[data-pick]');
      if(!b||busy||b.disabled)return;
      const op=b.dataset.np,p=data?.play;
      if(b.hasAttribute('data-pick'))return send('pick',p.game,Number(b.dataset.pick));
      if(op==='spot'||op==='unmask')return send('open',op);
      if(op==='refresh')return send('open',p.game);
      if(op==='close')return close();
      if(op==='sentence'){dialog.close();openSentence();return;}
      if(op==='reference'){
        const box=dialog.querySelector('.np-reference');
        box.hidden=!box.hidden;b.setAttribute('aria-expanded',String(!box.hidden));
        if(!box.hidden){
          const unit=window.WhPhraseLesson.units.find(x=>x.title.startsWith(p.feedback.lesson.replace('Bài ','')+'.'));
          box.innerHTML=`<div class="wc-unit wc-copy"><h4>${esc(unit.title)}</h4>${unit.body}</div>`;
          box.scrollIntoView({block:'start'});
        }
        return;
      }
      if(op==='stars'){
        panel.innerHTML=btn('back','← Danh sách game','ghost tiny wf-back')+'<div data-lab-saved></div>';
        hub.openStars();return;
      }
      if(op==='back'){panel.innerHTML=catalog(data.progress);return;}
      return send(op,p?.game);
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    root.addEventListener('click',click);
    panel.innerHTML='<p role="status">Đang tải hồ sơ…</p>';void send('list');
    return ()=>{active=false;release();root.removeEventListener('click',click);dialog.close();};
  }
  return {mount(root,{section,api,openSentence,edition}){
    return section==='Knowledge'?knowledge(root,edition):game(root,api,openSentence);
  }};
})();
