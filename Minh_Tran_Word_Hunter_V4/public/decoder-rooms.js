'use strict';

(() => {
  const folders = ['Word', 'Phrase', 'Sentence', 'Paragraph', 'Article'];
  const sections = ['Knowledge', 'Game'];
  const symbols = [
    '<path d="M4 25 11 7l7 18M6 20h10"/><circle cx="23" cy="20" r="5"/><path d="M28 15v10"/>',
    '<path d="m13 12 5-5a6 6 0 0 1 8 9l-4 4m-3 0-5 5a6 6 0 0 1-8-9l4-4m1 9 10-10"/>',
    '<path d="M4 10h24M4 16h18M4 22h12"/><circle cx="21" cy="22" r="1"/>',
    '<path d="M25 6H13a6 6 0 0 0 0 12h2M15 6v20m6-20v20"/>',
    '<rect x="6" y="4" width="20" height="24" rx="3"/><path d="M11 10h10m-10 6h10m-10 5h6"/>',
  ];
  const icon = index => '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+symbols[index]+'</svg>';
  function cards() {
    return '<div class="lab-grid">'+folders.map((name,i)=>`
      <button type="button" class="lab-card" data-lab="${name}">
        <span class="lab-folder">${icon(i)}</span>
        <span>${name}</span><span aria-hidden="true">→</span>
      </button>`).join('')+'</div>';
  }
  let dispose;
  function unmount(){dispose?.();dispose=null;}
  function mount(root,{api,user}={}){
    unmount();
    let folder = '', section = '';
    root.innerHTML = '<div class="read-library-tabs lab-tabs" role="group" aria-label="Decoding Lab">'+
      ['Learning Room','Practice Room'].map(name=>'<button type="button" data-lab="'+name+'">'+name+'</button>').join('')+
      '</div><div class="lab-body"></div>';
    const body=root.querySelector('.lab-body');
    let disposePhrase,revision=0;
    function render(practice,focus){
      disposePhrase?.();disposePhrase=null;
      window.WhWordHub.unmount();
      for(const tab of root.querySelectorAll('.lab-tabs button')){
        const active=(tab.dataset.lab==='Practice Room')===practice;
        tab.className=active?'primary':'ghost';
        tab.setAttribute('aria-pressed',String(active));
      }
      const empty='<p class="panel" role="status">Chưa có nội dung.</p>';
      const buttons=['Word','Phrase'].includes(folder) ? '<div class="lab-sections" role="group" aria-label="'+folder+'">'+
        sections.map(name=>`<button type="button" class="tiny ${section===name?'primary':'ghost'}" data-lab="${name}" aria-pressed="${section===name}">${name}</button>`).join('')+'</div>' : '';
      const heading=`<div class="lab-heading"><button type="button" class="ghost tiny" data-lab="back">← Learning Room</button><div class="lab-title"><h2 tabindex="-1">${folder}</h2>${buttons}</div></div>`;
      const content=section?`<section aria-label="${section}" data-section="${section}">${empty}</section>`:empty;
      body.innerHTML=practice?empty:folder?heading+(folder==='Phrase'?'<section aria-label="Phrase"></section>':content):cards();
      const turn=++revision;
      const target=body.querySelector('section');
      if(section==='Knowledge'&&user&&window.WhKnowledgeEditor){
        target.innerHTML='<p role="status">Đang tải bài học…</p>';
        window.WhKnowledgeEditor.load('lab-'+folder.toLowerCase(),api,user).then(edition=>{
          if(turn===revision)show(edition);
        });
      }else show();
      if(focus)body.querySelector(focus)?.focus();
    }
    function show(edition){
      if(folder==='Word'&&section)window.WhWordHub.mount(body.querySelector('[data-section]'),{section,api,edition,openPhrase:()=>{
        folder='Phrase';section='';render(false,'h2');
      }});
      if(folder==='Phrase'){
        const target=body.querySelector('section');
        disposePhrase=section?window.WhPhrase.mount(target,{section,api,edition,openSentence:()=>{
          folder='Sentence';section='';render(false,'h2');
        }}):window.WhWordEscape.phrase(target,api);
      }
    }
    function navigate(e){
      const name=e.target.closest('[data-lab]')?.dataset.lab;
      if(!name)return;
      if(name==='back'){
        const previous=folder;
        folder=section='';
        render(false,'[data-lab="'+previous+'"]');
      }else if(folders.includes(name)){
        folder=name;
        section=['Word','Phrase'].includes(folder)?sections[0]:'';
        render(false,section?'[aria-pressed=true]':'h2');
      }else if(sections.includes(name)){
        section=name;
        render(false,'[aria-pressed=true]');
      }else{
        folder=section='';
        render(name==='Practice Room');
      }
    }
    root.addEventListener('click',navigate);
    dispose=()=>{revision++;disposePhrase?.();window.WhWordHub.unmount();root.removeEventListener('click',navigate);};
    render(false);
  }
  window.WhDecoderRooms={mount,unmount};
})();
