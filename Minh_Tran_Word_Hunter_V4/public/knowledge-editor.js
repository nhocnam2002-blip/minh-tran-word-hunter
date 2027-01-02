'use strict';

window.WhKnowledgeEditor=(()=>{
  const {escape:esc,render,element}=window.WhKnowledgeFormat;
  function encode(root){
    function convert(node){
      if(node.nodeType===3)return node.data;
      if(node.nodeType!==1)return '';
      const tag=node.localName;
      let kind=({b:'strong',i:'em',strike:'s'})[tag]||tag;
      const styled=tag+'.'+[...node.classList].join('.');
      if(element(styled))kind=styled;
      if(tag==='a')kind='link:'+node.getAttribute('href');
      if(tag==='button')kind='pair:'+node.dataset.ref;
      const children=[...node.childNodes].map(convert);
      if(!element(kind))return ['span',...children];
      return [kind,...children];
    }
    return [...root.childNodes].map(convert);
  }
  function unpack(content){
    if(!content||content.forms)return content;
    const box=document.createElement('div');
    const html=render(content.body);
    box.innerHTML=html;
    const cells=box.querySelectorAll('th,td,p,li,summary');
    const text=cells.length?[...cells].map(el=>el.textContent).join(' '):box.textContent;
    return {title:content.title,description:content.description,html,text,
      count:box.querySelectorAll('tbody tr, .knowledge-drill, .knowledge-example').length};
  }
  async function load(scope,api,user){
    if(!user||!api)return;
    const admin=user.role==='admin';
    const rows=new Map();
    const add=entry=>rows.set(entry.key,{revision:entry.revision,value:unpack(entry.content)});
    try{
      const {entries}=await api('knowledgeEdits',{scope,op:'list'},true);
      entries.forEach(add);
    }catch{
      return {unavailable:true,get:()=>null};
    }
    const get=key=>rows.get(key)?.value;
    const edit=(key,base,refresh)=>{
      if(!admin)return;
      const revision=rows.get(key)?.revision??null;
      editor(get(key)||base,base,async content=>{
        const result=await api('knowledgeEdits',{scope,key,op:content?'save':'restore',revision,content},true);
        add(result.entry);
      },refresh,!!get(key));
    };
    return {admin,get,edit};
  }
  const unavailable='<p class="ke-error" role="alert">Không tải được bản cập nhật. Đang hiển thị bài gốc. Hãy mở lại để thử lại.</p>';
  function editor(value,base,commit,refresh,changed){
    const record=!!base.forms;
    const title=record?'Hồ sơ '+base.id:value.title;
    const dialog=document.createElement('dialog');
    dialog.className='ke-dialog';
    dialog.setAttribute('aria-labelledby','ke-heading');
    const tool=(command,label,tip)=>`<button type="button" class="ghost tiny" data-command="${command}" title="${tip}" aria-label="${tip}">${label}</button>`;
    const field=(id,label,text,max)=>`<label class="field"><span>${label}</span><input id="${id}" maxlength="${max}" value="${esc(text)}"></label>`;
    const table=record?`<table><thead><tr><th>Từ</th><th>Từ loại</th><th>Nghĩa</th></tr></thead><tbody>${value.forms.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table>`:'';
    dialog.innerHTML=`<header><div><small>ADMIN · KNOWLEDGE</small><h2 id="ke-heading">Chỉnh sửa lý thuyết</h2></div>
      <button type="button" class="ghost tiny" data-ke="preview">Xem trước</button></header>
      <div class="ke-scroll">
        <div class="ke-fields">
          ${record?'<h3>'+esc(title)+'</h3>':field('ke-title','Tiêu đề',title,300)}
          ${record?field('ke-example','Câu ví dụ',value.example,3000):
            Object.hasOwn(base,'description')?`<label class="field"><span>Giới thiệu</span><textarea id="ke-description" maxlength="5000">${esc(value.description)}</textarea></label>`:''}
          <div class="ke-tools" role="group" aria-label="Định dạng">
            ${record?'':tool('bold','<b>B</b>','In đậm')+tool('italic','<i>I</i>','In nghiêng')+tool('underline','<u>U</u>','Gạch chân')+tool('insertUnorderedList','• Danh sách','Danh sách')+tool('removeFormat','Xóa định dạng','Xóa định dạng')}
            ${tool('add','+ Dòng','Thêm dòng trong bảng')+tool('remove','− Dòng','Xóa dòng trong bảng')}
          </div>
          <div class="wc-lesson"><div class="ke-body wc-copy" role="textbox" aria-label="Nội dung bài học" aria-multiline="true" contenteditable="true" spellcheck="false">${record?table:value.html}</div></div>
        </div>
        <section class="ke-preview wc-lesson" hidden></section>
      </div>
      <footer><p role="status">Khi lưu, người có quyền xem sẽ thấy bản mới khi mở lại bài. Đáp án game giữ nguyên.</p>
        <div>${changed?'<button type="button" class="ghost tiny" data-ke="restore">Khôi phục bản gốc</button>':''}
          <button type="button" class="ghost" data-ke="cancel">Hủy</button>
          <button type="button" class="primary" data-ke="save">Lưu thay đổi</button></div></footer>`;
    const $=s=>dialog.querySelector(s);
    const body=$('.ke-body'),message=$('[role=status]'),preview=$('.ke-preview');
    let dirty=false,busy=false;
    const warn=text=>{message.textContent=text;message.className='ke-error';};
    function read(){
      if(record){
        const forms=[...body.querySelectorAll('tbody tr')].map(row=>[...row.cells].map(c=>c.innerText.trim()));
        const example=$('#ke-example').value.trim();
        if(!example||!forms.length||forms.some(r=>r.length!==3||r.some(v=>!v)))throw Error('Vui lòng điền đủ từ, từ loại, nghĩa và ví dụ.');
        return {forms,example};
      }
      const title=$('#ke-title').value.trim();
      if(!title||!body.textContent.trim())throw Error('Hãy điền tiêu đề và nội dung bài học.');
      return {title,description:$('#ke-description')?.value.trim()||'',body:encode(body)};
    }
    function togglePreview(){
      const next=preview.hidden;
      if(next){
        const data=read();
        preview.innerHTML=record?'<div class="wc-copy">'+render(encode(body))+'<p>'+esc(data.example)+'</p></div>':
          `<h3>${esc(data.title)}</h3><p>${esc(data.description)}</p><div class="wc-copy">${render(data.body)}</div>`;
      }
      $('.ke-fields').hidden=next;preview.hidden=!next;
      $('[data-ke=preview]').textContent=next?'Tiếp tục sửa':'Xem trước';
      $('.ke-scroll').scrollTop=0;
    }
    function command(cmd){
      const sel=window.getSelection(),anchor=sel?.anchorNode;
      if(!anchor||!body.contains(anchor))return warn('Đặt con trỏ vào nội dung cần sửa trước.');
      if(!['add','remove'].includes(cmd)){
        document.execCommand(cmd,false);return;
      }
      const row=(anchor.nodeType===3?anchor.parentElement:anchor).closest('tbody tr');
      if(!row)return warn('Chọn một ô trong phần nội dung của bảng trước.');
      if(cmd==='remove'){
        if(row.parentElement.rows.length===1)return warn('Bảng cần có ít nhất một dòng.');
        if(!confirm('Xóa dòng này khỏi bản đang sửa?'))return;
        row.remove();
      }else{
        const inserted=row.cloneNode(true);
        for(const cell of inserted.cells)cell.replaceChildren(document.createElement('br'));
        row.after(inserted);
        sel.collapse(inserted.cells[0],0);
      }
      dirty=true;
    }
    const close=()=>{dialog.close();dialog.remove();};
    const cancel=()=>{if(!busy&&(!dirty||confirm('Bỏ các thay đổi chưa lưu?')))close();};
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    dialog.oninput=()=>{dirty=true;};
    body.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));};
    body.ondrop=e=>e.preventDefault();
    dialog.onmousedown=e=>{if(e.target.closest('[data-command]'))e.preventDefault();};
    dialog.onclick=async e=>{
      if(e.target.closest('a,button[data-ref]')){e.preventDefault();return;}
      const button=e.target.closest('button');
      if(!button||busy)return;
      const action=button.dataset.ke;
      try{
        if(button.dataset.command)return command(button.dataset.command);
        if(action==='cancel')return cancel();
        if(action==='preview')return togglePreview();
        if(action!=='save'&&action!=='restore')return;
        if(action==='restore'&&!confirm('Khôi phục nội dung gốc cho mục này? Bản chỉnh sửa hiện tại sẽ được thay thế.'))return;
        // Read the original editor, never a preview or HTML supplied by a user.
        const data=action==='restore'?null:read();
        busy=true;dialog.setAttribute('aria-busy','true');$('.ke-scroll').inert=true;
        message.textContent='Đang lưu…';message.className='';
        await commit(data);
        close();refresh();
        document.querySelector('.ke-toast')?.remove();
        const success=document.createElement('div');
        success.className='ke-toast';success.setAttribute('role','status');
        success.textContent=data?'Đã lưu thay đổi.':'Đã khôi phục bản gốc.';
        document.body.append(success);setTimeout(()=>success.remove(),2600);
      }catch(error){
        warn(error.message||'Chưa lưu được. Hãy thử lại.');
      }finally{
        busy=false;dialog.removeAttribute('aria-busy');$('.ke-scroll').inert=false;
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  // Use the same editor for lesson sections and nested vocabulary records.
  function button(parent,edition,key,original,refresh){
    if(!edition?.admin)return;
    const control=document.createElement('button');
    control.type='button';control.className='ghost tiny ke-edit';
    control.dataset.keEdit=key;control.textContent='✎ Chỉnh sửa lý thuyết';
    control.onclick=e=>{e.preventDefault();e.stopPropagation();edition.edit(key,original,refresh);};
    parent.prepend(control);
  }
  function decorate(root,edition,name){
    const lesson=root.querySelector('article.wc-lesson');
    if(!lesson||!edition)return;
    if(edition.unavailable){lesson.insertAdjacentHTML('afterbegin',unavailable);return;}
    function section(key,heading,body,host){
      const title=heading?.textContent.trim()||'Mở đầu';
      const original={title,html:body.innerHTML};
      const draw=()=>{
        const current=edition.get(key)||original;
        if(heading)heading.textContent=current.title;
        body.innerHTML=current.html;
        if(!heading&&current.title!==title){
          const h=document.createElement('h3');h.textContent=current.title;body.prepend(h);
        }
      };
      if(edition.get(key))draw();
      button(host,edition,key,original,draw);
    }
    const hero=lesson.querySelector('.wc-hero');
    const desc=hero.querySelector('p');
    const summary=document.createElement('div');
    summary.className='ke-summary';desc.replaceWith(summary);summary.append(desc);
    section(name==='phrase'?'hero':name+'-intro',hero.querySelector('h3'),summary,hero);
    if(name==='phrase'){
      const intro=lesson.querySelector(':scope > div.wc-copy');
      const inner=document.createElement('div');inner.append(...intro.childNodes);intro.append(inner);
      section('intro',null,inner,intro);
    }
    lesson.querySelectorAll(':scope > details.wc-unit').forEach((unit,i)=>{
      const key=name==='phrase'?unit.dataset.unit||'road':name+'-'+i;
      const copy=unit.querySelector(':scope > .wc-copy');
      const wrapper=document.createElement('div');
      for(const child of [...copy.childNodes])if(!child.matches?.('[data-np]'))wrapper.append(child);
      copy.prepend(wrapper);
      section(key,unit.querySelector('summary'),wrapper,copy);
    });
  }
  function catalog(root,edition){
    if(!edition)return;
    if(edition.unavailable){root.insertAdjacentHTML('afterbegin',unavailable);return;}
    for(const card of root.querySelectorAll('[data-word-open],[data-np="lesson"]')){
      const key=card.dataset.wordOpen?card.dataset.wordOpen+'-intro':'hero';
      const updated=edition.get(key);
      if(updated){
        card.querySelector('.wf-text>b').textContent=updated.title;
        card.querySelector('.wf-text>span').textContent=updated.text;
      }
    }
  }
  return {load,button,decorate,catalog,unavailable};
})();
