'use strict';
(() => {
  const {topics,records,brief}=window.WhFamilyLesson;
  const evidence=window.WhWordEvidence,vault=window.WhWordVault;
  const concepts=family=>`<span class="wc-index" aria-hidden="true">${(family?
    ['create','creation','creative','creatively']:['Noun','Verb','Adjective','Adverb']).map(s=>'<b>'+s+'</b>').join('')}</span>`;
  const title=family=>family?'Word Family':'Word Classification';
  const description=family=>family?'Tìm từ gốc, nhận ra tiền tố và hậu tố, rồi chọn dạng từ phù hợp với câu.':window.WhWordLesson.objective;
  function catalog(game){
    return `<div class="wc-lesson wf-choices">${[false,true].map(family=>{
      const id=family?'family':'classification';
      const label=game?(family?'Crack the Vault':'Steal the Evidence'):title(family);
      const meta=game?'GAME 0'+(family?2:1)+' · '+title(family).toUpperCase():'WORD · BÀI '+(family?'1.1.1':'1.0');
      const about=game?(family?'Ghép từ theo họ trong 5 phút. Càng vào sâu, các dạng từ càng khó nhận ra.':'Phân loại 200 từ trong ngữ cảnh của ba bài Passage 3, Orange 20. Mỗi lượt có 20 thẻ.'):description(family);
      return `<button type="button" data-word-open="${id}" class="wc-hero wf-choice ${family?'wf-gold':''}">
        <span class="wf-text"><small>${meta}</small><b>${label}</b><span>${about}</span>
        <strong>${game?'5 nhiệm vụ · Vào game':'Mở bài học'} →</strong></span>
        ${game?(family?vault.art:evidence.lamp):concepts(family)}</button>`;
    }).join('')}
    ${window.WhWordEscape.catalog(game)}
    ${game?'':`<button type="button" data-word-open="database" class="wc-hero wf-choice wf-mint">
      <span class="wf-text"><small>WORD · TRA CỨU</small><b>Classified Database</b>
        <span>${records.length} họ từ kèm nghĩa, ví dụ và phát âm. Lưu các họ từ cần ôn vào danh sách riêng.</span>
        <strong>Mở kho từ →</strong></span>
      <span class="wf-files" aria-hidden="true"><i></i><i></i><i></i></span>
    </button>`}</div>`;
  }
  function familyLesson(){
    return `<article class="wc-lesson">
      <header class="wc-hero wf-gold"><div><small>WORD · BÀI 1.1.1</small><h3>Word Family</h3><p>${brief}</p></div>${concepts(true)}</header>
      <div class="wf-shortcuts"><button type="button" class="tiny ghost" data-jump>Kho ${records.length} họ từ ↓</button><button class="tiny ghost" data-saved>Danh sách ôn</button></div>
      ${topics.map(({title,body},i)=>`<details class="wc-unit" ${i===0?'open':''}><summary>${title}</summary><div class="wc-copy">${body}</div></details>`).join('')}
      ${database()}</article>`;
  }
  function database(){
    return `<section class="wf-bank wc-unit" aria-label="Kho ${records.length} họ từ">
        <h3>Classified Database · Kho ${records.length} họ từ</h3>
        <p>Mỗi hồ sơ gồm các từ cùng họ và một câu ví dụ. Chọn từ để nghe phát âm.</p>
        <div class="wf-tools"><input type="search" placeholder="Tìm từ, nghĩa hoặc mã hồ sơ" aria-label="Tìm họ từ">
          <select aria-label="Lọc hồ sơ"><option value="all">Tất cả</option><option value="new">100 họ từ mới</option><option value="saved">Đã lưu</option><option value="known">Đã thuộc</option></select></div>
        <p data-note role="status"></p><div class="wf-results"></div>
      </section>`;
  }
  function bindBank(root,api){
    const bank=root.querySelector('.wf-bank');
    const search=bank.querySelector('input'),filter=bank.querySelector('select'),results=bank.querySelector('.wf-results');
    const note=bank.querySelector('[data-note]');
    const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
    const corpus=records.map(r=>normalize([r.id,...r.forms.flat()].join(' ')));
    let data,page=0,closed=false,busy=false;
    function render(){
      const term=normalize(search.value.trim());
      const list=records.filter((r,i)=>corpus[i].includes(term)&&(filter.value==='new'?Number(r.id)>200:filter.value==='all'||data?.marks[r.id]?.[filter.value]));
      const start=page*25;
      const pages=Math.ceil(list.length/25);
      results.innerHTML=`<div class="wf-count"><b>${list.length} hồ sơ</b>${pages>1?`<span>Trang ${page+1}/${pages}</span>`:''}</div>`+
        list.slice(start,start+25).map(r=>`<details class="wf-entry" data-entry="${r.id}">
          <summary><small>${r.id}</small> ${r.forms.map(f=>f[0]).filter((s,i,a)=>a.indexOf(s)===i).join(' · ')}
          <b>${data?.marks[r.id]?.known?'✓ Đã thuộc':data?.marks[r.id]?.saved?'★':''}</b></summary>
          ${vault.record(r.id,data?.marks||{},false)}</details>`).join('')+
        (pages>1?`<div class="wc-actions"><button class="ghost" data-page="-1" ${!page?'disabled':''}>← Trước</button>
          <button class="ghost" data-page="1" ${page===pages-1?'disabled':''}>Sau →</button></div>`:'');
    }
    function jump(){
      page=0;render();bank.scrollIntoView({block:'start'});search.focus({preventScroll:true});
    }
    async function save(change){
      if(busy)return;
      busy=true;
      try{
        const updated=await api('decoderVault',change?{op:'mark',revision:data.revision,...change}:{op:'list'},true);
        if(closed)return;
        data=updated;
        const opened=Array.from(bank.querySelectorAll('details[open]')).map(el=>el.dataset.entry);
        note.textContent=change?'Đã cập nhật hồ sơ.':'';
        if(change&&['saved','known'].includes(filter.value))page=0;
        render();
        for(const el of bank.querySelectorAll('details'))if(opened.includes(el.dataset.entry))el.open=true;
      }catch(error){
        if(closed)return;
        data=null;note.textContent=error.message+' ';
        const retry=document.createElement('button');
        retry.className='ghost tiny';retry.textContent='Tải lại';retry.onclick=()=>save();note.append(retry);
      }finally{busy=false;}
    }
    function onClick(e){
      const button=e.target.closest('button');if(!button)return;
      const d=button.dataset;
      if('jump' in d||'saved' in d){filter.value='saved' in d?'saved':'all';search.value='';jump();}
      if(d.page){page+=Number(d.page);render();bank.scrollIntoView({block:'start'});}
      if(d.say)vault.speak(d.say,note);
      if(d.mark&&data)save({ids:[d.id],field:d.mark,value:!data.marks[d.id]?.[d.mark]});
    }
    search.oninput=filter.onchange=()=>{page=0;render();};
    root.addEventListener('click',onClick);
    render();save();
    return ()=>{closed=true;root.removeEventListener('click',onClick);vault.stopVoice();};
  }
  let dispose;
  function unmount(){dispose?.();dispose=null;}
  function mount(root,{section,api,openPhrase}){
    unmount();
    const game=section==='Game';
    let clean,active;
    function choose(id){
      clean?.();clean=null;
      if(!id){
        root.innerHTML=catalog(game);
        if(active)root.querySelector('[data-word-open="'+active+'"]').focus();
        active=null;return;
      }
      active=id;
      root.innerHTML=`<button class="ghost tiny wf-back" data-word-back>← ${game?'Danh sách game':'Danh sách bài học'}</button><div class="wf-body"></div>`;
      const content=root.querySelector('.wf-body');
      if(id==='confused'){
        clean=window.WhWordEscape.mount(content,{game,api,openPhrase});
      }else if(id==='classification'){
        evidence.mount(content,{section,api});clean=evidence.unmount;
      }else if(game){
        clean=vault.mount(content,api);
      }else{
        content.innerHTML=id==='database'?database():familyLesson();clean=bindBank(content,api);
      }
      root.querySelector('.wf-back').focus({preventScroll:true});
      if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});
    }
    function click(e){
      const b=e.target.closest('[data-word-open],[data-word-back]');
      if(b)choose(b.dataset.wordOpen);
    }
    root.addEventListener('click',click);choose();
    dispose=()=>{clean?.();root.removeEventListener('click',click);};
  }
  window.WhWordHub={mount,unmount};
})();
