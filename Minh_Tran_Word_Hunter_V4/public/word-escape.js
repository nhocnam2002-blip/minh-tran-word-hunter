'use strict';
(() => {
  const {topics,groups,pairs,clues,missions,source}=window.WhConfusedLesson;
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const rich=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
  const pad=n=>String(n).padStart(2,'0');
  const timer=ms=>pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60);
  const button=(op,label,style='primary')=>`<button type="button" class="${style}" data-ex="${op}">${label}</button>`;
  const tags='<span class="wc-index" aria-hidden="true"><b>adopt</b><b>adapt</b><b>imply</b><b>infer</b></span>';
  const art=`<svg class="ex-art" aria-hidden="true" viewBox="0 0 300 150">
    <path fill="#c49888" d="M11 138 55 28h190l44 110Z"/>
    <path fill="#435965" d="M28 138 62 34h176l34 104Z"/>
    <path fill="#253845" d="M54 138V49h192v89Z"/>
    <path fill="#738591" d="M68 138V66h70v72Zm94 0V66h70v72Z"/>
    <path stroke="#99b5bd" stroke-width="4" d="M77 134V74h53v60m40 0V74h53v60"/>
    <path stroke="#ffda83" stroke-width="6" d="M77 57h53m40 0h53"/>
    <path fill="#e66947" d="M136 28v-5a14 14 0 0 1 28 0v5Z"/>
    <path stroke="#de7253" stroke-width="3" d="m126 8 6 6m36 0 6-6M116 23h12m44 0h12"/>
    <path stroke="#fff1b8" stroke-width="5" fill="none" d="m107 95-10 10 10 10m86 0 10-10-10-10"/>
    <path stroke="#344f59" stroke-width="6" stroke-linecap="round" d="M8 139h284"/></svg>`;
  function catalog(game){
    return `<button type="button" class="wc-hero wf-choice ex-peach" data-word-open="confused">
      <span class="wf-text"><small>${game?'GAME 03 · COMMONLY CONFUSED WORDS':'WORD · BÀI 1.1.2'}</small>
      <b>${game?'The Escape':'Commonly Confused Words'}</b>
      <span>${game?'Giữ chặt USB, giải mã bản tin và chọn đúng cửa để thoát khỏi căn cứ.':'Phân biệt 50 cặp từ dễ nhầm và tìm bằng chứng quyết định đáp án IELTS Reading.'}</span>
      <strong>${game?'5 nhiệm vụ · Vào game':'Mở bài học'} →</strong></span>${game?art:tags}</button>`;
  }
  const subsection=t=>`<details class="wc-topic"><summary>${t.title}</summary>${t.html}</details>`;
  const topic=(t,i)=>`<details class="wc-unit" ${i===0?'open':''}><summary>${t.title}</summary>
    <div class="wc-copy">${t.html}${t.children?.map(subsection).join('')||''}</div></details>`;
  function lesson(root,edition){
    root.innerHTML=`<article class="wc-lesson">
      <header class="wc-hero ex-peach"><div><small>WORD · BÀI 1.1.2</small><h3>Commonly Confused Words</h3>
      <p>Hai lối thoát, hai bản tin gần giống nhau. Hãy tìm chi tiết quyết định cách dùng từ và xem vì sao một từ có thể đảo ngược đáp án IELTS Reading.</p></div>${tags}</header>
      <div class="wf-shortcuts">${button('bank','Kho 50 cặp từ ↓','tiny ghost')}${button('clues','Bốn manh mối ↓','tiny ghost')}</div>
      ${topics.map(topic).join('')}
      <section class="wf-bank wc-unit"><h3>50 Commonly Confused Word Pairs</h3>
      <p>Đọc hai ví dụ trong cùng tình huống. Thử giải thích điều gì thay đổi khi thay từ.</p>
      <div class="wf-tools"><input type="search" aria-label="Tìm cặp từ" placeholder="Tìm từ, nghĩa hoặc mã CW">
        <select aria-label="Lọc nhóm từ"><option value="">Tất cả nhóm</option>${groups.map((g,i)=>`<option value="${i}">${g.split(' · ')[0]} · ${g.split(' — ')[1]}</option>`).join('')}</select></div>
      <p class="ex-count" role="status"></p><div class="ex-list"></div></section>
      <details class="wc-unit ex-clues"><summary>The Four Clues · Bốn manh mối giải mã</summary><div class="wc-copy">${clues.map(subsection).join('')}</div></details>
      <details class="wc-unit"><summary>Ngữ liệu đối chiếu · Orange 18</summary><div class="wc-copy"><p>Bảng tra cứu theo tài liệu bài học, Cambridge IELTS 18 Academic. Chỉ các cụm ở cột đối chiếu có trong sách. Ví dụ và câu hỏi game được biên soạn riêng.</p>${source}</div></details>
    </article>`;
    const $=s=>root.querySelector(s),input=$('input'),filter=$('select');
    const norm=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
    function draw(){
      const list=pairs.map(r=>{const saved=edition?.get('pair-'+r.id);return saved?{...r,label:esc(saved.title),html:saved.html}:r;}).filter((r,i)=>(!filter.value||+filter.value===Math.floor(i/10))&&norm([r.id,r.label,r.html.replace(/<[^>]+>/g,' ')].join(' ')).includes(norm(input.value.trim())));
      $('.ex-count').textContent=list.length+' cặp từ';
      $('.ex-list').innerHTML=list.map(r=>`<details class="wf-entry" data-pair="${r.id}"><summary><small>${r.id}</small> ${r.label}</summary>
        <div class="wc-copy">${r.html}</div></details>`).join('');
      if(edition?.admin)for(const el of root.querySelectorAll('[data-pair]')){
        const pair=pairs.find(p=>p.id===el.dataset.pair);
        window.WhKnowledgeEditor.button(el.querySelector('.wc-copy'),edition,'pair-'+pair.id,{title:pair.label,html:pair.html},()=>{
          input.value='';filter.value='';draw();
          const changed=$('[data-pair="'+pair.id+'"]');
          changed.open=true;changed.scrollIntoView({block:'nearest'});
        });
      }
    }
    input.oninput=filter.onchange=draw;draw();
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      let el;
      if(b.dataset.ref){
        input.value=filter.value='';draw();
        el=$('[data-pair="'+b.dataset.ref.toUpperCase()+'"]');el.open=true;
      }else if(b.dataset.ex==='bank')el=$('.wf-bank');
      else if(b.dataset.ex==='clues'){el=$('.ex-clues');el.open=true;}
      el?.scrollIntoView({block:'start'});
      el?.querySelector('summary,input')?.focus({preventScroll:true});
    };
    return ()=>{root.onclick=null;};
  }

  // Original first-person props. The radio and drive stay clear of the choice labels.
  const gear=`<svg class="ex-radio" viewBox="0 0 220 260" aria-hidden="true">
    <g transform="rotate(-12 120 150)" stroke="#0d1b27" stroke-width="4">
    <rect x="66" y="6" width="10" height="93" rx="5" fill="#293e50"/>
    <rect x="61" y="67" width="21" height="30" rx="5" fill="#617687"/>
    <rect x="121" y="76" width="24" height="23" rx="4" fill="#536777"/>
    <rect x="49" y="88" width="112" height="160" rx="17" fill="#233440"/>
    <rect x="57" y="90" width="103" height="150" rx="13" fill="#415767"/>
    <rect x="71" y="104" width="76" height="34" rx="5" fill="#84edd0"/>
    <path class="ex-wave" d="M77 121h12l4-8 6 15 4-17 5 20 6-17 5 13 4-6h17" fill="none" stroke="#155f65" stroke-width="3"/>
    <path d="M75 151h65m-65 11h65m-65 11h65m-65 11h65" stroke-width="6" stroke-linecap="round"/>
    <path fill="#21313f" d="m12 260 7-81q4-19 26-21l18 59 47 8 25-47q18-26 33-14t-10 49l-8 40-25 26Z"/>
    <g fill="#344b5e"><rect x="16" y="147" width="62" height="22" rx="10"/><rect x="12" y="168" width="69" height="22" rx="10"/><rect x="14" y="189" width="65" height="22" rx="10"/><rect x="19" y="210" width="56" height="21" rx="10"/></g></g></svg>
    <svg class="ex-stick" viewBox="0 0 230 215" aria-hidden="true">
    <g stroke="#101d29" stroke-width="4" transform="rotate(20 110 115)">
    <rect x="78" y="13" width="47" height="50" rx="3" fill="#c9d8da"/>
    <path d="M86 29h10m10 0h10" stroke-width="7"/>
    <rect x="68" y="49" width="67" height="115" rx="10" fill="#e2a34d"/>
    <path d="M82 60v79" stroke="#ffe0a0"/><rect x="95" y="63" width="22" height="7" rx="3" fill="#68f8dc"/>
    <path fill="#2b3e4e" d="M111 247 70 173q-22-23-10-45l68-42q23-10 47 15l38 44 27 70Z"/>
    <g fill="#3c5263"><rect x="92" y="83" width="77" height="26" rx="12"/><rect x="89" y="108" width="88" height="26" rx="12"/><rect x="94" y="133" width="85" height="25" rx="12"/><rect x="100" y="158" width="72" height="24" rx="12"/></g>
    <path d="M82 179q-37-18-36-80 0-23 19-22 20 2 23 34l16 32" fill="#40586b"/></g></svg>`;
  const guard=`<svg class="ex-guard" viewBox="0 0 200 260" aria-hidden="true">
    <path fill="#111f29" d="M5 260v-72q0-45 67-52h57q66 6 66 52v72Z"/>
    <path d="M38 260v-86l30-30 32 24 33-24 29 30v86" fill="#384456" stroke="#111e29" stroke-width="8"/>
    <path d="M47 80q-4-69 53-69t53 69v32l-22 41H70l-23-41Z" fill="#172634"/>
    <path d="M54 65h92v36l-46-10-46 10Z" fill="#d49472"/>
    <path d="m62 74 30 10m46-10-30 10" stroke="#211e25" stroke-width="9"/>
    <path d="M37 65q0-59 63-59t63 59Z" fill="#425667"/><path d="M28 60h144" stroke="#0b151e" stroke-width="14"/>
    <path d="M70 198h60m-60 19h60m-60 19h60" stroke="#132333" stroke-width="10"/>
    <circle cx="152" cy="176" r="8" fill="#f45d45"/></svg>`;
  const van=`<svg class="ex-van" viewBox="0 0 450 180" aria-hidden="true">
    <ellipse cx="219" cy="161" rx="204" ry="12" fill="#070e18"/>
    <path d="M28 135V47Q31 16 64 16h223q21 0 75 62l45 12q15 4 15 45l-20 14H34Z" fill="#182838" stroke="#7296a8" stroke-width="4"/>
    <path d="M279 29h10l51 51h-61zm-64 0h51v51h-51zm-170 0h72v51H45Z" fill="#5c879a"/>
    <rect x="129" y="28" width="78" height="112" fill="#ffc96e"/><path d="M129 28h77v112h-77Z" class="ex-van-door" fill="#273e51"/>
    <path d="M45 98H30m368 4h23" stroke="#fffbd3" stroke-width="14"/>
    <g fill="#121a26" stroke="#617682" stroke-width="7"><circle cx="94" cy="141" r="28"/><circle cx="344" cy="141" r="28"/></g></svg>`;
  function phrase(root,api){
    let closed=false;
    root.textContent='Đang tải hồ sơ…';
    api('decoderEscape',{op:'list'},true).then(v=>{
      if(closed)return;
      root.innerHTML=v.completed===5?`<div class="wc-lesson"><div class="wc-hero ex-peach"><div><small>PHRASE · HỒ SƠ 01</small><h3>Suspect Identification</h3>
      <p>Đã giải mã USB. Hãy xác định danh từ trung tâm chỉ người cần tìm.</p></div>${art}</div>
      <div class="wc-unit wc-copy"><blockquote>The driver of the black van near the warehouse</blockquote>
      <p>Người lái chiếc xe tải nhỏ màu đen gần nhà kho</p>
      <div class="wc-actions">${['driver','van','warehouse'].map(w=>button(w,w,'ghost')).join('')}</div><p role="status"></p></div></div>`:
        '<p class="panel">Hoàn thành 5 nhiệm vụ trong The Escape để mở hồ sơ Suspect Identification.</p>';
      root.onclick=e=>{
        const w=e.target.closest('[data-ex]')?.dataset.ex;
        if(w)root.querySelector('[role=status]').textContent=w==='driver'?'✓ Driver là danh từ trung tâm. Hai cụm sau cho biết người này lái xe gì và ở gần đâu.':w==='van'?'Van chỉ chiếc xe. Hãy tìm người lái xe.':'Warehouse chỉ địa điểm. Ai là người cần tìm?';
      };
    }).catch(e=>{if(!closed)root.textContent=e.message;});
    return ()=>{closed=true;root.onclick=null;};
  }
  function library(v){
    const next=v.progress.find(p=>p.active)||v.progress.find(p=>p.unlocked&&!p.completed);
    return `<header class="wc-hero ex-peach"><div><small>COMMONLY CONFUSED WORDS · OPERATION UNDERCOVER</small><h3>The Escape</h3>
      <p>Đào thoát · ${v.completed}/5 nhiệm vụ đã hoàn thành</p>
      <div class="wc-actions">${v.completed===5?button('ending','✓ Trở về trụ sở'):button('start-'+next.id,(next.active?'Tiếp tục':'Bắt đầu')+' · Mission '+next.id)}</div></div>${art}</header>
      <details class="wc-unit"><summary>Luật chơi · 10 cửa liên tiếp</summary><div class="wc-copy">
        <p><b>SECURITY BREACH DETECTED</b> · Bạn vừa rút USB khỏi két thì đèn báo động bật đỏ. Đồng đội sẽ gửi đường thoát qua bộ đàm. Chọn đúng cả 10 cửa để qua mỗi khu vực.</p>
        <blockquote>Agent, we’ve lost control of the security system. I’ll send you the escape route. Decode my messages and choose the correct door.</blockquote>
        <ol><li>Nghe hoặc đọc bản tin, chọn cửa trái bằng A, cửa phải bằng D hoặc chạm vào cửa.</li>
        <li>Mỗi câu đúng nhận 100 XP một lần duy nhất. Có thể nghe lại. Thời gian đọc lời giải không tính vào lượt chơi.</li>
        <li>Chọn sai sẽ bị bắt. Hãy xem bằng chứng, ôn câu sai hoặc chơi lại từ cửa đầu của màn đó. Vị trí hai cửa có thể thay đổi.</li>
        <li>Ở lối ra, chọn 05 để điền từ hoặc 05B để đối chiếu hai nhận định. Vượt một trong hai để mở Phrase.</li></ol>
      </div></details><div class="wc-missions">${v.progress.map((p,i)=>{
        const m=missions[i];
        return `<article class="wc-mission ${p.completed?'wc-done':p.unlocked?'wc-open':''}">
          <div class="wc-meta"><small>MISSION ${p.id}</small><b>${p.active?p.opened+'/10 cửa':p.completed?'✓ '+timer(p.best):p.unlocked?'Đã mở':'Đang khóa'}</b></div>
          <h4>${m.name}${i===5?' · Reading':''}</h4><p><b>${m.vi}</b></p><p>${m.blurb}</p>
          <div class="wc-actions">${p.unlocked?button('start-'+p.id,p.active?'Tiếp tục':p.completed?'Chơi lại':'Vào màn'):'<span>Qua Mission '+pad(Math.min(4,i))+' để mở</span>'}
          ${p.report&&!p.active?button('read-'+p.id,'Báo cáo'+(p.missed?' · Ôn '+p.missed:''),'tiny ghost'):''}</div></article>`;
      }).join('')}</div>`;
  }

  function radio(){
    let voice=true,seq=0,ctx;
    function stop(){seq++;if(voice)window.speechSynthesis?.cancel();}
    function read(text){
      stop();
      if(!voice||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
      const token=seq,parts=text.split(/_{2,}/).map(s=>s.trim().replace(/^[.,;:!?]+\s*/,'')).filter(Boolean);
      function part(){
        if(token!==seq||!parts.length)return;
        const msg=new SpeechSynthesisUtterance(parts.shift());
        msg.lang='en-GB';msg.rate=.93;
        msg.onend=()=>setTimeout(part,500);
        try{window.speechSynthesis.speak(msg);}catch{ /* The message stays readable without an installed voice. */ }
      }
      part();
    }
    function sound(ok){
      if(!voice||!window.AudioContext)return;
      try{ctx??=new AudioContext();}catch{return;}
      const t=ctx.currentTime,g=ctx.createGain(),osc=ctx.createOscillator();
      osc.type=ok?'sine':'triangle';
      osc.frequency.setValueAtTime(ok?240:540,t);
      osc.frequency.exponentialRampToValueAtTime(ok?780:100,t+.32);
      g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.38);
      osc.connect(g).connect(ctx.destination);osc.start();osc.stop(t+.4);
    }
    return {read,sound,stop,get on(){return voice;},toggle(){stop();voice=!voice;},close(){stop();ctx?.close();}};
  }

  function gameMount(root,api,openPhrase){
    const radioSet=radio();
    root.innerHTML='<div class="wc-library">Đang tải nhiệm vụ…</div><dialog class="wc-dialog ex-dialog" aria-label="The Escape"></dialog>';
    const list=root.firstChild,d=root.lastChild;
    const $=s=>d.querySelector(s);
    let data,closed=false,busy=false,screen='',active,tick;
    const wait=ms=>new Promise(r=>{tick=setTimeout(r,ms);});
    function panel(name,html){
      if(closed)return;
      screen=name;
      const m=missions.find(x=>x.id===data.mission);
      d.innerHTML=`<header class="wc-top"><div><small>THE ESCAPE · ${m?'MISSION '+m.id:'EXTRACTION'}</small>
        <h3>${m?.name||'Trở về trụ sở'}</h3></div>
        <div class="ex-buttons">${button('sound',radioSet.on?'Âm thanh bật':'Âm thanh tắt','tiny ghost')}${button('exit','← Missions','tiny ghost')}</div></header>${html}`;
      if(!d.open)d.showModal();
      d.scrollTop=0;
      d.querySelector('.ex-signal, .ex-result .wc-actions button')?.focus({preventScroll:true});
    }
    function ask(q,practice=false){
      active=q;
      const total=10-q.i,reading=data.mission==='05B';
      panel('question',`<div class="ex-scene ex-m${data.mission} ${reading?'ex-reading':''}">
        <div class="ex-status"><b>${practice?'ÔN TẬP':'CỬA '+pad(q.i+1)+' / 10'}</b>
          <span>${Array.from({length:10},(_,i)=>'<i class="'+(i<q.i?'lit':i===q.i?'current':'')+'"></i>').join('')}</span>
          ${practice?'0 XP':'Còn '+total+' ngã rẽ'}</div>
        <div class="ex-hall" aria-hidden="true"><div class="ex-ceiling"></div><div class="ex-floor"></div>
          <div class="ex-wall"></div><div class="ex-wall right"></div><i class="ex-lamp"></i></div>
        <section class="ex-signal" tabindex="-1"><div><span>◉ INCOMING MESSAGE</span>
          ${window.speechSynthesis?button('replay','▷ Nghe lại','tiny ghost'):'<small>Chế độ đọc</small>'}</div>
          <p lang="en">${esc(q.text).replace(/_{2,}/g,'<span class="ex-gap">______</span>')}</p></section>
        ${practice?'<label class="ex-evidence">Chi tiết nào giúp bạn chọn cửa?<input maxlength="400" required minlength="3" placeholder="Ghi lại bằng chứng trước khi chọn"></label>':''}
        <div class="ex-doors">${q.options.map((choice,i)=>`<button type="button" data-side="${i}" aria-keyshortcuts="${i?'D':'A'}">
          ${guard}<span class="ex-metal"><i></i><span class="ex-plate" lang="en">${rich(choice)}</span><b>${i?'D':'A'}</b><em></em></span>
        </button>`).join('')}</div>
        <div class="ex-floor-note">${practice?'Ôn tập riêng · Không tính XP':reading?'Chọn nhận định đúng với bản tin':'Nhấn A hoặc D · Chạm cửa để chọn'}</div>${gear}</div>`);
      radioSet.read(q.text);
    }
    function result(f,actions,practice=false){
      const pair=pairs.find(p=>p.id===f.ref);
      return `<section class="ex-result ${f.ok?'ex-ok':'ex-bad'}">
        <small>${pair?'INTELLIGENCE REPORT · '+pair.id:'READING · 05B'} · CỬA ${pad(f.i+1)}</small>
        <h3>${practice?(f.ok?'✓ Ôn tập đúng':'Cùng xem lại bằng chứng'):f.ok?'✓ ROUTE CONFIRMED':'AGENT CAPTURED'} ${f.xp?'<span>+'+f.xp+' XP</span>':''}</h3>
        <p lang="en">${esc(f.text).replace(/_{2,}/g,'<strong>'+rich(f.options[f.correct])+'</strong>')}</p>
        <div class="ex-translation">${esc(f.vi)}</div>
        <div class="ex-compare">${f.options.map((w,i)=>{
          const meaning=pair?.meanings.find(m=>m.toLowerCase().startsWith(w.toLowerCase()+' '));
          return `<div class="${i===f.correct?'yes':'no'}"><b>${i===f.correct?'✓':'×'} ${rich(w)}</b>${i===f.choice?' · Bạn chọn':''}
            ${meaning?'<div>'+esc(meaning.split(' · ').slice(1).join(' · '))+'</div>':''}</div>`;
        }).join('')}</div>
        <p><b>${f.ok?'Manh mối':'Manh mối bị bỏ qua'}</b> · ${rich(f.why)}</p>
        ${pair?`<details class="wc-unit"><summary>Ôn ${pair.id} · ${pair.label}</summary><div class="wc-copy">${pair.html}</div></details>`:''}
        ${window.WhWordHub.star('escape:'+data.mission+'-'+f.i)}
        <div class="wc-actions">${actions}</div></section>`;
    }
    function report(){
      const r=data.report,m=data.mission;
      const next=m==='04'?button('start-05','05 · Điền từ')+button('start-05B','05B · Reading','ghost'):
        +m<4?button('start-'+pad(+m+1),'Nhiệm vụ tiếp theo'):button('ending','Lên xe tiếp ứng →');
      panel('report',`<div class="ex-wrap">${result(r.feedback,(r.won?next:'')+button('start-'+m,'Chơi lại Mission '+m,r.won?'ghost':'primary'))}
        <section class="ex-result"><h3>Mission Report · ${m}</h3>
        <div class="ex-stats">${[['Cửa đã vượt',r.opened+'/10'],['Đúng lần đầu',r.first*10+'%'],['Bị bắt',r.captures+' lần'],
          ['Thời gian lượt thắng',r.won?timer(r.used):'—'],['Từ đúng lần đầu',2*r.first+'/20'],['Từ cần ôn',2*r.review.length+'/20']]
          .map(([a,b])=>`<div>${a}<strong>${b}</strong></div>`).join('')}</div>
        ${r.review.length?'<h4>Ôn tập · Không thay đổi kết quả lần đầu</h4>':''}
        ${r.review.map(q=>`<div class="ex-miss"><span>Cửa ${pad(q.i+1)} · ${m==='05B'?'Reading':pairs[(Number(m)-1)*10+q.i].label} · Nhầm ${q.count} lần · Ôn đúng ${q.correct}/${q.practiced}</span>${button('review-'+q.i,'Ôn cửa '+pad(q.i+1),'tiny ghost')}</div>`).join('')}
        </section></div>`);
    }
    function ending(){
      panel('ending',`<div class="ex-wrap"><section class="ex-result ex-ok">
        <small>MISSION COMPLETE · 50 DOORS UNLOCKED</small><h3>GET IN! NOW!</h3>
        <div class="ex-yard">${van}</div>
        <p>Xe tiếp ứng đưa bạn thoát khỏi căn cứ. USB đã an toàn.</p>
        <p>✓ INTELLIGENCE SECURED · ✓ AGENT EXTRACTED</p>
        <strong>ITEM ACQUIRED · SECRET USB</strong>
        <p>Tại trụ sở, bạn cắm USB vào máy. Sĩ quan mở hồ sơ đầu tiên. “Giữa những chi tiết gây nhiễu này, hãy tìm đúng người chúng ta cần.”</p>
        <div class="wc-actions">${button('phrase','Mở Phrase · Suspect Identification →')}</div>
      </section></div>`);
      radioSet.read('Get in! Now!');
    }
    function reset(){
      radioSet.stop();d.close();d.replaceChildren();screen='';active=null;
      list.innerHTML=library(data);
    }
    async function request(op,extra={}){
      const answer=await api('decoderEscape',{op,mission:data?.mission,revision:data?.revision??null,...extra},true);
      if(!closed)data=answer;
    }
    function paint(){
      if(data.review?.feedback)panel('reviewed',`<div class="ex-wrap">${result(data.review.feedback,button('back','← Báo cáo')+button('review-'+data.review.feedback.i,'Ôn lại','ghost'),true)}</div>`);
      else if(data.review)ask(data.review,true);
      else if(data.play?.feedback)panel('feedback',`<div class="ex-wrap">${result(data.play.feedback,button('continue','Cửa tiếp theo →'))}</div>`);
      else if(data.play)ask(data.play);
      else report();
    }
    async function act(action,side){
      if(busy||closed)return;
      busy=true;
      try{
        const [op,arg]=action.split('-');
        if(op==='list'){await request('list');if(!closed)reset();return;}
        if(op==='sound'){
          radioSet.toggle();
          $('[data-ex=sound]').textContent=radioSet.on?'Âm thanh bật':'Âm thanh tắt';
          if(radioSet.on&&screen==='question')radioSet.read(active.text);
          return;
        }
        if(op==='replay'){
          if(!radioSet.on){radioSet.toggle();$('[data-ex=sound]').textContent='Âm thanh bật';}
          radioSet.read(active.text);return;
        }
        radioSet.stop();
        if(op==='exit'){
          if(screen==='question'&&data.play)await request('pause');
          if(!closed)reset();return;
        }
        if(op==='ending'){ending();return;}
        if(op==='phrase'){openPhrase();return;}
        if(op==='back'){report();return;}
        if(op==='choose'){
          if(screen!=='question')return;
          const input=$('.ex-evidence input');
          if(input){
            input.setCustomValidity(input.value.trim().length<3?'Hãy ghi manh mối giúp bạn chọn cửa.':'');
            if(!input.reportValidity())return;
          }
          const door=$('[data-side="'+side+'"]');
          await request(input?'practice':'choose',{i:active.i,side,...(input?{note:input.value}:{})});
          if(closed)return;
          const ok=(data.review||data.play||data.report).feedback.ok;
          radioSet.sound(ok);
          if(!input)door.classList.add(ok?'ex-pass':'ex-caught');
          $('.ex-scene').classList.add('ex-picked');
          await wait(input||window.matchMedia('(prefers-reduced-motion: reduce)').matches?50:ok?850:1150);
        }else if(op==='review')await request(op,{i:Number(arg)});
        else if(op==='continue')await request(op);
        else if(op==='read'||op==='start'){
          await request(op,{mission:arg});
          if(op==='start'&&!closed)radioSet.sound(false);
        }else return;
        if(!closed)paint();
      }catch(error){
        if(closed)return;
        const message='<div class="ex-result" role="alert"><p>'+esc(error.message)+'</p>'+button('list','Tải lại nhiệm vụ')+'</div>';
        if(!d.open)list.innerHTML=message;
        else{screen='error';d.innerHTML=message;}
      }finally{busy=false;}
    }
    function click(e){
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.ex)act(b.dataset.ex);
      if(b.hasAttribute('data-side'))act('choose',Number(b.dataset.side));
    }
    d.onkeydown=e=>{
      if(screen!=='question'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea'))return;
      const side=['a','d'].indexOf(e.key.toLowerCase());
      if(side>=0){e.preventDefault();act('choose',side);}
    };
    d.oncancel=e=>{e.preventDefault();act(screen==='error'?'list':'exit');};
    root.addEventListener('click',click);
    act('list');
    return ()=>{closed=true;clearTimeout(tick);radioSet.close();root.removeEventListener('click',click);d.close();d.remove();};
  }
  window.WhWordEscape={catalog,phrase,mount(root,{game,api,openPhrase,edition}){
    return game?gameMount(root,api,openPhrase):lesson(root,edition);
  }};
})();
