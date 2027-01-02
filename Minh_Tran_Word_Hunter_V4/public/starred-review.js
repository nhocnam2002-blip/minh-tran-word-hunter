'use strict';
window.WhStarredReview=(()=>{
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const modes={exam:'Word Hunter',scan:'Scanning Zone',studio:'Reading Studio',escape:'Escape Room',decision:'Critical Strike',battle:'Battlefield',decoder:'Decoding Lab'};
  const id=x=>x.kind+':'+x.key;
  const instructions={synonym:'Tìm từ đồng nghĩa',antonym:'Tìm từ trái nghĩa',paraphrase:'Tìm câu tương đương',
    evidence:'Xác định từ loại của từ này trong ngữ cảnh bên dưới',
    spot:'Chọn vị trí danh từ trung tâm của cả cụm',unmask:'Chọn bản dịch đúng của cụm danh từ',
    vault:'Chọn tất cả các từ cùng họ với từ này',escape:'Chọn đáp án phù hợp với bản tin'};
  function decoderCard(item,control){
    const q=item.question;
    return `<article class="study-card lab-saved" lang="vi">
      <div class="row"><span class="tag">${esc(item.title)}</span><span class="grow"></span>${control}</div>
      <details data-star-key="${esc(item.key)}">
        <summary><strong lang="en">${esc(q.prompt)}</strong></summary>
        <p>${esc(instructions[q.type])}</p>
        ${q.context?'<p lang="en">'+esc(q.context)+'</p>':''}
        <p lang="en"><strong>${esc(q.options.filter(o=>o.correct).map(o=>o.text).join(' · '))}</strong></p>
        ${q.vi?'<p>'+esc(q.vi)+'</p>':''}<p>${esc(q.explanation)}</p>
      </details></article>`;
  }
  const labelDate=ts=>new Date(ts).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'});
  let app,api,who,owner=null,items=[],loaded=false,pending=null,dirty=true,lastFetch=0,offset=0,error='';
  let chosen=[],mistakes=0,answerFeedback='';
  let queue=null,current=null,revealed=false,rating=false,cardLoading=false,completed=0,total=0,selection='all',generation=0,revision=0;
  const now=()=>Date.now()+offset;
  const due=()=>items.filter(x=>x.dueAt<=now()).sort((a,b)=>a.dueAt-b.dueAt||id(a).localeCompare(id(b)));
  const matching=()=>due().filter(x=>selection==='all'||x.mode===selection);
  const panel=()=>app?.querySelector('[data-starred-review]');
  function resetSession(){generation++;queue=null;current=null;revealed=false;rating=false;cardLoading=false;completed=0;total=0;}
  function identity(){
    const user=who?.(),key=user?.role==='student'?user.email||user.sub:null;
    if(key!==owner){revision++;owner=key;items=[];loaded=false;pending=null;dirty=true;lastFetch=0;offset=0;error='';selection='all';resetSession();}
    return key;
  }
  function badge(){
    if(!identity())return;
    const button=app.querySelector('.nav [data-act="studentstars"]');if(!button)return;
    const count=due().length,old=button.querySelector('.srs-nav-count');
    if(!loaded||!count){old?.remove();button.setAttribute('aria-label','Starred Zone');return;}
    if(old){if(old.textContent!==String(count))old.textContent=String(count);}
    else{const el=document.createElement('span');el.className='srs-nav-count';el.textContent=count;button.append(el);}
    button.setAttribute('aria-label','Starred Zone, '+count+' mục đến hạn ôn');
  }
  function render(){
    const p=panel();if(!p)return;
    if(!identity())return;
    const all=due(),upcoming=items.filter(x=>x.dueAt>now()).sort((a,b)=>a.dueAt-b.dueAt)[0];
    const summary='<div class="srs-summary"><div><h2>Spaced Repetition</h2><p>Ôn lại trước khi quên, theo lịch riêng của em.</p></div><div class="srs-total"><strong>'+all.length+'</strong><span>Đến hạn ôn</span></div></div>';
    const problem=error?'<p class="srs-status" role="alert">'+esc(error)+' <button type="button" class="tiny ghost" data-srs="refresh">Thử lại</button></p>':'';
    if(!loaded){p.innerHTML=summary+problem+(error?'':'<p role="status">Đang tải lịch ôn…</p>');return;}
    if(queue){
      let body='';
      if(cardLoading)body='<p role="status">Đang tải thẻ…</p>';
      else if(current){
        const q=current.item.question,term=q?q.prompt:current.item.term;
        const questionType=q?(instructions[q.type]||'Nhớ đáp án'):'Nhớ nghĩa của từ/cụm từ';
        const options=q&&Array.isArray(q.options)?q.options:[];
        const context=q?q.context:current.item.context;
        const answer=q?options.filter(o=>o.correct).map(o=>o.text).join(' · '):current.item.meaning;
        const meaning=q?(q.vi||q.study?.translation||''):'';
        body='<article class="srs-card'+(current.item.mode==='decoder'?' lab-review':'')+'"><span class="tag">'+esc(modes[current.meta.mode]||'Starred Zone')+'</span><p class="srs-instruction">'+esc(questionType)+'</p><h3 lang="en">'+esc(term)+'</h3>'+(context?'<p class="srs-context" lang="en">'+esc(context)+'</p>':'')+
          (options.length?'<div class="srs-options">'+options.map((o,i)=>'<button type="button" class="ghost '+(chosen.includes(i)?'srs-selected':'')+'" data-srs="choose" data-choice="'+i+'" aria-pressed="'+chosen.includes(i)+'" '+(revealed?'disabled':'')+'>'+esc(o.text)+(revealed&&o.correct?' ✓':'')+'</button>').join('')+'</div>':'')+
          (answerFeedback?'<p role="status" class="srs-feedback">'+esc(answerFeedback)+'</p>':'')+
          (revealed?'<div class="srs-answer"><strong>Đáp án / nghĩa</strong><p>'+esc(answer||'Chưa có nghĩa được lưu. Dựa vào ngữ cảnh để tự kiểm tra.')+'</p>'+(meaning?'<p>'+esc(meaning)+'</p>':'')+(q?.explanation?'<p>'+esc(q.explanation)+'</p>':'')+'</div>'+(options.length?'<button type="button" class="ghost" data-srs="retry">Tự làm lại câu này</button>':'')+'<p>Em nhớ tốt tới mức nào?</p><div class="srs-ratings">'+[['again','Quên','Ôn lại sau 10 phút'],['hard','Khó','Ôn sớm hơn'],['good','Nhớ','Theo lịch'],['easy','Rất dễ','Giãn lịch hơn']].map(([key,name,desc])=>'<button type="button" class="srs-rating srs-'+key+'" data-srs="rate" data-rating="'+key+'" '+(rating?'disabled':'')+'><strong>'+name+'</strong><small>'+desc+'</small></button>').join('')+'</div>':(options.length?'<button type="button" class="primary" data-srs="check" '+(!chosen.length?'disabled':'')+'>Kiểm tra đáp án</button> ':'')+'<button type="button" class="ghost" data-srs="reveal">Hiện đáp án</button>')+'</article>';
      }else if(!queue.length&&!error)body='<div class="srs-finished"><h3>Hoàn thành phiên ôn!</h3><p>Đã ôn '+completed+' mục. Lịch ôn tiếp theo đã được lưu.</p><button type="button" class="primary" data-srs="stop">Về Starred Zone</button></div>';
      else body='<button type="button" class="ghost" data-srs="next">Thử tải lại thẻ</button>';
      p.innerHTML=summary+'<div class="srs-session"><span role="status">Đã ôn '+completed+'/'+total+'</span><button type="button" class="tiny ghost" data-srs="stop" '+(rating?'disabled':'')+'>Kết thúc phiên</button></div><progress max="'+Math.max(1,total)+'" value="'+completed+'" aria-label="Tiến độ phiên ôn"></progress>'+problem+body;
      return;
    }
    const options=Object.entries(modes).filter(([mode])=>items.some(x=>x.mode===mode));
    if(selection!=='all'&&!options.some(([mode])=>mode===selection))selection='all';
    p.innerHTML=summary+problem+'<div class="srs-start"><label class="field"><span>Chọn chế độ ôn</span><select data-srs-mode><option value="all">Tất cả ('+all.length+')</option>'+options.map(([mode,label])=>'<option value="'+mode+'" '+(selection===mode?'selected':'')+'>'+esc(label)+' ('+all.filter(x=>x.mode===mode).length+')</option>').join('')+'</select></label><button type="button" class="primary" data-srs="start" '+(matching().length?'':'disabled')+'>Ôn ngay ('+matching().length+')</button></div>'+
      '<p class="srs-status" role="status">'+(all.length?'Các mục mới lưu và đến hạn sẽ được ưu tiên.':items.length?'Em đã ôn hết các mục đến hạn.':'Hãy đánh sao từ hoặc câu hỏi để bắt đầu ôn tập.')+(upcoming?' · Lịch gần nhất: '+esc(labelDate(upcoming.dueAt)):'')+'</p>';
  }
  async function sync(force=false){
    const key=identity();if(!key||document.hidden)return;
    if(pending)return pending;
    if(!force&&!dirty&&Date.now()-lastFetch<60000){badge();if(!queue)render();return;}
    dirty=false;
    const stamp=revision;
    const work=api('starredReviewList',{},true).then(result=>{
      if(identity()!==key||stamp!==revision)return;
      items=result.items||[];offset=Number(result.serverNow)-Date.now()||0;loaded=true;lastFetch=Date.now();error='';
      badge();if(!queue)render();
    }).catch(err=>{if(identity()===key){error=err.message||'Không tải được lịch ôn.';dirty=true;if(!queue)render();}}).finally(()=>{
      if(pending===work)pending=null;
    });
    pending=work;return work;
  }
  function changed(){dirty=true;if(!identity())return;if(pending){void pending.then(()=>sync(true));}else void sync(true);}
  async function next(){
    if(!queue||cardLoading)return;
    const key=identity(),version=generation;current=null;revealed=false;chosen=[];mistakes=0;answerFeedback='';error='';
    while(queue.length){
      const meta=queue[0];cardLoading=true;render();
      try{
        const result=await api('starredReviewCard',{kind:meta.kind,key:meta.key},true);
        if(identity()!==key||generation!==version)return;
        current={meta,item:result.item};cardLoading=false;render();return;
      }catch(err){
        if(identity()!==key||generation!==version)return;
        cardLoading=false;
        if(err.status===404){items=items.filter(x=>id(x)!==id(meta));queue.shift();total--;badge();continue;}
        error=err.message||'Không tải được thẻ.';render();return;
      }
    }
    render();
  }
  async function rate(value){
    if(!current||!revealed||rating)return;
    const key=identity(),version=generation,meta=current.meta;rating=true;error='';render();
    try{
      const result=await api('starredReviewRate',{kind:meta.kind,key:meta.key,version:meta.version,rating:value},true);
      if(identity()!==key)return;
      if(generation!==version){changed();return;}
      revision++;
      items=items.map(x=>id(x)===id(meta)?{...x,...result}:x);offset=Number(result.serverNow)-Date.now()||offset;
      queue.shift();completed++;rating=false;badge();await next();
    }catch(err){
      if(identity()!==key||generation!==version)return;
      rating=false;
      if(err.status===409||err.status===404){resetSession();await sync(true);error='Thẻ đã thay đổi ở thiết bị khác. Hãy bắt đầu lại với lịch mới.';render();}
      else{error=err.message||'Chưa lưu được kết quả.';render();}
    }
  }
  function mount(){
    if(!identity())return;
    if(!panel()&&queue)resetSession();
    badge();render();void sync();
  }
  function install(root,call,getUser){
    app=root;api=call;who=getUser;
    root.addEventListener('change',event=>{
      if(event.target.matches('[data-srs-mode]')){selection=event.target.value;render();}
    });
    root.addEventListener('click',event=>{
      const button=event.target.closest('[data-srs]');if(!button||!panel()?.contains(button)||button.disabled)return;
      if(button.dataset.srs==='refresh'){void sync(true);return;}
      if(button.dataset.srs==='start'){
        resetSession();queue=matching().slice();total=queue.length;void next();
      }else if(button.dataset.srs==='choose'&&!revealed){
        const index=Number(button.dataset.choice),options=current?.item.question?.options||[];
        if(!options[index])return;
        const multi=options.filter(o=>o.correct).length>1;
        chosen=multi?(chosen.includes(index)?chosen.filter(i=>i!==index):[...chosen,index]):[index];
        answerFeedback='';render();
      }else if(button.dataset.srs==='check'&&!revealed){
        const options=current?.item.question?.options||[];
        if(!chosen.length||!options.length)return;
        const correct=options.every((o,i)=>Boolean(o.correct)===chosen.includes(i));
        if(correct){revealed=true;answerFeedback=mistakes?'Đúng rồi! Em đã tự làm lại được câu này.':'Chính xác!';}
        else{mistakes++;chosen=[];answerFeedback='Chưa đúng. Em thử chọn lại nhé, đáp án vẫn đang được giữ kín.';}
        render();
      }else if(button.dataset.srs==='reveal'){revealed=true;render();panel()?.querySelector('[data-srs="rate"]')?.focus();}
      else if(button.dataset.srs==='retry'&&!rating){revealed=false;chosen=[];answerFeedback='';render();}
      else if(button.dataset.srs==='rate')void rate(button.dataset.rating);
      else if(button.dataset.srs==='next')void next();
      else if(button.dataset.srs==='stop'){resetSession();render();void sync(true);}
    });
    setInterval(()=>{if(identity()&&app.querySelector('.nav [data-act="studentstars"]')){badge();if(!queue)void sync();}},60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&identity()&&app.querySelector('.nav [data-act="studentstars"]')){badge();if(!queue)void sync(true);}});
  }
  return {install,mount,changed,decoderCard};
})();
