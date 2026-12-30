'use strict';

window.WhScanningZone=(()=>{
  let dispose=()=>{};
  const base='/scanning-zone';
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  // Source metadata is authoritative; legacy titles may already have a CAM/Orange prefix.
  const source=level=>'Orange '+level.book+' - Test '+level.test+' - Passage '+level.passage;
  const titleFor=level=>{
    const title=String(level.title||'').trim();
    if(![level.book,level.test,level.passage].every(value=>value!=null&&value!==''&&Number.isInteger(Number(value))&&Number(value)>0))return title;
    const name=title.replace(/^(?:(?:orange|cam(?:bridge)?(?:\s+ielts)?)\s*\d+\s*[-–—·.:/]*\s*test\s*\d+\s*[-–—·.:/]*\s*passage\s*\d+\s*[-–—·.:/]+\s*)+/i,'').trim();
    return source(level)+': '+(name||title);
  };
  function artworkFor(level){
    const cover=window.WhReadingCovers?.getOrange?.(level);
    const image=cover?`<img src="${escape(cover.src)}" alt="" loading="lazy" decoding="async" style="width:${cover.cols*100}%;height:${cover.rows*100}%;left:-${cover.col*100}%;top:-${cover.row*100}%">`:'';
    return `<div class="read-cover scan-card-cover" aria-hidden="true"><span class="read-cover-placeholder">📖</span>${image}</div>`;
  }
  const newTarget=()=>({kind:'synonym',clue:'',quote:'',occurrence:1});
  const sentenceLimit=5;
  const answerLimit=2;
  const clueType=kind=>({synonym:'Synonym',antonym:'Antonym',paraphrase:'Paraphrase'})[kind]||'Synonym';
  const searchable=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const button=(label,action,className='ghost',id='')=>`<button type="button" class="${className}" data-scan="${action}" data-scan-id="${escape(id)}">${label}</button>`;
  const notice=(message)=>`<p class="notice" role="status">${escape(message)}</p>`;
  const changePath=(id,invite,assignment)=>{const params=new URLSearchParams();if(invite)params.set('invite',invite);if(assignment)params.set('classAssignment',assignment);history.replaceState({},'',base+(id?'/'+encodeURIComponent(id):'')+(params.size?'?'+params.toString():''));};

  function mount(root,{api,user,teacher,isAdmin,levelId,roomId,host,copy,modal,script}){
    dispose();
    window.WhAnswerSound?.resetDefault();
    const lifetime=new AbortController();
    let playing=null, editing=null, selection=null, busy=false, levels=[], roomToken='', roomTimer, playTimer, hostDeadline=0, roomRefresh=false, lastBoard='', search='', selectedBook='', importRelease=false;
    dispose=()=>{lifetime.abort();clearInterval(roomTimer);clearInterval(playTimer);};
    const {signal}=lifetime;
    let assignmentId=!teacher?new URLSearchParams(location.search).get('classAssignment'):null;
    const call=(action,body={})=>api(action,body,true);
    const visible=()=>!signal.aborted&&root.isConnected;
    const publishLabel=level=>level.published?'Unpublish':'Publish';
    const choice=(name,label,value,values,format=value=>value)=>`<label class="field"><span>${label}</span><select name="${name}">${values.map(item=>`<option value="${item}" ${item===value?'selected':''}>${format(item)}</option>`).join('')}</select></label>`;
    const field=(name,label,value,max,options='')=>`<label class="field"><span>${label}</span><input name="${name}" value="${escape(value)}" maxlength="${max}" ${options}></label>`;
    const textField=(name,label,value,max,rows)=>`<label class="field"><span>${label}</span><textarea name="${name}" maxlength="${max}" rows="${rows}" required>${escape(value)}</textarea></label>`;

    function show(html){
      if(visible())root.innerHTML=html;
    }

    const studentUrl=(id,invite)=>location.origin+base+'/'+encodeURIComponent(id)+(invite?'?invite='+encodeURIComponent(invite):'');
    const raceUrl=(id,host)=>location.origin+base+'/room/'+encodeURIComponent(id)+(host?'?host=1':'');
    const locked=level=>!isAdmin&&(level.adminOwned||level.ownerId&&level.ownerId!==user?.sub);

    async function showList(message=''){
      if(!visible())return;
      assignmentId=null;
      clearInterval(playTimer);
      playing=null;
      editing=null;
      changePath();
      show(notice('Đang tải bài luyện…'));
      ({levels}=await call('scanList'));
      if(!visible())return;
      const books=[...new Set(levels.map(level=>Number(level.book)).filter(Number.isInteger))].sort((a,b)=>a-b);
      if(selectedBook&&!books.includes(Number(selectedBook)))selectedBook='';
      show(`<section class="panel scan-intro">
        <p>Tìm từ hoặc câu trong bài đọc có nghĩa tương đương với gợi ý.</p>
        ${teacher?`<div class="row">${button('+ Tạo bài','new','primary')}${button('Nhập bộ bài','import')}${isAdmin?button('Nhập, bảo vệ và giao bài','releaseImport'):''}<input type="file" accept=".json,application/json" data-scan-import hidden></div>`:''}
      </section>
      ${message?notice(message):''}
      <div class="scan-filters">
        <label class="field"><span>Bộ Orange</span><select data-scan-book><option value="">Tất cả bộ Orange</option>${books.map(book=>`<option value="${book}" ${selectedBook===String(book)?'selected':''}>Orange ${book}</option>`).join('')}</select></label>
        <label class="field scan-search"><span>Tìm bài Scanning Zone</span><input type="search" data-scan-search value="${escape(search)}" placeholder="Tên bài, test hoặc thư mục"></label>
      </div>
      <div class="scan-level-list${teacher?' scan-level-list-teacher':''}">${levels.map(level=>`<article class="panel scan-level-card" data-scan-book-number="${escape(level.book)}" data-scan-test-number="${escape(level.test)}" data-scan-passage-number="${escape(level.passage)}" data-scan-search-text="${escape(searchable(`${titleFor(level)} ${level.title} ${source(level)} Cam ${level.book} Cam${level.book} Cambridge ${level.book} ${level.folder||''}`))}">
        ${artworkFor(level)}
        <div class="scan-card-content">
          ${teacher?`<div class="scan-card-badges"><span class="tag ${level.published?'':'warn'}">${level.published?'Published':'Draft'}</span>${level.published?`<span class="tag">${level.studentLibrary!==false?'In Student Library':'Link only'}</span>`:''}${level.adminOwned?'<span class="tag purple">Admin managed</span>':''}</div>`:level.completed?'<div><span class="tag completed-tag">✓ Completed</span></div>':''}
          <h3>${escape(titleFor(level))}</h3><p>${escape(level.count)} mục tiêu</p>
          ${level.folder&&(teacher||!/^Orange\s+\d+(?:\s*[/·–—-]\s*Test\s+\d+)?$/i.test(level.folder.trim()))?`<p class="scan-folder">${escape(level.folder)}</p>`:''}
          ${level.pdfPage?`<p>PDF ${escape(level.pdfPage)}</p>`:''}
          ${!teacher?`<div class="row scan-card-actions">${button('Play','play','primary',level.id)}</div>`:''}
        </div>
        ${teacher?`<div class="row scan-card-actions scan-card-admin-actions">${actions(level)}</div>`:''}
      </article>`).join('')||'<div class="empty">Chưa có bài luyện được xuất bản.</div>'}</div>
      <p class="empty" data-scan-no-match hidden role="status">Không tìm thấy bài phù hợp.</p>`);
      filterLevels();
    }

    function filterLevels(){
      const query=searchable(search);
      const fields=[[/\b(?:orange|cambridge(?:\s+ielts)?|cam)\s*(\d+)\b/g,'scanBookNumber'],
        [/\btest\s*(\d+)\b/g,'scanTestNumber'],[/\bpassage\s*(\d+)\b/g,'scanPassageNumber']];
      const filters=fields.flatMap(([pattern,key])=>[...query.matchAll(pattern)].map(match=>[key,String(Number(match[1]))]));
      const words=fields.reduce((text,[pattern])=>text.replace(pattern,' '),query).trim().split(/\s+/);
      let visibleCount=0;
      for(const card of root.querySelectorAll('[data-scan-search-text]')){
        card.hidden=(selectedBook!==''&&card.dataset.scanBookNumber!==selectedBook)||filters.some(([key,value])=>card.dataset[key]!==value)||!window.WhCoreUtils.matchesCatalog(card.dataset.scanSearchText,words.join(' '));
        visibleCount+=Number(!card.hidden);
      }
      root.querySelector('[data-scan-no-match]').hidden=!levels.length||Boolean(visibleCount);
    }

    function actions(level){
      const b=(name,action,cls='tiny ghost')=>button(name,action,cls,level.id);
      return b('Preview','preview','tiny primary')+
        (!locked(level)?b('Edit','edit'):'')+b('Duplicate','duplicate')+
        (!locked(level)?b('Rename / folder','rename')+b(publishLabel(level),'publish')+
          (level.published?b(level.studentLibrary===false?'Assign to student library':'Remove from student library','assign'):''):'')+
        (isAdmin?b(level.adminOwned?'Remove admin protection':'Protect for teachers','protect'):'')+
        (level.published?b('Student link','share')+b('Live Room','createRoom')+b('Personal link','invite')+b('QR code','qr'):'')+
        (!locked(level)?b('Delete','delete','tiny danger'):'');
    }

    function newLevel(){
      return {title:'',book:10,test:1,passage:1,pdfPage:null,text:'',targets:[newTarget()],hintLimit:5,timeLimitMin:0,published:false};
    }

    function renderEditor(message=''){
      const level=editing.level;
      show(`<section class="panel scan-editor">
        <div class="sectionhead"><h2>${editing.id?'Chỉnh sửa bài':'Tạo bài mới'}</h2>${button('← Danh sách','list')}</div>
        ${message?notice(message):''}
        ${editing.id?`<div class="row scan-editor-state">
          <span class="tag ${level.published?'':'warn'}">${level.published?'Published':'Draft'}</span>
          <span>${level.published?'Học sinh có thể chơi bài này.':'Chỉ Teacher và Admin có thể mở bài.'}</span>
        </div>`:''}
        <form data-scan-form>
          ${field('title','Tiêu đề',level.title,120,'required')}
          <div class="scan-source-fields">
            ${choice('book','Bộ Orange',level.book,[10,11,12,13,14,15,16,17,18,19,20],n=>'Orange '+n)}
            ${choice('test','Test',level.test,[1,2,3,4])}
            ${choice('passage','Reading Passage',level.passage,[1,2,3])}
            ${field('pdfPage','Trang PDF (tùy chọn)',level.pdfPage,4,'type="number" min="1" max="1000"')}
          </div>
          ${textField('text','Nội dung đoạn đọc',level.text,25000,8)}
          <div class="scan-hint-setting">
            ${field('hintLimit','Lượt khoanh vùng mỗi ván',level.hintLimit??5,2,'type="number" min="0" max="12" step="1" required aria-describedby="scanHintHelp"')}
            <p id="scanHintHelp">Nhập 0 để tắt. Mỗi mục tiêu có thể dùng một lượt.</p>
          </div>
          <div class="scan-time-limit">
            ${choice('timed','Thời gian làm bài',level.timeLimitMin?'limited':'unlimited',['unlimited','limited'],value=>value==='limited'?'Có giới hạn':'Không giới hạn')}
            <div data-scan-time-field ${level.timeLimitMin?'':'hidden'}>${field('timeLimitMin','Số phút',level.timeLimitMin||10,3,`type="number" min="1" max="120" step="1" ${level.timeLimitMin?'required':'disabled'}`)}</div>
          </div>
          <h3>Mục tiêu theo thứ tự hiển thị</h3>
          <p>Nhập gợi ý, rồi dán nguyên văn cụm từ hoặc câu đáp án từ đoạn đọc. Nếu đáp án lặp lại, nhập số lần xuất hiện cần chấp nhận.</p>
          ${level.targets.map((item,index)=>`<fieldset class="scan-target-editor" data-scan-target>
            <legend>Mục ${index+1}</legend>
            ${choice('kind','Loại gợi ý',item.kind,['synonym','antonym','paraphrase'],clueType)}
            ${textField('clue','Gợi ý hiện cho học sinh',item.clue,400,2)}
            ${textField('quote','Đáp án nguyên văn',item.quote,800,2)}
            ${field('meaningVi','Nghĩa tiếng Việt sau khi trả lời đúng',item.meaningVi||'',450)}
            ${field('contrast','Từ trái nghĩa bổ sung (tùy chọn)',item.contrast||'',450)}
            <div class="row scan-editor-tools">
              ${field('occurrence','Lần xuất hiện (vị trí gợi ý)',item.occurrence,3,'type="number" min="1" max="100" required')}
              <div class="row">
                ${index>0?button('↑ Lên','up','tiny ghost',index):''}
                ${index<level.targets.length-1?button('↓ Xuống','down','tiny ghost',index):''}
                ${level.targets.length>1?button('Bỏ mục','remove','tiny ghost',index):''}
              </div>
            </div>
          </fieldset>`).join('')}
          <p data-scan-error role="alert"></p>
          <div class="row">
            <button class="primary" type="submit">${level.published?'Lưu và cập nhật bài đã publish':'Lưu Draft'}</button>
            ${level.targets.length<20?button('+ Thêm mục tiêu','add'):''}
            ${editing.id?button('Preview','preview','ghost',editing.id)+button(publishLabel(level),'publish','ghost',editing.id):''}
          </div>
        </form>
      </section>`);
    }

    function editorValues(form){
      const input=new FormData(form);
      const targets=[...form.querySelectorAll('[data-scan-target]')].map(item=>({
        kind:item.querySelector('[name=kind]').value,
        clue:item.querySelector('[name=clue]').value,
        quote:item.querySelector('[name=quote]').value,
        meaningVi:item.querySelector('[name=meaningVi]').value,
        contrast:item.querySelector('[name=contrast]').value,
        occurrence:Number(item.querySelector('[name=occurrence]').value),
      }));
      return {title:input.get('title'),text:input.get('text'),book:Number(input.get('book')),test:Number(input.get('test')),
        passage:Number(input.get('passage')),pdfPage:input.get('pdfPage')?Number(input.get('pdfPage')):null,
        hintLimit:Number(input.get('hintLimit')),timeLimitMin:input.get('timed')==='limited'?Number(input.get('timeLimitMin')):0,targets};
    }

    function hasChanges(form){
      const level=editing.saved;
      const values=editorValues(form);
      return Object.entries(values).some(([key,value])=>key==='targets'
        ? JSON.stringify(value)!==JSON.stringify(level.targets.map(({kind,clue,quote,meaningVi,contrast,occurrence})=>({kind,clue,quote,meaningVi:meaningVi||'',contrast:contrast||'',occurrence})))
        : value!==(level[key]??(key==='timeLimitMin'?0:null)));
    }

    function errorAtForm(message){
      const messageBox=root.querySelector('[data-scan-error]');
      if(messageBox){messageBox.textContent=message;return;}
      show(`<section class="panel">${notice(message)}${button('← Danh sách','list')}</section>`);
    }

    function readingMarkup(level,completed,hint,sentenceHint,answerHint){
      const view=window.WhPassageLayout?.project?.(level.text,escape);
      const highlights=completed.flatMap(item=>window.WhScanningMatch.rangesFor(level.text,item).map(range=>({...range,index:item.index})));
      const boundaries=[...new Set([0,level.text.length,...[...highlights,hint,sentenceHint,answerHint].filter(Boolean).flatMap(item=>[item.start,item.end])])].sort((a,b)=>a-b);
      const covers=(range,start)=>range&&range.start<=start&&start<range.end;
      return boundaries.slice(0,-1).map((start,index)=>{
        const segment=view?.render(start,boundaries[index+1])??escape(level.text.slice(start,boundaries[index+1]));
        const done=highlights.find(item=>covers(item,start));
        const content=done?`<mark class="scan-color-${done.index}">${segment}</mark>`:segment;
        const paragraph=covers(hint,start),sentence=covers(sentenceHint,start),answer=covers(answerHint,start);
        return paragraph||sentence||answer
          ?`<span class="scan-hint-region ${sentence?'scan-hint-sentence':''} ${answer?'scan-hint-answer':''}" ${paragraph?'data-scan-hint-region':''} ${sentence?'data-scan-hint-sentence':''} ${answer?'data-scan-hint-answer':''}>${content}</span>`
          :content;
      }).join('');
    }

    const localDeadline=(deadline,serverNow)=>deadline?Date.now()+Math.max(0,deadline-serverNow):0;
    function renderTick(){
      const state=playing;
      if(!state||!visible()||state.closed||state.completed.length===state.level.targets.length)return;
      const target=root.querySelector('[data-scan-timer]');
      if(!state.deadline){if(target)target.textContent='Unlimited';return;}
      const seconds=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));
      const timer=root.querySelector('[data-scan-timer]');
      if(timer)timer.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
      if(seconds||busy)return;
      if(roomId)return;
      state.closed=true;
      state.expired=true;
      clearInterval(playTimer);
      clearInterval(roomTimer);
      renderPlay();
      if(roomId)void showRank().catch(()=>{});
    }
    function startPlayTimer(){
      clearInterval(playTimer);
      if(!visible())return;
      if(playing?.deadline||roomId)playTimer=setInterval(renderTick,500);
    }

    function renderPlay(message='',tone=''){
      selection=null;
      const state=playing;
      const {level,completed}=state;
      const index=completed.length;
      const target=state.closed?null:level.targets[index];
      show(`<section class="panel scan-play-head">
        <div><span class="tag">${state.preview?'Teacher Preview':'Scanning Zone'}</span><h2>${escape(titleFor(level))}</h2>${level.pdfPage?`<p>PDF ${escape(level.pdfPage)}</p>`: ''}</div>
        ${roomId?'<a class="button ghost" href="/scanning-zone">← Thoát phòng</a>':button('← Danh sách','list')}
      </section>
      ${target?'<reasy-music phase="play"></reasy-music>':''}
      <div class="scan-play-grid">
        <div class="panel scan-clue-panel">
          <div class="row scan-stats"><span class="tag">Số lần sai: ${state.wrong||0}</span>${(state.deadline||roomId)&&target?'<span class="tag">Còn lại <strong data-scan-timer></strong></span>':''}</div>
          ${roomId?'<p data-scan-room-note role="status">'+escape(state.note?'Teacher: '+state.note:'')+'</p>':''}
          ${target?`<section class="scan-clue scan-color-${index}">
            <div class="row"><strong>Mục ${index+1} / ${level.targets.length}</strong><small>${clueType(target.kind)}</small></div>
            <h3>${escape(target.clue)}</h3>
            <p>Bôi đen đáp án trong bài. Trên màn hình cảm ứng, bấm xác nhận sau khi chọn.</p>
            <div class="row">
              <button type="button" class="tiny ghost" data-scan="confirm" disabled>Xác nhận vùng chọn</button>
              ${level.hintLimit?`<button type="button" class="tiny ghost scan-hint-control" data-scan="hint" ${state.hint||!state.remainingHints?'disabled':''}>${state.hint?'Đã khoanh vùng':'Khoanh vùng'} (${state.remainingHints})</button>`:''}
              <button type="button" class="tiny ghost scan-hint-control" data-scan="sentence" ${state.sentenceHint||!state.sentenceRemaining?'disabled':''}>${state.sentenceHint?'Đã khoanh câu':'Khoanh câu'} (${state.sentenceRemaining})</button>
              <button type="button" class="tiny ghost scan-hint-control" data-scan="reveal-answer" ${state.answerHint||!state.answerRemaining?'disabled':''}>${state.answerHint?'Đã hiện đáp án':'Hiện đáp án'} (${state.answerRemaining})</button>
            </div>
          </section>`:`<section class="scan-finished"><h3>${state.expired?'Hết thời gian':state.closed?'Phòng đã kết thúc':'Đã scan xong!'}</h3><p>Bạn đã tìm đúng ${completed.length} / ${level.targets.length} mục.</p>${roomId?`<p data-scan-rank role="status">Đang tải thứ hạng…</p>${button('Cập nhật hạng','rank','tiny ghost')}`:button('Chơi lại','replay','ghost',state.id)}</section>`}
          <p data-scan-status role="status" class="${tone}">${escape(message)}</p>
          ${completed.length?`<h3 class="scan-complete-title">Đã scan xong</h3><ol class="scan-completed">${completed.map(({index,start,end,meaningVi})=>`<li class="scan-color-${index}"><span aria-hidden="true">✓</span> <strong>${escape(level.text.slice(start,end))}</strong>${meaningVi?`<span class="scan-meaning"> · ${escape(meaningVi)}</span>`:''}</li>`).join('')}</ol>`:''}
        </div>
        <article class="panel scan-reading"><h3>Bài đọc</h3><div class="scan-passage scan-color-${index}" tabindex="0" data-scan-passage>${readingMarkup(level,completed,state.hint,state.sentenceHint,state.answerHint)}</div></article>
      </div>
      ${!target&&completed.length?`<section class="panel scan-review"><h2>Vocabulary Review</h2><p>Bấm từng thẻ để xem từ tương đương hoặc trái nghĩa.</p><div class="scan-review-grid">${completed.map(item=>{
        const clue=level.targets[item.index];
        return `<details class="scan-flashcard scan-color-${item.index}"><summary><strong>${escape(level.text.slice(item.start,item.end))}</strong><span>${escape(item.meaningVi||'')}</span><small>↻ Xem từ tương đương</small></summary><div><b>${clueType(clue.kind)}</b><p>${escape(clue.clue)}</p>${item.contrast?`<b>Antonyms</b><p>${escape(item.contrast)}</p>`:''}</div></details>`;
      }).join('')}</div></section>`:''}`);
      renderTick();
      if(!target&&completed.length===level.targets.length)root.querySelector('.scan-review')?.scrollIntoView({block:'start'});
    }

    async function open(id,mode){
      if(!visible())return;
      clearInterval(playTimer);
      playing=null;
      editing=null;
      const invite=teacher?null:new URLSearchParams(location.search).get('invite');
      const assignment=id===levelId?assignmentId:null;
      changePath(id,invite,assignment);
      show(notice('Đang tải bài luyện…'));
      const {level,cursor,previewHints,deadline,serverNow}=await call('scanOpen',{id,invite,...(assignment?{classAssignmentId:assignment}:{})});
      if(!visible())return;
      if(teacher&&mode!=='preview'&&!locked(level)){
        editing={id,level,saved:level};
        renderEditor();
      }else{
        playing={id,level,cursor,preview:teacher,completed:[],previewHints,remainingHints:level.hintLimit,hint:null,
          sentenceRemaining:sentenceLimit,sentenceHint:null,answerRemaining:answerLimit,answerHint:null,wrong:0,
          deadline:teacher&&level.timeLimitMin?Date.now()+level.timeLimitMin*60_000:localDeadline(deadline,serverNow)};
        renderPlay();
        startPlayTimer();
      }
    }

    function renderLink(url,heading='Student link'){
      const dialog=modal({title:heading,body:`<label class="field"><span>Link</span><input readonly value="${escape(url)}"></label><button class="primary" type="button">Sao chép link</button>`});
      dialog.querySelector('.primary').onclick=()=>void copy(url);
      return dialog;
    }

    function manageDialog(title,body,submit){
      const dialog=modal({title,body:`<form>${body}<p role="alert"></p><button class="primary" type="submit">Lưu</button></form>`});
      const form=dialog.querySelector('form');
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        const submitter=event.submitter;
        submitter.disabled=true;
        try{await submit(new FormData(form));dialog.remove();}
        catch(error){form.querySelector('[role=alert]').textContent=error.message;}
        finally{submitter.disabled=false;}
      });
    }

    const roomRequest=(action,params={},authenticated=host)=>api(action,{room:roomId,...params},authenticated);
    const playerRequest=(action,params={})=>roomRequest(action,{token:roomToken,...params},false);

    function renderBoard(result){
      const room=result.room,board=result.board;
      hostDeadline=localDeadline(room.deadline,room.serverNow);updateHostClock();
      const snapshot=JSON.stringify([room.status,room.deadline,room.minutes,room.note,board]);
      if(snapshot===lastBoard||root.contains(document.activeElement)&&document.activeElement.matches('[data-scan-room-input]'))return;
      lastBoard=snapshot;
      const link=raceUrl(roomId,false);
      show(`<section class="panel scan-room-head">
        <div><span class="tag">Live Room</span><h1>${escape(room.title)}</h1>
        <p>${{waiting:'Đang chờ học sinh',active:'Đang diễn ra',finished:'Đã kết thúc'}[room.status]} · ${board.length} người</p></div>
        <a href="/scanning-zone">← Scanning Zone</a>
        <div class="row">
          ${button('Sao chép link vào phòng','roomShare','primary')}
          ${room.status==='waiting'?button('Bắt đầu cuộc đua','roomStart','primary'):''}
          ${room.status==='active'?button('Kết thúc cuộc đua','roomEnd'):''}
        </div>
        <input value="${escape(link)}" readonly aria-label="Link vào phòng">
        ${room.status!=='finished'?`<div class="row"><label class="field"><span>${room.status==='active'?'Số phút còn lại (0 = không giới hạn)':'Thời gian (phút, 0 = không giới hạn)'}</span><input data-scan-room-input data-scan-room-minutes type="number" min="0" max="180" value="${room.status==='active'?(room.deadline?Math.max(1,Math.ceil((room.deadline-room.serverNow)/60000)):0):room.minutes}"></label>${button('Cập nhật thời gian','roomTime')}<span class="tag" data-scan-host-clock></span></div>
        <div class="row"><label class="field"><span>Teacher note</span><input data-scan-room-input data-scan-room-note-input maxlength="500" value="${escape(room.note)}"></label>${button('Gửi note','roomNote')}${button('Xóa note','roomClearNote')}</div>`:''}
        <p data-scan-error role="alert"></p>
      </section>
      ${room.status==='finished'?'':`<reasy-music phase="${room.status==='waiting'?'lobby':'play'}"></reasy-music>`}
      <section class="panel">
        <h2>Bảng xếp hạng</h2>
        ${board.length?`<div class="tablewrap"><table><thead><tr><th>Hạng</th><th>Học sinh</th><th>Điểm</th><th>Tiến độ</th><th>Chính xác</th><th>Thời gian</th></tr></thead>
          <tbody>${board.map((entry,index)=>`<tr><td>${index+1}</td><td><span class="live-student-name">${escape(entry.name)}${room.status!=='finished'?`<button type="button" class="ghost live-remove-student" data-scan="roomRemove" data-scan-id="${escape(entry.id)}" title="Loại khỏi phòng" aria-label="Loại ${escape(entry.name)} khỏi phòng">×</button>`:''}</span></td><td>${entry.score}</td><td>${entry.done}/${room.count}</td><td>${entry.accuracy}%</td><td>${entry.seconds}s</td></tr>`).join('')}</tbody></table></div>`:'<p>Chưa có ai vào phòng.</p>'}
      </section>`);
      updateHostClock();
    }
    function updateHostClock(){const node=root.querySelector('[data-scan-host-clock]');if(node){const t=Math.max(0,Math.ceil((hostDeadline-Date.now())/1000));node.textContent=hostDeadline?'Còn lại '+Math.floor(t/60)+':'+String(t%60).padStart(2,'0'):'Không giới hạn';}}

    async function showRank(){
      const result=await playerRequest('scanRoomRank');
      if(!visible())return;
      const caption=result.rank?`Hạng #${result.rank} / ${result.total} · ${result.score} điểm`:`${result.score} điểm`;
      const target=root.querySelector('[data-scan-rank]');
      if(target){target.textContent=caption;return;}
      show(`<section class="panel"><span class="tag">Live Room</span><h1>${escape(result.room.title)}</h1><h2>${escape(caption)}</h2><a href="/scanning-zone">← Scanning Zone</a></section>`);
    }

    async function updateRoom(){
      if(!visible()||roomRefresh||busy||document.hidden)return;
      roomRefresh=true;
      try{
        if(host){
          const result=await roomRequest('scanRoomBoard');
          if(visible())renderBoard(result);
          if(result.room.status==='finished')clearInterval(roomTimer);
        }else if(playing){
          const {room}=await playerRequest('scanRoomPulse');
          if(visible()){playing.deadline=localDeadline(room.deadline,room.serverNow);playing.note=room.note;const note=root.querySelector('[data-scan-room-note]');if(note)note.textContent=room.note?'Teacher: '+room.note:'';}
          if(room.status==='finished'&&visible()){
            clearInterval(roomTimer);
            playing.closed=true;
            renderPlay();
            await showRank();
          }
        }else if(roomToken){
          const result=await playerRequest('scanRoomState');
          if(!visible())return;
          if(result.level){
            const {level,completed,remaining,hint,sentenceRemaining,sentenceHint,answerRemaining,answerHint,wrong}=result;
            playing={id:roomId,level,completed,remainingHints:remaining,hint,sentenceRemaining,sentenceHint,answerRemaining,answerHint,wrong,preview:false,closed:result.room.status==='finished',
              deadline:localDeadline(result.room.deadline,result.room.serverNow),note:result.room.note};
            clearInterval(roomTimer);
            roomTimer=setInterval(updateRoom,4000);
            renderPlay();
            startPlayTimer();
            if(playing.closed||completed.length===level.targets.length){clearInterval(roomTimer);await showRank();}
          }else if(result.room.status==='waiting'){const note=root.querySelector('[data-scan-room-note]');if(note)note.textContent=result.room.note?'Teacher: '+result.room.note:'';}else if(result.room.status!=='waiting'){
            clearInterval(roomTimer);
            await showRank();
          }
        }
      }catch(error){if(visible()){if(error.status===403||error.status===404){clearInterval(roomTimer);clearInterval(playTimer);show(`<section class="panel">${notice(error.message)}<a href="/scanning-zone">← Scanning Zone</a></section>`);}else if(host)errorAtForm(error.message);}}
      finally{roomRefresh=false;}
    }

    async function setupRoom(){
      if(host){
        playTimer=setInterval(updateHostClock,1000);
        roomTimer=setInterval(updateRoom,3000);
        await updateRoom();
        return;
      }
      roomToken=sessionStorage.getItem('wh-scan-room-'+roomId)||'';
      const {room}=await roomRequest('scanRoomInfo');
      if(!visible())return;
      if(roomToken){
        show(`<section class="panel"><h1>${escape(room.title)}</h1><p role="status">Đang chờ giáo viên bắt đầu…</p><p data-scan-room-note role="status"></p>${room.status==='waiting'?'<reasy-music phase="lobby"></reasy-music>':''}</section>`);
        roomTimer=setInterval(updateRoom,3000);
        await updateRoom();
      }else{
        show(`<section class="panel"><span class="tag">Live Room</span><h1>${escape(room.title)}</h1>
          ${room.status!=='finished'?`<reasy-music phase="${room.status==='waiting'?'lobby':'play'}"></reasy-music><form data-scan-join>${field('name','Tên của bạn','',60,'required')}<button class="primary" type="submit">Vào phòng</button><p data-scan-error role="alert"></p></form>`:'<p>Phòng đã bắt đầu hoặc kết thúc.</p>'}
          </section>`);
      }
    }

    function readSelection(){
      const passage=root.querySelector('[data-scan-passage]');
      const selected=window.getSelection();
      if(!passage||!selected?.rangeCount||selected.isCollapsed||playing?.closed||!playing?.level.targets[playing.completed.length])return null;
      const range=selected.getRangeAt(0);
      if(!passage.contains(range.startContainer)||!passage.contains(range.endContainer))return null;
      const before=range.cloneRange();
      before.selectNodeContents(passage);
      before.setEnd(range.startContainer,range.startOffset);
      const selectedText=range=>window.WhPassageLayout?.sourceSelectionText?.(range)??range.toString();
      const text=selectedText(range), prefix=selectedText(before).length;
      const start=prefix+text.length-text.trimStart().length;
      const end=prefix+text.trimEnd().length;
      return end>start?{start,end}:null;
    }

    function updateSelection(){
      if(!visible()||!playing||busy)return;
      const area=readSelection();
      if(!area)return;
      selection=area;
      const confirm=root.querySelector('[data-scan=confirm]');
      if(confirm)confirm.disabled=false;
    }

    async function answer(area){
      window.WhAnswerSound?.unlock();
      const state=playing;
      if(!area||!state||state.closed||busy)return;
      const index=state.completed.length;
      const target=state.level.targets[index];
      if(!target)return;
      const status=root.querySelector('[data-scan-status]');
      const confirm=root.querySelector('[data-scan=confirm]');
      busy=true;
      confirm.disabled=true;
      try{
        let response;
        if(state.preview){
          const correct=window.WhScanningMatch.matchesSelection(state.level.text,target,area.start,area.end);
          response={correct,start:target.start,end:target.end,index,meaningVi:target.meaningVi,contrast:target.contrast,wrong:state.wrong+Number(!correct)};
        }else{
          if(state.pending?.start!==area.start||state.pending?.end!==area.end)state.pending={...area,request:crypto.randomUUID()};
          response=roomId?await playerRequest('scanRoomAnswer',{index,...state.pending})
            :await call('scanAnswer',{id:state.id,cursor:state.cursor,...state.pending});
          state.pending=null;
        }
        if(!visible()||state!==playing)return;
        window.getSelection()?.removeAllRanges();
        selection=null;
        state.wrong=response.wrong;
        window.WhAnswerSound?.play(response.correct);
        if(!response.correct){
          renderPlay('Chưa khớp. Thử bôi đúng từ hoặc cụm từ tương đương.','scan-retry');
          return;
        }
        state.completed.push({start:response.start,end:response.end,index:response.index,meaningVi:response.meaningVi,contrast:response.contrast});
        state.cursor=response.cursor;
        state.hint=null;
        state.sentenceHint=null;
        state.answerHint=null;
        const restoreFocus=document.activeElement===confirm;
        renderPlay('Đúng rồi! Tất cả lần xuất hiện của đáp án đã được tô màu.','scan-correct');
        if(restoreFocus)root.querySelector('[data-scan-passage]').focus({preventScroll:true});
        if(state.completed.length===state.level.targets.length){
          clearInterval(playTimer);
          if(roomId){clearInterval(roomTimer);await showRank();}
        }
      }catch(error){
        if(!visible())return;
        status.className='scan-retry';
        status.textContent=error.message;
        if(error.status===404||error.status===409){
          const playAgain=document.createElement('button');
          playAgain.type='button';playAgain.className='tiny ghost';
          playAgain.dataset.scan=roomId?'rank':'list';playAgain.textContent=roomId?'Xem thứ hạng':'Về danh sách';
          status.after(playAgain);
        }else confirm.disabled=!selection;
      }finally{busy=false;}
    }

    async function showHint(control,kind='paragraph'){
      const state=playing;
      const sentence=kind==='sentence';
      const reveal=kind==='answer';
      const regionKey=reveal?'answerHint':sentence?'sentenceHint':'hint';
      const counterKey=reveal?'answerRemaining':sentence?'sentenceRemaining':'remainingHints';
      if(!state||state.closed||state[regionKey]||!state[counterKey])return;
      busy=true;
      control.disabled=true;
      const status=root.querySelector('[data-scan-status]');
      try{
        const response=state.preview
          ? {range:state.previewHints[state.completed.length][kind],remaining:state[counterKey]-1}
          : roomId?await playerRequest('scanRoomHint',{index:state.completed.length,kind})
            : await call('scanHint',{id:state.id,cursor:state.cursor,kind});
        if(!visible()||state!==playing)return;
        state[regionKey]=response.range;
        state[counterKey]=response.remaining;
        window.getSelection()?.removeAllRanges();
        renderPlay(reveal?'Đáp án đã được đánh dấu. Bôi đúng vùng đó để tiếp tục.':sentence?'Tìm đáp án trong câu đang được khoanh.':'Tìm đáp án trong đoạn đang được khoanh.','scan-hint-status');
        root.querySelector(reveal?'[data-scan-hint-answer]':sentence?'[data-scan-hint-sentence]':'[data-scan-hint-region]')?.scrollIntoView({block:'center'});
      }catch(error){
        if(!visible())return;
        status.className='scan-retry';
        status.textContent=error.message;
        control.disabled=false;
      }finally{busy=false;}
    }

    // Keep the fallback visible when an image cannot load; no effect on playback.
    root.addEventListener('error',event=>{if(event.target.matches?.('.scan-card-cover img'))event.target.remove();},{capture:true,signal});
    root.addEventListener('pointerdown',event=>{
      if(event.target.closest('[data-scan-passage]')&&!busy){
        selection=null;
        const confirm=root.querySelector('[data-scan=confirm]');
        if(confirm)confirm.disabled=true;
      }
    },{signal});
    document.addEventListener('selectionchange',updateSelection,{signal});
    root.addEventListener('pointerup',event=>{
      if(event.pointerType!=='mouse'||!event.target.closest('[data-scan-passage]'))return;
      const area=readSelection();
      if(area)void answer(area);
    },{signal});
    root.addEventListener('input',event=>{
      if(!event.target.matches('[data-scan-search]'))return;
      search=event.target.value;
      filterLevels();
    },{signal});
    root.addEventListener('change',event=>{
      if(event.target.matches('[data-scan-book]')){
        selectedBook=event.target.value;
        filterLevels();
        return;
      }
      if(event.target.matches('[data-scan-import]')&&teacher){
        const file=event.target.files[0];
        if(file&&!busy){
          busy=true;
          void (async()=>{
            try{
              if(file.size>1_000_000)throw Error('Tệp JSON vượt quá 1 MB.');
              const levels=JSON.parse(await file.text());
              const result=await call('scanImport',{levels,release:importRelease});
              if(visible())await showList(importRelease?`Đã nhập, bảo vệ và giao ${result.imported} bài. ${result.existing} bài đã có.`:`Đã nhập ${result.imported} bài Draft. ${result.existing} bài đã có.`);
            }catch(error){if(visible())errorAtForm(error instanceof SyntaxError?'Tệp JSON không hợp lệ.':error.message);}
            finally{busy=false;event.target.value='';}
          })();
        }
        return;
      }
      if(event.target.name==='timed'){
        const limited=event.target.value==='limited';
        const field=event.target.form.querySelector('[data-scan-time-field]');
        field.hidden=!limited;
        field.querySelector('input').disabled=!limited;
        field.querySelector('input').required=limited;
      }
      if(event.target.name!=='book'||!editing)return;
      const test=event.target.form.elements.test;
      const value=Number(test.value);
      const size=4;
      test.replaceChildren(...Array.from({length:size},(_,index)=>new Option(index+1,index+1,false,index+1===Math.min(size,value))));
    },{signal});

    async function saveEditor(form){
      const values=editorValues(form);
      const response=await call('scanSave',{...values,id:editing.id,revision:editing.level.revision});
      if(!visible())return;
      editing={id:response.id||editing.id,level:response.level,saved:response.level};
      changePath(editing.id);
      renderEditor('Đã lưu bài.');
    }

    root.addEventListener('submit',async event=>{
      if(event.target.matches('[data-scan-join]')){
        event.preventDefault();
        if(busy)return;
        busy=true;
        event.submitter.disabled=true;
        try{
          const response=await roomRequest('scanRoomJoin',{name:new FormData(event.target).get('name')},Boolean(user));
          roomToken=response.token;
          sessionStorage.setItem('wh-scan-room-'+roomId,roomToken);
          await setupRoom();
        }catch(error){if(visible())errorAtForm(error.message);}
        finally{busy=false;event.submitter.disabled=false;}
        return;
      }
      if(!event.target.matches('[data-scan-form]'))return;
      event.preventDefault();
      if(!editing||busy)return;
      const submit=event.submitter;
      busy=true;
      submit.disabled=true;
      const error=root.querySelector('[data-scan-error]');
      error.textContent='';
      try{await saveEditor(event.target);}
      catch(err){if(visible())error.textContent=err.message;}
      finally{busy=false;submit.disabled=false;}
    },{signal});

    root.addEventListener('click',async event=>{
      const control=event.target.closest('[data-scan]');
      if(!control||busy)return;
      const action=control.dataset.scan;
      const id=control.dataset.scanId;
      const selected=levels.find(level=>level.id===id);
      if(action==='confirm'){await answer(selection||readSelection());return;}
      if(['hint','sentence','reveal-answer'].includes(action)){await showHint(control,action==='reveal-answer'?'answer':action==='sentence'?'sentence':'paragraph');return;}
      busy=true;
      try{
        switch(action){
          case 'list': await showList(); break;
          case 'import': case 'releaseImport':
            importRelease=action==='releaseImport';
            root.querySelector('[data-scan-import]').click();
            break;
          case 'new': editing={id:null,level:newLevel()}; renderEditor(); break;
          case 'edit': case 'play': case 'preview': case 'replay':
            if(editing?.id&&hasChanges(control.form)){errorAtForm('Lưu thay đổi trước khi chơi thử.');break;}
            await open(id,action==='replay'&&teacher?'preview':action);
            break;
          case 'publish': {
            if(editing?.id&&hasChanges(control.form)){errorAtForm('Lưu thay đổi trước khi chuyển trạng thái.');break;}
            const previous=editing?.level||selected;
            const {level}=await call('scanPublish',{id,revision:previous.revision,published:!previous.published});
            if(!visible())return;
            const message=level.published?'Đã publish bài.':'Đã chuyển về Draft.';
            if(editing){
              editing.level=level;
              editing.saved=level;
              renderEditor(message);
            }else await showList(message);
            break;
          }
          case 'duplicate': {
            const {id:newId}=await call('scanDuplicate',{id});
            if(visible())await open(newId,'edit');
            break;
          }
          case 'rename': {
            manageDialog('Rename / folder',field('title','Tên bài',selected.title,120,'required')+
              field('folder','Thư mục',selected.folder,120),async form=>{
              await call('scanRename',{id,revision:selected.revision,title:form.get('title'),folder:form.get('folder')});
              if(visible())await showList('Đã đổi tên hoặc thư mục.');
            });
            break;
          }
          case 'assign':
            await call('scanAssign',{id,revision:selected.revision,assigned:selected.studentLibrary===false});
            if(visible())await showList(selected.studentLibrary===false?'Đã đưa bài vào thư viện học sinh.':'Đã gỡ bài khỏi thư viện học sinh.');
            break;
          case 'protect':
            await call('scanProtect',{id,revision:selected.revision,protected:!selected.adminOwned});
            if(visible())await showList('Đã cập nhật trạng thái bảo vệ.');
            break;
          case 'delete':
            await call('scanDelete',{id,revision:selected.revision});
            if(visible())await showList('Đã xóa bài.');
            break;
          case 'share': renderLink(studentUrl(id)); break;
          case 'invite':
            manageDialog('Personal link',field('email','Email tài khoản học sinh','',254,'type="email" required'),async form=>{
              const {invite}=await call('scanInvite',{id,email:form.get('email')});
              if(visible())renderLink(studentUrl(id,invite),'Personal link');
            });
            break;
          case 'qr': {
            const url=studentUrl(id);
            const dialog=renderLink(url,'QR code');
            const target=document.createElement('div');
            target.className='scan-qr';
            dialog.querySelector('label').before(target);
            try{
              await script('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js','QRCode');
              if(dialog.isConnected)new window.QRCode(target,{text:url,width:210,height:210});
            }catch{target.textContent='Không tải được mã QR. Bạn vẫn có thể sao chép link bên dưới.';}
            break;
          }
          case 'createRoom': {
            const room=await call('scanRoomCreate',{id});
            if(visible())location.assign(raceUrl(room.id,true));
            break;
          }
          case 'roomShare': await copy(raceUrl(roomId,false)); break;
          case 'roomStart': case 'roomEnd': case 'roomTime': case 'roomNote': case 'roomClearNote': case 'roomRemove': {
            if(action==='roomRemove'&&!confirm('Loại học sinh này khỏi phòng?'))break;
            if(action==='roomEnd'&&!confirm('End the room?'))break;
            const minutes=root.querySelector('[data-scan-room-minutes]'),note=root.querySelector('[data-scan-room-note-input]');
            if(action==='roomTime'&&(!minutes.value.trim()||!minutes.checkValidity()))throw Error('Nhập thời gian từ 0–180 phút.');
            const actions={roomStart:'Start',roomEnd:'End',roomTime:'Time',roomNote:'Note',roomClearNote:'Note',roomRemove:'Remove'};
            const params=action==='roomTime'?{minutes:Number(minutes.value)}:action==='roomNote'?{note:note.value}:action==='roomClearNote'?{note:''}:action==='roomRemove'?{player:id}:{};
            await roomRequest('scanRoom'+actions[action],params);
            lastBoard='';renderBoard(await roomRequest('scanRoomBoard'));
            break;
          }
          case 'rank': await showRank(); break;
          case 'add': case 'remove': case 'up': case 'down': {
            const values=editorValues(control.form);
            const items=values.targets;
            const index=Number(id);
            if(action==='add')items.push(newTarget());
            else if(action==='remove')items.splice(index,1);
            else{
              const next=index+(action==='up'?-1:1);
              [items[index],items[next]]=[items[next],items[index]];
            }
            editing.level={...editing.level,...values};
            renderEditor();
            break;
          }
        }
      }catch(error){if(visible())errorAtForm(error.message);}
      finally{busy=false;}
    },{signal});

    void (roomId?setupRoom():levelId?open(levelId):showList()).catch(error=>{if(visible())errorAtForm(error.message);});
  }

  return {mount,unmount:()=>{const cleanup=dispose;dispose=()=>{};cleanup();},titleFor};
})();

