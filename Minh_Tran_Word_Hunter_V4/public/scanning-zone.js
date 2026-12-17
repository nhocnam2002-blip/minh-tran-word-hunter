'use strict';

window.WhScanningZone=(()=>{
  let dispose=()=>{};
  const base='/scanning-zone';
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const source=level=>'Cambridge IELTS '+level.book+' · Test '+level.test+' · Passage '+level.passage+(level.pdfPage?' · PDF '+level.pdfPage:'');
  const newTarget=()=>({kind:'synonym',clue:'',quote:'',occurrence:1});
  const button=(label,action,className='ghost',id='')=>`<button type="button" class="${className}" data-scan="${action}" data-scan-id="${escape(id)}">${label}</button>`;
  const notice=(message)=>`<p class="notice" role="status">${escape(message)}</p>`;
  const changePath=id=>history.replaceState({},'',base+(id?'/'+encodeURIComponent(id):''));

  function mount(root,{api,teacher,levelId,onEmpty}){
    dispose();
    const lifetime=new AbortController();
    let playing=null, editing=null, selection=null, busy=false;
    dispose=()=>lifetime.abort();
    const {signal}=lifetime;
    const call=(action,body={})=>api(action,body,true);
    const visible=()=>!signal.aborted&&root.isConnected;
    const publishLabel=level=>level.published?'Unpublish':'Publish';
    const choice=(name,label,value,values,format=value=>value)=>`<label class="field"><span>${label}</span><select name="${name}">${values.map(item=>`<option value="${item}" ${item===value?'selected':''}>${format(item)}</option>`).join('')}</select></label>`;
    const field=(name,label,value,max,options='')=>`<label class="field"><span>${label}</span><input name="${name}" value="${escape(value)}" maxlength="${max}" ${options}></label>`;
    const textField=(name,label,value,max,rows)=>`<label class="field"><span>${label}</span><textarea name="${name}" maxlength="${max}" rows="${rows}" required>${escape(value)}</textarea></label>`;

    function show(html){
      if(visible())root.innerHTML=html;
    }

    async function showList(){
      playing=null;
      editing=null;
      changePath();
      show(notice('Đang tải bài luyện…'));
      const {levels}=await call('scanList');
      if(!visible())return;
      if(!teacher&&!levels.length&&onEmpty){onEmpty();return;}
      show(`<section class="panel scan-intro">
        <p>Tìm từ hoặc câu trong bài đọc có nghĩa tương đương với gợi ý.</p>
        ${teacher?button('+ Tạo bài','new','primary'):''}
      </section>
      <div class="grid">${levels.map(level=>`<article class="panel scan-level-card">
        ${teacher?`<span class="tag ${level.published?'':'warn'}">${level.published?'Published':'Draft'}</span>`:''}
        <h3>${escape(level.title)}</h3><p>${escape(source(level))}</p><p>${escape(level.count)} mục tiêu</p>
        <div class="row">
          ${teacher?button('Preview','preview','primary',level.id)+button('Chỉnh sửa','edit','ghost',level.id):button('Play','play','primary',level.id)}
        </div>
      </article>`).join('')||'<div class="empty">Chưa có bài luyện được xuất bản.</div>'}</div>`);
    }

    function newLevel(){
      return {title:'',book:10,test:1,passage:1,pdfPage:null,text:'',targets:[newTarget()],hintLimit:5,published:false};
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
            ${choice('book','Bộ Boost Your Vocabulary',level.book,[10,11,12,13,14,15,16,17,18],n=>'Cambridge IELTS '+n)}
            ${choice('test','Test',level.test,level.book===18?[1]:[1,2,3,4])}
            ${choice('passage','Reading Passage',level.passage,[1,2,3])}
            ${field('pdfPage','Trang PDF (tùy chọn)',level.pdfPage,4,'type="number" min="1" max="1000"')}
          </div>
          ${textField('text','Nội dung đoạn đọc',level.text,25000,8)}
          <div class="scan-hint-setting">
            ${field('hintLimit','Lượt khoanh vùng mỗi ván',level.hintLimit??5,2,'type="number" min="0" max="12" step="1" required aria-describedby="scanHintHelp"')}
            <p id="scanHintHelp">Nhập 0 để tắt. Mỗi mục tiêu có thể dùng một lượt.</p>
          </div>
          <h3>Mục tiêu theo thứ tự hiển thị</h3>
          <p>Nhập gợi ý, rồi dán nguyên văn cụm từ hoặc câu đáp án từ đoạn đọc. Nếu đáp án lặp lại, nhập số lần xuất hiện cần chấp nhận.</p>
          ${level.targets.map((item,index)=>`<fieldset class="scan-target-editor" data-scan-target>
            <legend>Mục ${index+1}</legend>
            ${choice('kind','Loại gợi ý',item.kind,['synonym','paraphrase'],kind=>kind==='synonym'?'Synonym':'Paraphrase')}
            ${textField('clue','Gợi ý hiện cho học sinh',item.clue,400,2)}
            ${textField('quote','Đáp án nguyên văn',item.quote,800,2)}
            <div class="row scan-editor-tools">
              ${field('occurrence','Lần xuất hiện',item.occurrence,3,'type="number" min="1" max="100" required')}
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
            ${level.targets.length<12?button('+ Thêm mục tiêu','add'):''}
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
        occurrence:Number(item.querySelector('[name=occurrence]').value),
      }));
      return {title:input.get('title'),text:input.get('text'),book:Number(input.get('book')),test:Number(input.get('test')),
        passage:Number(input.get('passage')),pdfPage:input.get('pdfPage')?Number(input.get('pdfPage')):null,
        hintLimit:Number(input.get('hintLimit')),targets};
    }

    function hasChanges(form){
      const level=editing.saved;
      const values=editorValues(form);
      return Object.entries(values).some(([key,value])=>key==='targets'
        ? JSON.stringify(value)!==JSON.stringify(level.targets.map(({kind,clue,quote,occurrence})=>({kind,clue,quote,occurrence})))
        : value!==(level[key]??null));
    }

    function errorAtForm(message){
      const messageBox=root.querySelector('[data-scan-error]');
      if(messageBox){messageBox.textContent=message;return;}
      show(`<section class="panel">${notice(message)}${button('← Danh sách','list')}</section>`);
    }

    function readingMarkup(level,completed,hint){
      const sorted=[...completed].sort((a,b)=>a.start-b.start);
      function renderRange(start,end){
        let position=start,html='';
        for(const item of sorted){
          const from=Math.max(start,item.start),to=Math.min(end,item.end);
          if(from>=to)continue;
          html+=escape(level.text.slice(position,from))+`<mark class="scan-color-${item.index}">${escape(level.text.slice(from,to))}</mark>`;
          position=to;
        }
        return html+escape(level.text.slice(position,end));
      }
      return hint
        ?renderRange(0,hint.start)+`<span class="scan-hint-region" data-scan-hint-region>${renderRange(hint.start,hint.end)}</span>`+renderRange(hint.end,level.text.length)
        :renderRange(0,level.text.length);
    }

    function renderPlay(message='',tone=''){
      selection=null;
      const state=playing;
      const {level,completed}=state;
      const index=completed.length;
      const target=level.targets[index];
      show(`<section class="panel scan-play-head">
        <div><span class="tag">${state.preview?'Teacher Preview':'Scanning Zone'}</span><h2>${escape(level.title)}</h2><p>${escape(source(level))}</p></div>
        ${button('← Danh sách','list')}
      </section>
      <div class="scan-play-grid">
        <div class="panel scan-clue-panel">
          ${target?`<section class="scan-clue scan-color-${index}">
            <div class="row"><strong>Mục ${index+1} / ${level.targets.length}</strong><small>${target.kind==='synonym'?'Synonym':'Paraphrase'}</small></div>
            <h3>${escape(target.clue)}</h3>
            <p>Bôi đen đáp án trong bài. Trên màn hình cảm ứng, bấm xác nhận sau khi chọn.</p>
            <div class="row">
              <button type="button" class="tiny ghost" data-scan="confirm" disabled>Xác nhận vùng chọn</button>
              ${level.hintLimit?`<button type="button" class="tiny ghost scan-hint-control" data-scan="hint" ${state.hint||!state.remainingHints?'disabled':''}>${state.hint?'Đã khoanh vùng':'Khoanh vùng'} (${state.remainingHints})</button>`:''}
            </div>
          </section>`:`<section class="scan-finished"><h3>Đã scan xong!</h3><p>Bạn đã tìm đúng ${completed.length} / ${level.targets.length} mục.</p>${button('Chơi lại','replay','ghost',state.id)}</section>`}
          <p data-scan-status role="status" class="${tone}">${escape(message)}</p>
          ${completed.length?`<h3 class="scan-complete-title">Đã scan xong</h3><ol class="scan-completed">${completed.map(({index})=>`<li class="scan-color-${index}"><span aria-hidden="true">✓</span> ${escape(level.targets[index].clue)}</li>`).join('')}</ol>`:''}
        </div>
        <article class="panel scan-reading"><h3>Bài đọc</h3><div class="scan-passage scan-color-${index}" tabindex="0" data-scan-passage>${readingMarkup(level,completed,state.hint)}</div></article>
      </div>`);
    }

    async function open(id,mode){
      playing=null;
      editing=null;
      changePath(id);
      show(notice('Đang tải bài luyện…'));
      const {level,cursor,previewHints}=await call('scanOpen',{id});
      if(!visible())return;
      if(teacher&&mode!=='preview'){
        editing={id,level,saved:level};
        renderEditor();
      }else{
        playing={id,level,cursor,preview:teacher,completed:[],previewHints,remainingHints:level.hintLimit,hint:null};
        renderPlay();
      }
    }

    function readSelection(){
      const passage=root.querySelector('[data-scan-passage]');
      const selected=window.getSelection();
      if(!passage||!selected?.rangeCount||selected.isCollapsed||!playing?.level.targets[playing.completed.length])return null;
      const range=selected.getRangeAt(0);
      if(!passage.contains(range.startContainer)||!passage.contains(range.endContainer))return null;
      const before=range.cloneRange();
      before.selectNodeContents(passage);
      before.setEnd(range.startContainer,range.startOffset);
      const text=range.toString();
      const start=before.toString().length+text.length-text.trimStart().length;
      const end=before.toString().length+text.trimEnd().length;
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
      const state=playing;
      if(!area||!state||busy)return;
      const index=state.completed.length;
      const target=state.level.targets[index];
      if(!target)return;
      const status=root.querySelector('[data-scan-status]');
      const confirm=root.querySelector('[data-scan=confirm]');
      busy=true;
      confirm.disabled=true;
      try{
        const response=state.preview
          ? {correct:area.start===target.start&&area.end===target.end,start:target.start,end:target.end,index}
          : await call('scanAnswer',{id:state.id,cursor:state.cursor,...area});
        if(!visible()||state!==playing)return;
        window.getSelection()?.removeAllRanges();
        selection=null;
        if(!response.correct){
          status.className='scan-retry';
          status.textContent='Chưa khớp. Thử bôi đúng từ hoặc cụm từ tương đương.';
          return;
        }
        state.completed.push({start:response.start,end:response.end,index:response.index});
        state.cursor=response.cursor;
        state.hint=null;
        const restoreFocus=document.activeElement===confirm;
        renderPlay('Đúng rồi! Vùng vừa tìm được đã lưu màu.','scan-correct');
        if(restoreFocus)root.querySelector('[data-scan-passage]').focus({preventScroll:true});
      }catch(error){
        if(!visible())return;
        status.className='scan-retry';
        status.textContent=error.message;
        if(error.status===404||error.status===409){
          const playAgain=document.createElement('button');
          playAgain.type='button';playAgain.className='tiny ghost';
          playAgain.dataset.scan='list';playAgain.textContent='Về danh sách';
          status.after(playAgain);
        }else confirm.disabled=!selection;
      }finally{busy=false;}
    }

    async function showHint(control){
      const state=playing;
      if(!state||state.hint||!state.remainingHints)return;
      busy=true;
      control.disabled=true;
      const status=root.querySelector('[data-scan-status]');
      try{
        const response=state.preview
          ? {range:state.previewHints[state.completed.length],remaining:state.remainingHints-1}
          : await call('scanHint',{id:state.id,cursor:state.cursor});
        if(!visible()||state!==playing)return;
        state.hint=response.range;
        state.remainingHints=response.remaining;
        window.getSelection()?.removeAllRanges();
        renderPlay('Tìm đáp án trong đoạn đang được khoanh.','scan-hint-status');
        root.querySelector('[data-scan-hint-region]').scrollIntoView({block:'center'});
      }catch(error){
        if(!visible())return;
        status.className='scan-retry';
        status.textContent=error.message;
        control.disabled=false;
      }finally{busy=false;}
    }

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
    root.addEventListener('change',event=>{
      if(event.target.name!=='book'||!editing)return;
      const test=event.target.form.elements.test;
      const value=Number(test.value);
      const size=Number(event.target.value)===18?1:4;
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
      if(action==='confirm'){await answer(selection||readSelection());return;}
      if(action==='hint'){await showHint(control);return;}
      busy=true;
      try{
        switch(action){
          case 'list': await showList(); break;
          case 'new': editing={id:null,level:newLevel()}; renderEditor(); break;
          case 'edit': case 'play': case 'preview': case 'replay':
            if(editing?.id&&hasChanges(control.form)){errorAtForm('Lưu thay đổi trước khi chơi thử.');break;}
            await open(id,action==='replay'&&teacher?'preview':action);
            break;
          case 'publish': {
            if(hasChanges(control.form)){errorAtForm('Lưu thay đổi trước khi chuyển trạng thái.');break;}
            const {level}=await call('scanPublish',{id,revision:editing.level.revision,published:!editing.level.published});
            if(!visible())return;
            editing.level=level;
            editing.saved=level;
            renderEditor(level.published?'Đã publish. Học sinh có thể chơi bài này.':'Đã chuyển về Draft.');
            break;
          }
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

    void (levelId?open(levelId):showList()).catch(error=>{if(visible())errorAtForm(error.message);});
  }

  return {mount,unmount:()=>dispose()};
})();

