'use strict';

(() => {
  const folders = ['Word', 'Phrase', 'Sentence', 'Paragraph', 'Article'];
  const sections = ['Kiến thức', 'Game'];
  const symbols = [
    '<path d="M4 25 11 7l7 18M6 20h10"/><circle cx="23" cy="20" r="5"/><path d="M28 15v10"/>',
    '<path d="m13 12 5-5a6 6 0 0 1 8 9l-4 4m-3 0-5 5a6 6 0 0 1-8-9l4-4m1 9 10-10"/>',
    '<path d="M4 10h24M4 16h18M4 22h12"/><circle cx="21" cy="22" r="1"/>',
    '<path d="M25 6H13a6 6 0 0 0 0 12h2M15 6v20m6-20v20"/>',
    '<rect x="6" y="4" width="20" height="24" rx="3"/><path d="M11 10h10m-10 6h10m-10 5h6"/>',
    '<path d="M16 9Q10 5 3 7v17q7-2 13 2 6-4 13-2V7q-7-2-13 2v17"/>',
    '<path d="M11 8h10q5 0 6 5l2 10q0 6-7-1H10q-7 7-7 1l2-10q1-5 6-5ZM8 15h6m-3-3v6m9-2h.5m3-3h.5"/>'
  ];
  const icon = index => '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+symbols[index]+'</svg>';
  function cards(items,offset) {
    return '<div class="lab-grid">'+items.map((name,i)=>`
      <button type="button" class="lab-card" data-lab="${name}">
        <span class="lab-folder">${icon(offset+i)}</span>
        <span>${name}</span><span aria-hidden="true">→</span>
      </button>`).join('')+'</div>';
  }
  let dispose;
  function unmount(){dispose?.();dispose=null;}
  function mount(root){
    unmount();
    let folder = '', section = '';
    root.innerHTML = '<div class="read-library-tabs lab-tabs" role="group" aria-label="Decoding Lab">'+
      ['Learning Room','Practice Room'].map(name=>'<button type="button" data-lab="'+name+'">'+name+'</button>').join('')+
      '</div><div class="lab-body"></div>';
    const body=root.querySelector('.lab-body');
    function render(practice,focus){
      for(const tab of root.querySelectorAll('.lab-tabs button')){
        const active=(tab.dataset.lab==='Practice Room')===practice;
        tab.className=active?'primary':'ghost';
        tab.setAttribute('aria-pressed',String(active));
      }
      const empty='<p class="panel" role="status">Chưa có nội dung.</p>';
      const back=section?'Word':'Learning Room';
      const heading=folder?`<div class="lab-heading"><button type="button" class="ghost tiny" data-lab="back">← ${back}</button><h2 tabindex="-1">${section||folder}</h2></div>`:'';
      body.innerHTML=practice?empty:heading+(!folder?cards(folders,0):folder==='Word'&&!section?cards(sections,5):empty);
      if(focus)body.querySelector(focus)?.focus();
    }
    function navigate(e){
      const name=e.target.closest('[data-lab]')?.dataset.lab;
      if(!name)return;
      if(name==='back'){
        const previous=section||folder;
        if(section)section='';else folder='';
        render(false,'[data-lab="'+previous+'"]');
      }else if(folders.includes(name)||sections.includes(name)){
        if(folders.includes(name))folder=name;else section=name;
        render(false,'h2');
      }else{
        folder=section='';
        render(name==='Practice Room');
      }
    }
    root.addEventListener('click',navigate);
    dispose=()=>root.removeEventListener('click',navigate);
    render(false);
  }
  window.WhDecoderRooms={mount,unmount};
})();
