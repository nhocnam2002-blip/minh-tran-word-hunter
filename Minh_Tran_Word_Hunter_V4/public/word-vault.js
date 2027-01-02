'use strict';
(() => {
  const {records,missions}=window.WhFamilyLesson;
  const {glove}=window.WhWordEvidence;
  const art=`<svg aria-hidden="true" class="wf-safe-art" viewBox="0 0 380 195">
    <defs><linearGradient id="vault-paint" x2="0.6" y2="1"><stop stop-color="#7a9eaa"/><stop offset="1" stop-color="#365564"/></linearGradient></defs>
    <ellipse cx="193" cy="178" rx="160" ry="12" fill="#203747" opacity=".12"/>
    <g stroke="#293f4c" stroke-width="4" stroke-linejoin="round">
      <path fill="#38515e" d="M98 20h174q11 0 18 8l22 21v116l-29 10H98z"/>
      <rect x="79" y="20" width="200" height="154" rx="16" fill="url(#vault-paint)"/>
      <rect x="95" y="35" width="168" height="124" rx="10" fill="#88a9b0"/>
      <rect x="102" y="42" width="154" height="110" rx="7" fill="#486674" stroke-width="2"/>
      <rect x="213" y="69" width="28" height="55" rx="6" fill="#253d48"/>
      <path d="M221 79h12" stroke="#8aeaca" stroke-linecap="round"/>
      <path d="M220 92h4m6 0h4m-14 9h4m6 0h4m-14 9h4m6 0h4" stroke="#aec9ca"/>
      <path d="M87 53h18v22H87zm0 64h18v22H87z" fill="#bcd1cf"/>
      <circle cx="157" cy="100" r="37" fill="#273f4c"/><circle cx="157" cy="96" r="32" fill="#edac52"/>
      <circle cx="157" cy="96" r="24" fill="#395467"/>
      <path d="M157 73v24l20 10m-20-10-20 10" stroke="#ffe097" stroke-width="7" stroke-linecap="round"/>
      <circle cx="157" cy="96" r="10" fill="#ffdb89"/>
      <g transform="translate(255 128) rotate(-16)">
        <rect x="43" y="6" width="34" height="22" fill="#eeebdd"/><path d="M66 12v4m0 3v4"/>
        <rect width="56" height="34" rx="7" fill="#e18a58"/><path d="M9 12h10v10H9z" fill="#ffda8e"/>
      </g>
    </g></svg>`;
  const pad=n=>String(n).padStart(2,'0');
  function clock(ms){
    const sec=Math.max(0,Math.ceil(ms/1000));
    return pad(Math.floor(sec/60))+':'+pad(sec%60);
  }
  const btn=(op,label,style='primary',disabled=false)=>`<button type="button" class="${style}" data-vault="${op}" ${disabled?'disabled':''}>${label}</button>`;
  const byId=id=>records[Number(id)-1];
  let speaking=false;
  function stopVoice(){
    if(speaking)window.speechSynthesis?.cancel();
    speaking=false;
  }
  function speak(words,note,language='en-GB'){
    stopVoice();
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){
      note.textContent='Trình duyệt này chưa hỗ trợ đọc thành tiếng.';return;
    }
    const line=new SpeechSynthesisUtterance(words);
    line.lang=language;line.rate=.86;
    line.onerror=e=>{
      speaking=false;
      if(!['interrupted','canceled'].includes(e.error))note.textContent='Thiết bị chưa có giọng đọc phù hợp.';
    };
    line.onend=()=>{speaking=false;};
    speaking=true;window.speechSynthesis.speak(line);
  }
  function record(id,marks,showTitle=true,item=byId(id)){
    const escape=t=>window.WhKnowledgeFormat?.escape(t)??t;
    const flags=marks[id]||{};
    const mark=(field,yes,no)=>`<button type="button" class="tiny ${flags[field]?'primary':'ghost'}" aria-pressed="${!!flags[field]}" data-id="${id}" data-mark="${field}">${flags[field]?yes:no}</button>`;
    return `<div class="wf-record">${showTitle?'<h4>Hồ sơ '+id+'</h4>':''}
      ${item.forms.map(row=>row.map(escape)).map(([word,pos,meaning])=>`<div class="wf-form"><button type="button" class="ghost tiny" lang="en" data-say="${word}" aria-label="Nghe ${word}">▷ ${word}</button><small>${pos}</small><span>${meaning}</span></div>`).join('')}
      <p lang="en">${escape(item.example)}</p>
      <div class="wc-actions"><button class="tiny ghost" data-say="${escape([...new Set(item.forms.map(f=>f[0]))].join('. '))}">Nghe phát âm</button>
      ${mark('saved','★ Đã lưu','☆ Lưu ôn tập')}${mark('known','✓ Đã thuộc','Đánh dấu đã thuộc')}</div></div>`;
  }
  function library(data){
    const next=data.progress.find(p=>!p.completed);
    const done=data.progress.filter(p=>p.completed).length;
    return `<header class="wc-hero wc-brief wf-intro"><div><small>WORD FAMILY · OPERATION UNDERCOVER</small>
      <h3>Crack the Vault</h3><p>Phá khóa két sắt · ${done}/5 nhiệm vụ đã hoàn thành</p>
      ${next?btn('start-'+next.mission,(next.active||done?'Tiếp tục':'Bắt đầu')+' · Mission '+pad(next.mission)):'<strong>✓ Đã lấy được USB</strong>'}
      </div>${art}</header>
      <details class="wc-unit"><summary>Luật chơi · 5 phút mỗi lượt</summary><div class="wc-copy">
        <blockquote>“Đặc vụ, cậu có 5 phút. Ghép các từ cùng họ để mở từng chốt. Mang USB về trước khi dữ liệu bị xoá!”</blockquote>
        <ol><li>Lật thẻ đầu tiên để bắt đầu. Ghép các từ cùng họ theo thứ tự bất kỳ. Mỗi ván mới ưu tiên những họ từ bạn chưa gặp.</li>
        <li>Nếu chọn khác họ, các thẻ sẽ úp lại sau một giây. Hãy nhớ vị trí để thử lại.</li>
        <li>Mỗi bộ đúng mở một chốt. Đồng hồ dừng để bạn xem nghĩa và nghe phát âm.</li>
        <li>Còn một phút, đèn chuyển đỏ. Mười giây cuối có âm báo. Rời màn chơi khi đồng hồ đang chạy vẫn tính giờ.</li>
        <li>Mở hết chốt để qua màn. Nếu hết giờ, bạn có thể xem lại các họ từ hay nhầm rồi thử lại với bộ thẻ đã xáo trộn.</li></ol></div></details>
      <div class="wc-missions">${data.progress.map(p=>{
        const m=missions[p.mission-1];
        return `<article class="wc-mission ${p.completed?'wc-done':p.unlocked?'wc-open':''}">
          <div class="wc-meta"><small>MISSION ${m.n}</small><b>${p.completed?'✓ Hoàn thành · '+clock(p.best):p.active?'Đang chơi':p.unlocked?'Đã mở':'Khóa'}</b></div>
          <h4>${m.name}</h4><p>${m.skill}</p><p>${m.lock} · 05:00</p>
          <div class="wc-actions">${btn('start-'+p.mission,!p.unlocked?'Qua Mission '+pad(p.mission-1):p.active?'Tiếp tục · '+p.opened+' chốt':p.completed?'Chơi lại':p.hasReport?'Thử lại':'Bắt đầu',p.unlocked?'primary':'ghost',!p.unlocked)}
          ${!p.active&&p.hasReport?btn('read-'+p.mission,'Báo cáo','ghost'):''}</div></article>`;
      }).join('')}</div>
      <div class="wf-shortcuts">${btn('saved','★ Danh sách ôn · '+Object.values(data.marks).filter(m=>m.saved).length,'ghost')}</div>`;
  }

  function effects(){
    let ctx,enabled=true;
    function init(){
      if(!enabled)return;
      try{
        if(!ctx&&window.AudioContext)ctx=new AudioContext();
        if(ctx?.state==='suspended')ctx.resume().catch(()=>{});
      }catch{ctx=null;}
    }
    function click(kind){
      if(!ctx||!enabled||ctx.state!=='running')return;
      const sound=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
      const alarm=kind==='alarm';
      sound.type=alarm?'triangle':'square';
      sound.frequency.setValueAtTime(alarm?990:kind==='lock'?480:1250,t);
      sound.frequency.exponentialRampToValueAtTime(alarm?810:kind==='lock'?66:330,t+(alarm ? .105 : .045));
      gain.gain.setValueAtTime(alarm ? .085 : .035,t);
      gain.gain.exponentialRampToValueAtTime(.0001,t+(alarm ? .14 : .075));
      sound.connect(gain).connect(ctx.destination);sound.start();sound.stop(t+.16);
    }
    return {init,click,get enabled(){return enabled;},toggle(){enabled=!enabled;init();},close(){ctx?.close().catch(()=>{});}};
  }

  function top(mission,sound){
    const m=missions[mission-1];
    return `<header class="wc-top"><div><small>CRACK THE VAULT · MISSION ${m.n}</small><h3>${m.name}</h3></div>
      <div class="wc-actions">${btn('sound',sound.enabled?'Âm thanh bật':'Âm thanh tắt','ghost tiny')}${btn('exit','← Missions','ghost tiny')}</div></header>`;
  }
  // Keep long endings together on narrow cards. The caption always spells out the latest word.
  const breaks=new Map((
    'develop|ment improve|ment beauti|ful enjoy|ment danger|ous expla|nation per|mission pro|nounce pronun|ciation main|tenance descrip|tion re|ception '+
    'creative|ly success|ful success|fully attrac|tion attract|ive attrac|tively differ|ence differ|ent differ|ently compe|tition compe|titive competi|tively '+
    'unpredict|ability unpredict|able unpredict|ably disagree|ment agree|able agree|ably dissatis|faction satis|factory satis|factorily indepen|dence indepen|dent indepen|dently '+
    'misunder|standing under|stand under|standable under|standably ana|lytical analyti|cally criti|cism criti|cise criti|cally justifi|cation justifi|able justifi|ably '+
    'inter|pretation inter|pret inter|pretive inter|pretively per|suasion per|suasive persua|sively '+
    'percep|tion likeli|hood fraudu|lent contro|versy contro|versial discre|tion discre|tionary dimen|sional auton|omous '+
    'intelli|gence intelli|gent commis|sion commis|sioner dispu|table depres|sion absorp|tion exagger|ation exag|gerate '+
    'cancel|lation repe|tition trans|mission acqui|sition inter|vention exploi|tation fabri|cation recog|nition represen|tation '+
    'sepa|ration preser|vation inter|ruption navi|gation personi|fication obli|gation associ|ation objec|tionable objec|tionably '+
    'deco|ration deco|rative decora|tively apolo|getic apolo|getically inven|tively excite|ment inten|tional inten|tionally '+
    'reflec|tion reflec|tive reflec|tively reac|tively sensi|tivity sensi|tively appre|ciation appre|ciate appre|ciative '+
    'apprecia|tively enthu|siasm enthu|siastic enthusi|astically impres|sion impres|sive impres|sively restric|tion restric|tive '+
    'restric|tively admi|ration persis|tence persis|tent persis|tently hesi|tation hesi|tantly protec|tion protec|tive '+
    'protec|tively produc|tion produc|tive produc|tively imagi|nation imagi|native imagina|tively compa|rison compar|ative '+
    'compara|tively cooper|ation cooper|ative coopera|tively intol|erant toler|antly suita|bility unsuit|able afford|ability '+
    'unafford|able afford|ably suffi|ciency insuf|ficient suffi|ciently disap|point|ment disap|point disap|point|ing disap|point|ingly '+
    'correc|tion incor|rectly decep|tively trust|worthy trust|ingly dis|comfort comfort|able uncomfort|ably intru|sively '+
    'invi|tation unin|viting invit|ingly disobe|dience obedi|ently unpopu|larity popu|larise irregu|larity expec|tation '+
    'unex|pected unex|pectedly prefer|ence prefer|able prefer|ably specu|lation specu|lative specula|tively asser|tively '+
    'distinc|tion distin|guish dis|tinctly infer|ential inferen|tially deduc|tively defen|sively discrim|ination discrim|inate '+
    'discrimi|natory indis|crim|inately convic|tion convinc|ing convinc|ingly intensi|fication inqui|sitive inquisi|tively '+
    'compre|hension compre|hend compre|hensive compre|hen|sively simpli|city econom|ically knowledge|able knowledge|ably '+
    'conclu|sion conclu|sive conclu|sively suspi|cious suspi|ciously emphat|ically exten|sively relia|bility'
  ).split(' ').map(s=>[s.replaceAll('|',''),s.split('|')]));
  function face(front,word){
    if(front.textContent===word)return;
    const parts=breaks.get(word);
    if(parts)front.replaceChildren(...parts.flatMap((part,i)=>i?[document.createElement('wbr'),part]:[part]));
    else front.textContent=word;
    front.classList.toggle('compact',word.length>9);
  }
  function board(mission){
    const count=mission<=2?10:5;
    return `<div class="wv-stage">
      <div class="wv-cabinet">
        <div class="wv-under"><div class="wv-usb"><i></i></div></div>
        <div class="wv-door">
          <div class="wv-panel"><span><i></i> ${20/count} thẻ / bộ</span><strong role="timer">05:00</strong><b>Chốt <output>0</output>/${count}</b></div>
          <div class="wv-wall"><div class="wv-hinges"><i></i><i></i></div>
            <div class="wv-board">${Array.from({length:20},(_,i)=>`<button type="button" data-flip="${i}" aria-label="Thẻ ${i+1}"><span class="wv-back"><i></i><small>${pad(i+1)}</small></span><span class="wv-front" lang="en"></span></button>`).join('')}</div>
            <div class="wv-bolts">${'<i></i>'.repeat(count)}</div>
          </div>
          <div class="wv-base"><span class="wv-hand">${glove}</span><div class="wv-wheel"><i></i></div><span class="wv-hand">${glove}</span></div>
        </div>
      </div>
      <div class="wv-message" role="status"></div>
    </div>`;
  }
  function report(data){
    const {report:r,mission}=data;
    const ending=r.won&&mission===5;
    return `<div class="wc-report wv-report">
      <small>MISSION ${pad(mission)} · ${missions[mission-1].name}</small>
      <h3>${ending?'Đã lấy được USB!':r.won?'Đã mở két!':'Hết giờ · Dữ liệu trong két đã bị xoá'}</h3>
      <p>Thời gian đã dùng <b>${clock(r.used)}</b> · Đã mở <b>${r.opened}/${mission<=2?10:5} chốt</b></p>
      ${ending?'<blockquote>“Phía trước có hai cửa. Hãy nghe kỹ mật mã để chọn đường ra.”</blockquote><p>Tiếp theo · 1.1.2 Commonly Confused Words — The Escape</p>':''}
      <div class="wc-actions">${r.won&&!ending?btn('start-'+(mission+1),'Mission '+pad(mission+1)+' →'):''}
      ${btn('start-'+mission,'Chơi lại',r.won?'ghost':'primary')}${btn('exit','Danh sách nhiệm vụ','ghost')}</div>
      <h4>Họ từ hay ghép nhầm</h4>
      ${r.errors.length?btn('saveall',r.errors.every(([id])=>data.marks[id]?.saved)?'✓ Đã lưu tất cả':'Lưu tất cả để ôn','ghost tiny',r.errors.every(([id])=>data.marks[id]?.saved)):'<p>Bạn chưa ghép nhầm họ từ nào.</p>'}
      ${r.errors.map(([id,n])=>`<details class="wf-entry" data-entry="${id}"><summary>${byId(id).forms[0][0]} · ${n} lần</summary>${record(id,data.marks)}${window.WhWordHub.star('vault:'+id)}</details>`).join('')}</div>`;
  }
  function mount(root,api){
    root.innerHTML='<div class="wc-library"></div><dialog class="wc-dialog wv-dialog" aria-label="Crack the Vault"></dialog>';
    const list=root.firstElementChild,dialog=root.lastElementChild;
    const sound=effects();
    let data,busy=false,closed=false,tick,delay,epoch=0,alarmSlot,screen='',feedback;
    const $=selector=>dialog.querySelector(selector);
    const cards=()=>dialog.querySelectorAll('[data-flip]');
    function clear(){
      clearInterval(tick);clearTimeout(delay);stopVoice();alarmSlot=undefined;
    }
    function exit(){
      clear();dialog.close();dialog.replaceChildren();screen='';feedback=null;
      list.innerHTML=library(data);
      list.querySelector('[data-vault="'+(data.mission?'start-'+data.mission:'saved')+'"]')?.focus();
    }
    function open(body,mode){
      screen=mode;
      dialog.innerHTML=body+'<div class="wv-note" role="status"></div>';
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
    }
    function displayReport(){
      clear();feedback=null;
      open(top(data.mission,sound)+report(data),'report');
    }
    function savedList(){
      const saved=records.filter(r=>data.marks[r.id]?.saved);
      open(`<div class="wc-report wv-report"><div class="wc-meta"><h3>Danh sách ôn · ${saved.length}</h3>${btn('exit','← Missions','ghost tiny')}</div>
        ${saved.map(r=>`<details class="wf-entry" data-entry="${r.id}"><summary>${r.id} · ${r.forms[0][0]}</summary>${record(r.id,data.marks)}</details>`).join('')||`<p>Chọn Lưu ôn tập khi mở chốt hoặc trong kho ${records.length} họ từ.</p>`}</div>`,'saved');
    }
    function showFeedback(id){
      clearInterval(tick);feedback=id;
      const stage=$('.wv-stage');
      stage.inert=true;
      const panel=document.createElement('section');
      panel.className='wv-overlay';
      panel.innerHTML=`<div class="wv-sheet"><small>✓ ĐÃ MỞ CHỐT · ${clock(data.play?.remaining??durationLeft())} CÒN LẠI</small>
        ${record(id,data.marks)}${window.WhWordHub.star('vault:'+id)}${btn('next','Tiếp tục')}</div>`;
      dialog.append(panel);
      panel.querySelector('[data-vault=next]').focus({preventScroll:true});
    }
    function durationLeft(){return 300000-data.report.used;}
    function clockTick(){
      if(!data.play||feedback)return;
      const remain=Math.max(0,data.play.remaining-(data.play.running?performance.now()-epoch:0));
      $('[role=timer]').textContent=clock(remain);
      $('.wv-stage').classList.toggle('wv-red',remain<=60000);
      if(remain<=10000&&remain>0){
        const slot=Math.ceil(remain/(remain<=3000?250:500));
        if(slot!==alarmSlot){sound.click('alarm');alarmSlot=slot;}
      }
      if(!remain&&!busy){
        clearTimeout(delay);
        clearInterval(tick);
        request('read',data.mission,{},true);
      }
    }
    function paint(extra=[],effect=''){
      const p=data.play;
      const selected=p?.selected||[];
      const removed=p?.removed||[];
      const opened=p?.opened??data.report.opened;
      $('output').textContent=opened;
      dialog.querySelectorAll('.wv-bolts i').forEach((el,i)=>el.classList.toggle('open',i<opened));
      cards().forEach((el,index)=>{
        const flip=extra.find(c=>c.index===index);
        const card=flip||selected.find(c=>c.index===index);
        const gone=!card&&(!p||removed.includes(index));
        el.disabled=!!card||gone;
        el.className=card?'up '+(flip?effect:''):gone?'removed':'';
        const front=el.querySelector('.wv-front');
        face(front,card?.word||'');
        el.setAttribute('aria-label',card?.word||(gone?'Chốt đã mở':'Thẻ '+(index+1)));
      });
      $('.wv-message').textContent=effect?extra.at(-1).word+(effect==='hit'?' · ✓ Đã mở chốt':' · × Khác họ'):
        p?.running?(selected.length?selected.at(-1).word+' · '+selected.length+'/'+(data.mission<=2?2:4)+' thẻ':'Ghép '+(data.mission<=2?'2':'4')+' thẻ cùng họ'):!p?.paused?'Lật thẻ đầu tiên để bắt đầu tính giờ.':'Đồng hồ tạm dừng';
    }
    function finish(won){
      clear();feedback=null;
      const stage=$('.wv-stage');
      stage.inert=true;
      stage.classList.add(won?'wv-won':'wv-burn');
      $('.wv-message').textContent=won?'Đã mở két!':'Hết giờ · Dữ liệu đang bị xoá';
      $('[role=timer]').textContent=clock(durationLeft());
      if(!won)sound.click('alarm');
      if(won&&data.mission===5&&sound.enabled)speak('Phía trước có hai cửa. Hãy nghe kỹ mật mã để chọn đường ra.',$('.wv-note'),'vi-VN');
      delay=setTimeout(displayReport,won&&data.mission===5?4300:1550);
    }
    function draw(op,fromTimer){
      clearInterval(tick);
      epoch=performance.now();
      if(data.report&&!data.match){
        if(!data.report.won&&(fromTimer||data.expired||op==='flip')&&screen==='board')finish(false);
        else displayReport();
        return;
      }
      if(screen!=='board'||op==='start')open(top(data.mission,sound)+board(data.mission),'board');
      $('.wv-stage').inert=false;
      if(data.match||data.miss){
        const hit=!!data.match;
        const extra=data.match?.cards||data.miss;
        paint(extra,hit?'hit':'miss');
        if(hit)sound.click('lock');
        else {clockTick();tick=setInterval(clockTick,100);}
        const stage=$('.wv-stage');
        stage.inert=true;
        if(hit)$('[role=timer]').textContent=clock(data.play?.remaining??durationLeft());
        delay=setTimeout(()=>{
          stage.inert=false;
          paint();
          if(hit)showFeedback(data.match.id);
          else if(data.play?.running){clearInterval(tick);tick=setInterval(clockTick,100);clockTick();}
        },hit?640:1000);
      }else{
        paint();clockTick();
        if(data.play.paused)showFeedback(data.play.paused);
        else if(op==='start')$('[data-flip]:enabled')?.focus({preventScroll:true});
      }
      if(data.play?.running&&!data.miss)tick=setInterval(clockTick,100);
    }
    function refreshMarks(){
      const opened=Array.from(dialog.querySelectorAll('details[open]')).map(el=>el.dataset.entry);
      const y=dialog.scrollTop;
      if(feedback){
        $('.wf-record').outerHTML=record(feedback,data.marks);
      }else if(screen==='report')displayReport();
      else savedList();
      for(const el of dialog.querySelectorAll('details'))if(opened.includes(el.dataset.entry))el.open=true;
      dialog.scrollTop=y;
    }
    async function request(op,mission,extra={},fromTimer=false){
      if(closed||busy)return;
      busy=true;
      const area=dialog.open?dialog:list;
      area.setAttribute('aria-busy','true');
      if(!data)list.innerHTML='<p role="status">Đang tải tiến độ…</p>';
      try{
        const result=await api('decoderVault',{op,mission,revision:data?.revision??null,...extra},true);
        if(closed)return;
        if(op==='mark'){
          data.marks=result.marks;data.revision=result.revision;
          refreshMarks();return;
        }
        data=result;
        if(op==='list')list.innerHTML=library(data);
        else draw(op,fromTimer);
      }catch(e){
        if(closed)return;
        clear();dialog.close();dialog.replaceChildren();screen='';feedback=null;data=null;
        list.innerHTML='<div class="panel" role="alert"><p></p>'+btn('reload','Tải lại tiến độ')+'</div>';
        list.querySelector('p').textContent=e.message;
      }finally{
        busy=false;area.removeAttribute('aria-busy');
      }
    }
    function click(e){
      const button=e.target.closest('button');
      if(!button||busy||button.disabled)return;
      const d=button.dataset;
      if('flip' in d){
        if(feedback||$('.wv-stage').inert)return;
        sound.init();sound.click('flip');
        button.classList.add('turning');
        request('flip',data.mission,{index:Number(d.flip)});return;
      }
      if(d.say){speak(d.say,$('.wv-note'));return;}
      if(d.mark){request('mark',null,{ids:[d.id],field:d.mark,value:!data.marks[d.id]?.[d.mark]});return;}
      if(!d.vault)return;
      const [op,n]=d.vault.split('-');
      if(op==='sound'){
        sound.toggle();button.textContent=sound.enabled?'Âm thanh bật':'Âm thanh tắt';return;
      }
      if(op==='exit'){exit();return;}
      if(op==='saved'){savedList();return;}
      if(op==='saveall'){request('mark',null,{ids:data.report.errors.map(([id])=>id),field:'saved',value:true});return;}
      if(op==='reload'){request('list');return;}
      if(op==='next'){
        stopVoice();feedback=null;$('.wv-overlay').remove();$('.wv-stage').inert=false;
        if(data.report){finish(true);return;}
        request('next',data.mission);return;
      }
      if(op==='start')sound.init();
      request(op,Number(n));
    }
    root.addEventListener('click',click);
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)exit();});
    request('list');
    return ()=>{closed=true;clear();root.removeEventListener('click',click);sound.close();dialog.close();dialog.remove();};
  }
  window.WhWordVault={mount,record,art,speak,stopVoice};
})();
