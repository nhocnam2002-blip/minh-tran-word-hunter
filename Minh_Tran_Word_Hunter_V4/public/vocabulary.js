'use strict';
window.WhVocabulary=(()=>{
  const modes={exam:'Word Hunter',scan:'Scanning Zone',studio:'Reading Studio',escape:'Escape Room',decision:'Critical Strike',battle:'Battlefield'};
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const readingSelector='[data-read-text],.read-passage,.read-question-panel p,.read-question-panel label,.read-review-choice,.read-group-content,.read-group-options,.read-review-item p,.read-review-group-content,.read-escape-card p,.read-review-explanation,.read-review-option-list span';
  const normalize=t=>String(t).trim().toLocaleLowerCase().replace(/\s+/g,' ');
  let owner=null,items=[],loaded=false,loading=null,call,who;
  function identity(){
    const user=who?.(),key=user?.role==='student'?user.email||user.sub||'student':null;
    if(key!==owner){owner=key;items=[];loaded=false;loading=null;}
    return key;
  }
  async function load(){
    const key=identity();if(!key)return [];
    if(loading)return loading;
    const promise=call('vocabList',{},true).then(r=>{if(identity()===key){items=r.items||[];loaded=true;}return items;}).finally(()=>{if(loading===promise)loading=null;});
    loading=promise;return promise;
  }
  const find=(mode,term)=>items.find(item=>item.mode===mode&&normalize(item.term)===normalize(term));
  async function save(record){
    const key=identity();if(!key)throw Error('Sign in as a student to save words.');
    const result=await call('vocabSave',record,true);
    if(identity()===key){items=items.filter(i=>i.key!==result.item.key);items.push(result.item);window.WhStarredReview?.changed();}
    return result.item;
  }
  async function remove(key){
    const user=identity();if(!user)return;
    await call('vocabRemove',{key},true);
    if(identity()===user){items=items.filter(i=>i.key!==key);window.WhStarredReview?.changed();}
  }
  function cards(mode){
    return items.filter(item=>item.mode===mode).sort((a,b)=>String(b.date).localeCompare(a.date)).map(item=>`<article class="study-card vocab-card"><div class="row"><strong>${esc(item.term)}</strong><span class="grow"></span><button type="button" class="tiny ghost" data-act="unstarvocab" data-id="${esc(item.key)}">★ Bỏ lưu</button></div>${item.meaning?`<p>${esc(item.meaning)}</p>`:''}${item.context?`<p class="vocab-context">${esc(item.context)}</p>`:''}${item.title?`<small>${esc(item.title)}</small>`:''}</article>`).join('');
  }
  function install(app,api,getUser){
    call=api;who=getUser;
    let root=null,selected=null,scheduled=false,lastRoot=null;
    const dismissed=new Set();
    const tipKey=()=> 'reasy-reading-tip-dismissed-'+(who()?.sub||owner);
    function tipHidden(){
      if(who()?.readingTipDismissed||dismissed.has(tipKey()))return true;
      try{return localStorage.getItem(tipKey())==='1';}catch{return false;}
    }
    function dismissTip(toolbar){
      const key=tipKey();
      dismissed.add(key);
      try{localStorage.setItem(key,'1');}catch{}
      toolbar.remove();
      void call('dismissReadingTip',{},true).catch(()=>{});
    }
    function activity(){
      const scan=app.querySelector('#scanningZone,#scanningRoom');
      if(scan?.querySelector('.scan-play-grid'))return {mode:'scan',root:scan,selector:'.scan-completed strong,.scan-flashcard strong'};
      const read=app.querySelector('#readingApp');
      if(read?.querySelector('.read-passage'))return {mode:location.pathname.startsWith('/reading-escape-room')?'escape':'studio',root:read,selector:readingSelector};
      const decision=app.querySelector('#decisionApp');
      if(decision?.querySelector('[data-decision-source]'))return {mode:'decision',root:decision,selector:'[data-decision-source]'};
      const decoder=app.querySelector('#decoderApp');
      if(decoder?.querySelector('.decoder-paragraph,.decoder-task-text,.decoder-sentence'))return {mode:'decoder',root:decoder,selector:'.decoder-paragraph,.decoder-task-text,.decoder-sentence'};
      const battle=app.querySelector('#battlefieldApp');
      if(battle?.querySelector('.battle-play'))return {mode:'battle',root:battle,selector:'.battle-play h2,.battle-play p,[data-battle-passage]'};
      return null;
    }
    const titleFor=active=>active.root.querySelector('.scan-play-head h2,.read-play-head h2,.read-review-heading h2,.battle-hero h2,.decision-source,h2')?.textContent.trim().slice(0,200)||modes[active.mode];
    function status(message){
      const el=root?.querySelector('[data-vocab-status]')||root?.querySelector('[data-reading-status]');if(el)el.textContent=message;
    }
    function directStar(node,active){
      if(node.querySelector('[data-vocab-direct]'))return;
      const term=node.querySelector('strong')?.textContent.trim();if(!term)return;
      const meaning=(node.querySelector('.scan-meaning')?.textContent||node.querySelector('summary span')?.textContent||'').replace(/^\s*·\s*/,'').trim();
      const button=document.createElement('button');button.type='button';button.className='tiny ghost vocab-direct';button.dataset.vocabDirect='';button.dataset.term=term;button.dataset.meaning=meaning;
      button.setAttribute('aria-label','Save '+term);button.textContent=find(active.mode,term)?'★':'☆';
      // Keep the button outside <summary> so tapping it never expands a flashcard.
      node.append(button);
    }
    function refresh(){
      scheduled=false;
      if(!identity())return;
      const active=activity();if(!active){root=null;selected=null;return;}
      root=active.root;
      if(lastRoot!==root){lastRoot=root;selected=null;if(!loaded)void load().then(syncStars).catch(()=>{});}
      const reading=active.mode==='studio'||active.mode==='escape';
      if(!root.querySelector('[data-vocab-toolbar]')&&!(reading&&tipHidden())){
        selected=null;
        const toolbar=document.createElement('div');toolbar.className='vocab-toolbar';toolbar.dataset.vocabToolbar='';
        toolbar.innerHTML=active.mode==='scan'?'<span>☆ Bấm sao cạnh từ đã tìm được để lưu vào Starred Zone.</span>':'<button type="button" class="ghost tiny" data-vocab-select>☆ Save selected word</button><small>Quét từ/cụm từ trong câu hỏi hoặc bài đọc rồi bấm sao.</small>';
        const message=document.createElement('span');message.dataset.vocabStatus='';message.setAttribute('role','status');toolbar.append(message);
        if(reading){
          const dismiss=document.createElement('button');
          dismiss.type='button';dismiss.className='ghost tiny vocab-dismiss';dismiss.textContent='×';
          dismiss.title='Ẩn vĩnh viễn hướng dẫn lưu từ';dismiss.setAttribute('aria-label',dismiss.title);
          dismiss.addEventListener('click',()=>dismissTip(toolbar));
          toolbar.append(dismiss);
        }
        root.prepend(toolbar);
      }
      if(active.mode==='scan')for(const node of root.querySelectorAll('.scan-completed li,.scan-flashcard'))directStar(node,active);
      syncStars();
    }
    function syncStars(){
      if(!root?.isConnected)return;
      const active=activity();if(!active)return;
      for(const b of root.querySelectorAll('[data-vocab-direct]')){
        const saved=!!find(active.mode,b.dataset.term);
        const text=saved?'★':'☆';if(b.textContent!==text)b.textContent=text;
        b.setAttribute('aria-pressed',String(saved));b.setAttribute('aria-label',(saved?'Remove ':'Save ')+b.dataset.term);
      }
    }
    function capture(){
      const active=activity(),s=window.getSelection();
      if(!active||active.mode==='scan'||!s?.rangeCount||s.isCollapsed)return;
      const range=s.getRangeAt(0),node=n=>(n.nodeType===1?n:n.parentElement)?.closest(active.selector);
      const a=node(range.startContainer),b=node(range.endContainer);
      if(!a||a!==b||!active.root.contains(a)){selected=null;return;}
      const term=s.toString().trim();
      if(!term||term.length>250){selected=null;return;}
      const full=a.textContent.trim(),at=full.indexOf(term);
      const context=at<0?full.slice(0,600):full.slice(Math.max(0,at-170),Math.min(full.length,at+term.length+170));
      selected={mode:active.mode,term,title:titleFor(active),root:active.root,context};
    }
    app.addEventListener('pointerdown',e=>{if(e.target.closest('[data-vocab-select]')){capture();e.preventDefault();}else if(!e.target.closest('[data-vocab-toolbar]'))selected=null;});
    document.addEventListener('selectionchange',capture);
    app.addEventListener('click',async e=>{
      const b=e.target.closest('[data-vocab-direct],[data-vocab-select]');if(!b)return;
      e.preventDefault();e.stopPropagation();
      const active=activity();if(!active||!identity()||b.disabled)return;
      const direct=b.hasAttribute('data-vocab-direct');
      if(!direct)capture();
      const record=direct?{mode:active.mode,term:b.dataset.term,meaning:b.dataset.meaning,title:titleFor(active)}:selected;
      if(!record||!direct&&record.root!==active.root){status('Hãy quét từ hoặc cụm từ trước.');return;}
      b.disabled=true;
      try{
        if(!loaded)await load();
        const existing=find(record.mode,record.term);
        if(direct&&existing){await remove(existing.key);status('Đã bỏ lưu '+record.term+'.');}
        else{const {root:unused,...payload}=record;await save(payload);status('★ Đã lưu '+record.term+'.');}
        if(!direct){selected=null;window.getSelection()?.removeAllRanges();b.closest('[data-reading-mark-menu]')?.remove();}
        syncStars();
      }catch(error){status(error.message);}
      finally{b.disabled=false;}
    });
    const observer=new MutationObserver(mutations=>{
      if(!mutations.some(m=>[...m.addedNodes,...m.removedNodes].some(n=>n.nodeType===1)))return;
      if(!scheduled){scheduled=true;queueMicrotask(refresh);}
    });
    observer.observe(app,{childList:true,subtree:true});
    refresh();
  }
  return {modes,install,load,remove,cards,readingSelector,items:()=>{identity();return items;},loaded:()=>{identity();return loaded;}};
})();
