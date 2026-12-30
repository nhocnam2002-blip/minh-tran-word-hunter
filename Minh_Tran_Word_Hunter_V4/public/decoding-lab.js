(function(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(action,label,id='',primary=false)=>`<button type="button" class="${primary?'primary':'ghost'}" data-decoder="${action}" data-key="${esc(id)}">${esc(label)}</button>`;
const passageLayout=text=>window.WhPassageLayout?.project?.(text,esc)??{
  text,render:(start,end)=>esc(text.slice(start,end)),plain:(start,end)=>text.slice(start,end)
};
const selectionText=range=>window.WhPassageLayout?.sourceSelectionText?.(range)??range.toString();
let dispose=()=>{};
function mount(root,{api,user,assignment,content,passage,attempt}={}){
  dispose();if(!root)return;let alive=true,busy=false,seq=0,catalog=null,tab='library',collection='all',query='',source=null,level='sentence',target=null,analysis=null,lesson=null,active=null,picked=null,translation='',history=[],marks=[],error='';
  const call=(action,data={})=>api(action,data,true);
  const rootOK=()=>alive&&root.isConnected;
  const display=(text)=>esc(text).replace(/^\s+|\s+$/g,'');
  const highlight=(text,start,end,ranges=[],render=(a,b)=>esc(text.slice(a,b)))=>{
    const relevant=ranges.filter(r=>r.start<end&&r.end>start);const edges=[...new Set([start,end,...relevant.flatMap(r=>[Math.max(start,r.start),Math.min(end,r.end)])])].sort((a,b)=>a-b);
    return edges.slice(0,-1).map((x,i)=>{const y=edges[i+1],r=relevant.find(r=>r.start<=x&&r.end>=y);return r?`<mark class="decoder-mark decoder-${esc(r.kind||'extra')}" title="${esc(r.label||'')}">${render(x,y)}</mark>`:render(x,y);}).join('');
  };
  const tabs=()=>`<div class="decoder-nav" aria-label="Decoding Lab">${[['library','Practice Library'],['knowledge','Knowledge Hub'],['history','My progress'],['marks','Bookmarks']].map(([id,label])=>`<button class="${tab===id&&!source&&!active&&!lesson?'primary':'ghost'}" data-decoder="tab" data-key="${id}">${label}</button>`).join('')}</div>`;
  const pill=(v)=>`<span class="decoder-pill">${esc(v)}</span>`;
  const card=(item)=>`<article class="decoder-card" data-search="${esc((item.title+' '+item.source+' '+item.id).toLowerCase())}" data-collection="${esc(item.collection)}">${pill(item.collection)}<h3>${esc(item.title)}</h3><small>${esc(item.source)}</small><p>${item.status==='ready'?`${item.sentenceCount} câu · ${item.paragraphCount} mục logic`:'Đang bổ sung phân tích'}</p>${item.status==='ready'?btn('passage','Mở bài',item.id,true):'<button disabled>Chưa có bài luyện</button>'}</article>`;
  function filters(){root.querySelectorAll('[data-search]').forEach(c=>c.hidden=!(collection==='all'||collection===c.dataset.collection)||!window.WhCoreUtils.matchesCatalog(c.dataset.search,query));}
  function landing(){
    const resume=catalog?.resume;
    if(tab==='library')return `<section class="panel decoder-panel"><h2>Giải mã câu và mạch bài đọc</h2><p>Hiểu cấu trúc, dịch theo ngữ cảnh và nhận diện liên kết ý. Chọn một bài từ kho Orange hoặc VOL.</p>${resume?btn('resume','Tiếp tục học', '',true):''}<div class="decoder-filter"><label>Collection <select data-decoder-filter="collection"><option value="all">Orange & VOL</option><option>Orange</option><option>VOL</option></select></label><label>Tìm bài <input type="search" data-decoder-filter="query" placeholder="Orange 17, VOL 7, chủ đề..." value="${esc(query)}"></label></div><p class="decoder-muted">${catalog.items.filter(i=>i.status==='ready').length}/${catalog.items.length} bài đã có học liệu phân tích.</p><div class="decoder-cards">${catalog.items.map(card).join('')}</div></section>`;
    if(tab==='knowledge'){const units=[...new Set(catalog.lessons.map(l=>l.unit))];return `<section class="panel decoder-panel"><h2>Knowledge Hub</h2><p>Học theo bài nhỏ, xem ví dụ Orange thực tế và luyện ngay.</p>${units.map(u=>`<h3>${esc(u)}</h3><div class="decoder-cards">${catalog.lessons.filter(x=>x.unit===u).map(l=>`<article class="decoder-card"><h3>${esc(l.title)}</h3><p>${esc(l.objective)}</p><small>${l.exampleCount} ví dụ · ${l.taskCount} bài tập</small>${btn('lesson','Học bài',l.id,true)}</article>`).join('')}</div>`).join('')}</section>`;}
    if(tab==='marks')return `<section class="panel decoder-panel"><h2>Bookmarks</h2>${marks.length?marks.map(m=>`<div class="decoder-line"><span>${esc(m.title)} · ${m.level==='passage'?'Đoạn':'Câu'}</span>${btn('openMark','Mở',m.target)}${btn('removeMark','Xóa',m.target)}</div>`).join(''):'<p>Chưa lưu câu hoặc đoạn nào.</p>'}</section>`;
    return `<section class="panel decoder-panel"><h2>My progress</h2><p>Độ chính xác chỉ tính lượt làm độc lập; bài dịch tự đối chiếu và lượt có hỗ trợ được ghi riêng.</p>${history.length?history.map(h=>`<div class="decoder-line"><div><strong>${esc(h.title)}</strong><p>${h.done??h.index??0}/${h.count||0} · ${h.correct||0} đúng độc lập · ${h.assisted||0} có hỗ trợ</p></div>${btn('attempt',h.completed?'Xem kết quả':'Tiếp tục',h.id)}</div>`).join(''):'<p>Chưa có lượt luyện.</p>'}</section>`;
  }
  function layers(txt,a,base=0,render){
    const end=base+txt.length, full=' '.repeat(base)+txt;
    const line=(title,ranges)=>`<div class="decoder-layer"><small>${esc(title)}</small><div class="decoder-sentence">${highlight(full,base,end,ranges,render)}</div></div>`;
    return line('Sentence backbone',a.backbone.map(r=>({...r,kind:r.role==='S'?'subject':'verb',label:r.role})))+
    `<div class="decoder-legend"><span class="decoder-subject">S · Chủ ngữ</span><span class="decoder-verb">V · Động từ</span></div><details><summary>Head word & chunks</summary>${line('Head', [{...a.head,kind:'head',label:'Head'}])}${line('Chunk',a.chunks.map(r=>({...r,kind:'extra',label:'Chunk'})))}</details>${a.clauses.length?`<details><summary>Mệnh đề và quan hệ</summary>${line(a.clauses.map(x=>x.role).join(' · '),a.clauses.map(r=>({...r,kind:'clause',label:r.role})))}</details>`:''}<details><summary>Bản dịch và giải thích</summary><p>${esc(a.translation)}</p><p>${esc(a.note)}</p></details>`;
  }
  function lessonView(){return `<section class="panel decoder-panel">${btn('back','← Knowledge Hub')}<h2>${esc(lesson.title)}</h2><p>${esc(lesson.objective)}</p>${[['Khái niệm',lesson.concept],['Nhận diện',lesson.recognition],['Chiến lược dịch',lesson.strategy],['Lỗi thường gặp',lesson.mistake]].map(([t,v])=>`<h3>${t}</h3><p>${esc(v)}</p>`).join('')}<h3>Ví dụ trực quan</h3>${lesson.examples.map(e=>`<article class="decoder-card"><small>${esc(e.source)}</small>${layers(e.text,e.annotation,e.annotation.range.start)}${btn('example','Mở trong bài đọc',e.testId+'|'+e.annotation.id)}</article>`).join('')}<h3>Ghi nhớ</h3><p>${esc(lesson.recap)}</p>${btn('startLesson','Luyện tập · '+lesson.taskCount+' câu',lesson.id,true)}</section>`;}
  function passageParagraph(p,ranges){
    if(level==='passage')return highlight(source.text,p.start,p.end,ranges,source.layout.render);
    const ss=source.sentences.filter(s=>s.available&&s.paragraphId===p.id);let cursor=p.start,out='';
    for(const s of ss){out+=source.layout.render(cursor,s.start);out+=`<span class="decoder-pick-sentence ${s.id===target?'decoder-selected-sentence':''}" role="button" tabindex="0" data-decoder="choose" data-key="${esc(s.id)}" aria-label="Phân tích câu">${source.layout.render(s.start,s.end)}</span>`;cursor=s.end;}
    return out+source.layout.render(cursor,p.end);
  }
  function readingParagraphs(item,ranges){
    const paragraphs=source.paragraphs;
    return paragraphs.map((paragraph,index)=>{
      const previous=paragraphs[index-1],next=paragraphs[index+1];
      const gapBefore=previous?source.text.slice(previous.end,paragraph.start):'';
      const gapAfter=next?source.text.slice(paragraph.end,next.start):'';
      const joinsPrevious=/^[ \t]+$/.test(gapBefore);
      const joinsNext=/^[ \t]+$/.test(gapAfter);
      const current=item&&item.start>=paragraph.start&&item.start<paragraph.end;
      const content=passageParagraph(paragraph,ranges);
      if(!joinsPrevious&&!joinsNext){
        return '<div class="decoder-paragraph'+(current?' decoder-current':'')+'" data-paragraph="'+esc(paragraph.id)+'">'+content+'</div>';
      }
      return (joinsPrevious?esc(gapBefore):'<div class="decoder-paragraph">')+
        '<span class="'+(current?'decoder-current':'')+'" data-paragraph="'+esc(paragraph.id)+'">'+
        content+'</span>'+(joinsNext?'':'</div>');
    }).join('');
  }
  function passageView(){
    const rows=level==='sentence'?source.sentences.filter(x=>x.available):source.paragraphs.filter(x=>source.discourse.some(d=>d.paragraphId===x.id));
    const item=rows.find(x=>x.id===target);const ranges=analysis?.items?.flatMap(d=>d.ranges.map(r=>({...r,kind:'clause',label:d.role})))||[];
    return `<section class="panel decoder-panel">${btn('back','← Practice Library')}<h2>${esc(source.title)}</h2><p>${esc(source.source)}</p><div class="decoder-nav">${btn('level','Level 1 · Sentence Decoder','sentence',level==='sentence')}${btn('level','Level 2 · Passage Decoder','passage',level==='passage')}${btn('startAll','Practice cả bài','',true)+ (level==='passage'?btn('analyzeAll','Sơ đồ toàn bài'):'')}</div><div class="decoder-split"><div class="decoder-reading"><h3>Bài đọc</h3>${readingParagraphs(item,ranges)}</div><div class="decoder-controls"><h3>Analysis Mode</h3><label>${level==='sentence'?'Chọn câu':'Chọn đoạn'}<select data-decoder-filter="target"><option value="">Chọn...</option>${rows.map((r,i)=>`<option value="${esc(r.id)}" ${r.id===target?'selected':''}>${level==='sentence'?'Câu':'Đoạn'} ${i+1} · ${esc(source.text.slice(r.start,r.end).slice(0,65))}</option>`).join('')}</select></label>${item?`<div class="decoder-nav">${btn('analyze','Xem phân tích','',true)}${btn('startTarget','Practice câu/đoạn này')}${btn('mark','☆ Bookmark')}</div><p class="decoder-sentence">${source.layout.render(item.start,item.end)}</p>`:''}${analysis?.annotation?layers(source.text.slice(analysis.annotation.range.start,analysis.annotation.range.end),analysis.annotation,analysis.annotation.range.start,source.layout.render):''}${analysis?.items?.map(d=>`<article class="decoder-card"><h3>${esc(d.role)}</h3><p>${esc(d.summary)}</p>${d.ranges.map(r=>`<p class="decoder-sentence">${source.layout.render(r.start,r.end)}</p>`).join('')}</article>`).join('')||''}</div></div></section>`;
  }
  function attemptView(){
    const a=active,p=a.progress;
    const progress=`<p class="decoder-muted">${p.done}/${a.total} đã làm · ${p.correct}/${p.unassisted} đúng độc lập · ${p.assisted} có hỗ trợ · ${p.selfChecked} tự đối chiếu</p>`;
    if(a.completed)return `<section class="panel decoder-panel"><h2>Hoàn thành bài luyện</h2><h3>${esc(a.title)}</h3>${progress}<p>Độ chính xác độc lập: ${p.accuracy===null?'Chưa có lượt độc lập':p.accuracy+'%'}</p><div class="decoder-cards">${Object.entries(p.skills||{}).map(([skill,m])=>`<div class="decoder-card"><h3>${esc(skill)}</h3><p>${m.correct}/${m.unassisted} đúng độc lập · ${m.assisted} hỗ trợ · ${m.selfChecked} tự đối chiếu</p></div>`).join('')}</div>${btn('back','Về Decoding Lab','',true)}</section>`;
    const t=a.task,layout=passageLayout(a.source.text),txt=layout.text,r=t.range,feedback=a.feedback;
    const ranges=[...(picked&&t.type==='span'?[{...picked,kind:'picked',label:'Đã chọn'}]:[]),...(a.hint?.range?[{...a.hint.range,kind:'clause',label:'Gợi ý'}]:[]),...(feedback?.expected||[]).filter(x=>x.range).map(x=>({...x.range,kind:'correct',label:'Đáp án tham khảo'}))];
    return `<section class="panel decoder-panel">${btn('back','← Về Lab')}<h2>${esc(a.title)}</h2>${progress}<progress max="${a.total}" value="${p.done}"></progress><p>${esc(a.source.source)} · Câu luyện ${a.index+1}/${a.total}</p><h3>${esc(t.prompt)}</h3><div class="decoder-task-text" data-decoder-tasktext>${highlight(txt,r.start,r.end,ranges,layout.render)}</div>${t.type==='span'&&!feedback?`<p class="decoder-muted">Bôi chọn trực tiếp trên câu. Hoặc chọn vị trí bắt đầu/kết thúc bằng bàn phím.</p><div class="decoder-filter"><label>Từ bắt đầu<select data-decoder-filter="start"><option value="">Chọn...</option>${wordOptions(txt.slice(r.start,r.end),r.start,'start')}</select></label><label>Từ kết thúc<select data-decoder-filter="end"><option value="">Chọn...</option>${wordOptions(txt.slice(r.start,r.end),r.start,'end')}</select></label></div><p data-decoder-picked>${picked?layout.render(picked.start,picked.end):'Chưa chọn'}</p>`:''}${t.type==='choice'?`<div class="decoder-options">${t.options.map(o=>`<label><input type="radio" name="decoder-option" value="${esc(o.id)}" ${picked===o.id?'checked':''} ${feedback?'disabled':''}> ${esc(o.label)}</label>`).join('')}</div>`:''}${t.type==='translate'?'<label>Bản dịch của em<textarea data-decoder-translation rows="5" '+(feedback?'readonly':'')+'>'+esc(feedback?.submitted||translation)+'</textarea></label>':''}${a.hint?`<div class="decoder-notice">${esc(a.hint.text)}</div>`:''}${feedback?`<div class="decoder-feedback"><strong>${feedback.selfCheck?'Tự đối chiếu':feedback.correct?'Chính xác':'Chưa chính xác'}</strong><p>${esc(feedback.explanation)}</p>${feedback.reference?`<p>${esc(feedback.reference)}</p>`:''}${feedback.expected?.map(x=>`<p>${esc(x.text)}</p>`).join('')||''}${feedback.assisted?'<small>Lượt này được ghi là có hỗ trợ/đã xem trước.</small>':''}</div><div class="decoder-nav">${btn('mutate','Thử lại','Retry')}${btn('mutate','Tiếp theo','Next',true)}</div>`:`<div class="decoder-nav">${btn('mutate','Kiểm tra','Submit',true)}${btn('mutate','Gợi ý','Hint')}${btn('mutate','Hiện đáp án','Reveal')}</div>`}</section>`;
  }
  function wordOptions(t,base,which){return [...t.matchAll(/\S+/g)].map((m,i)=>`<option value="${base+m.index+(which==='end'?m[0].length:0)}">${i+1}. ${esc(m[0])}</option>`).join('');}
  function render(){
    if(!rootOK())return;root.innerHTML=`<div class="decoder-root">${tabs()}${error?`<p class="decoder-notice" role="alert">${esc(error)}</p>`:''}${!catalog?'<div class="panel">Đang tải Decoding Lab…</div>':active?attemptView():lesson?lessonView():source?passageView():landing()}</div>`;
    if(root.querySelector('[data-decoder-filter=collection]'))root.querySelector('[data-decoder-filter=collection]').value=collection;
    filters();if(busy)root.querySelectorAll('[data-decoder]').forEach(b=>b.disabled=true);
  }
  function route(params={}){if(!rootOK())return;const q=new URLSearchParams(params);window.history.replaceState({},'','/decoding-lab'+(q.size?'?'+q:''));}
  async function openPassage(id,position,lev='sentence'){const data=await call('decoderPassage',{id});const layout=passageLayout(data.text);source={...data,text:layout.text,layout};lesson=active=null;tab='library';level=lev;target=position||null;analysis=null;route({passage:id});}
  async function openAttempt(id){active=await call('decoderAttempt',{id});picked=null;translation='';route({attempt:id});}
  async function start(id,targetId=null,lev='sentence'){active=await call('decoderStart',{id,level:lev,...(targetId?{target:targetId}:{})});picked=null;translation='';route({attempt:active.id});}
  async function work(fn){if(busy||!rootOK())return;const n=++seq;busy=true;error='';render();try{await fn();}catch(e){error=e.message||'Không tải được dữ liệu.';}finally{if(rootOK()&&n===seq){busy=false;render();}}}
  function captureSelection(){const el=root.querySelector('[data-decoder-tasktext]'),s=window.getSelection();if(!active||active.feedback||active.task.type!=='span'||!el||!s?.rangeCount||s.isCollapsed)return;const r=s.getRangeAt(0);if(!el.contains(r.startContainer)||!el.contains(r.endContainer))return;const pre=document.createRange();pre.selectNodeContents(el);pre.setEnd(r.startContainer,r.startOffset);const start=active.task.range.start+selectionText(pre).length,end=start+selectionText(r).length;if(end>start){picked={start,end};const p=root.querySelector('[data-decoder-picked]');if(p)p.textContent=passageLayout(active.source.text).plain(start,end);}}
  function onChange(e){const a=e.target.dataset.decoderFilter;if(a==='collection'){collection=e.target.value;filters();}if(a==='target'){target=e.target.value||null;analysis=null;const item=[...source.sentences,...source.paragraphs].find(x=>x.id===target);if(item)void call('decoderSavePosition',{id:source.id,level,target}).catch(()=>{});render();if(item){const p=source.paragraphs.find(x=>item.start>=x.start&&item.start<x.end);root.querySelector('[data-paragraph="'+p?.id+'"]')?.scrollIntoView({block:'nearest'});}}if(a==='start'||a==='end'){const s=root.querySelector('[data-decoder-filter=start]').value,n=root.querySelector('[data-decoder-filter=end]').value;if(s&&n&&+n>+s){picked={start:+s,end:+n};root.querySelector('[data-decoder-picked]').textContent=active.source.text.slice(+s,+n);}}if(e.target.name==='decoder-option')picked=e.target.value;}
  function onInput(e){if(e.target.dataset.decoderFilter==='query'){query=e.target.value;filters();}if(e.target.hasAttribute('data-decoder-translation'))translation=e.target.value;}
  function onClick(e){const b=e.target.closest('[data-decoder]');if(!b||!root.contains(b))return;const action=b.dataset.decoder,k=b.dataset.key;if(action==='choose'&&!window.getSelection()?.isCollapsed)return;captureSelection();void work(async()=>{
    if(action==='tab'){source=lesson=active=null;analysis=null;tab=k;route();if(k==='history')history=(await call('decoderHistory')).items;if(k==='marks')marks=(await call('decoderMarks')).items;}
    else if(action==='back'){if(active){active=null;if(source)route({passage:source.id});else route();}else{source=lesson=null;route();}catalog=await call('decoderCatalog');}
    else if(action==='passage')await openPassage(k);
    else if(action==='lesson'){lesson=(await call('decoderLesson',{id:k})).lesson;source=active=null;tab='knowledge';}
    else if(action==='example'){const [id,t]=k.split('|');await openPassage(id,t);}
    else if(action==='resume'){const r=catalog.resume;if(r.attemptId)await openAttempt(r.attemptId);else await openPassage(r.passageId,r.target,r.level);}
    else if(action==='attempt')await openAttempt(k);
    else if(action==='level'){const old=[...source.sentences,...source.paragraphs].find(x=>x.id===target);level=k;target=old?(k==='passage'?source.paragraphs.find(p=>old.start>=p.start&&old.start<p.end)?.id:source.sentences.find(s=>s.available&&s.start>=old.start&&s.start<old.end)?.id)||null:null;analysis=null;}
    else if(action==='choose'){target=k;analysis=await call('decoderAnalysis',{id:source.id,target,level});await call('decoderSavePosition',{id:source.id,level,target});}
    else if(action==='analyze'||action==='analyzeAll')analysis=await call('decoderAnalysis',{id:source.id,target:action==='analyzeAll'?null:target,level});
    else if(action==='mark'){await call('decoderMark',{id:source.id,target});error='Đã lưu bookmark.';}
    else if(action==='openMark'||action==='removeMark'){const m=marks.find(x=>x.target===k);if(action==='openMark')await openPassage(m.passageId,m.target,m.level);else {await call('decoderMark',{id:m.passageId,target:k,remove:true});marks=(await call('decoderMarks')).items;}}
    else if(action==='startLesson')await start(k);
    else if(action==='startAll'||action==='startTarget')await start(source.id,action==='startTarget'?target:null,level);
    else if(action==='mutate'){const payload={id:active.id,taskId:active.task.id,revision:active.revision};if(k==='Submit'){payload.answer=active.task.type==='translate'?translation:picked;if(!payload.answer)throw Error('Hãy nhập hoặc chọn đáp án trước.');}active=await call('decoder'+k,payload);if(k==='Next'||k==='Retry'){picked=null;translation='';}}
  });}
  const onKey=e=>{const el=e.target.closest('[data-decoder=choose]');if(el&&['Enter',' '].includes(e.key)){e.preventDefault();el.click();}};root.addEventListener('keydown',onKey);root.addEventListener('click',onClick);root.addEventListener('change',onChange);root.addEventListener('input',onInput);root.addEventListener('pointerup',captureSelection);root.addEventListener('keyup',captureSelection);
  dispose=()=>{alive=false;seq++;root.removeEventListener('keydown',onKey);root.removeEventListener('click',onClick);root.removeEventListener('change',onChange);root.removeEventListener('input',onInput);root.removeEventListener('pointerup',captureSelection);root.removeEventListener('keyup',captureSelection);};
  void work(async()=>{catalog=await call('decoderCatalog');if(!rootOK())return;if(attempt)await openAttempt(attempt);else if(assignment&&content){const result=await call('decoderStart',{id:content,classAssignmentId:assignment});active=result;route({attempt:active.id});}else if(passage)await openPassage(passage);});
}
window.WhDecoder={mount,unmount:()=>{const cleanup=dispose;dispose=()=>{};cleanup();}};
})();
