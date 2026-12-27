'use strict';

window.WhEngagement=(()=>{
  const milestones=[
    {count:10,title:'Curious Explorer',image:'/badge-curious-explorer.webp',color:'bronze'},
    {count:50,title:'Scholarly Strategist',image:'/badge-scholarly-strategist.webp',color:'violet'},
    {count:100,title:'Grand Scholar',image:'/badge-grand-scholar.webp',color:'gold'},
  ];
  const shortDay=new Intl.DateTimeFormat('vi-VN',{weekday:'short',timeZone:'UTC'});
  const fullDay=new Intl.DateTimeFormat('vi-VN',{dateStyle:'full',timeZone:'UTC'});

  function progress(data,error,esc,{showBattlefield=true,goalPanel=''}={}){
    const withGoal=panel=>goalPanel?`<div class="settings-streak-row">${goalPanel}${panel}</div>`:panel;
    if(error)return withGoal(`<section class="panel"><p role="alert">${esc(error)}</p><button class="ghost" data-act="studentmilestones">Thử lại</button></section>`);
    if(!data)return withGoal('<section class="panel" role="status">Đang tải tiến độ…</section>');
    const streak=`<section class="panel streak-panel">
      <div class="streak-score"><span class="streak-flame" aria-hidden="true">🔥</span><div><h2>${data.streak} ngày liên tiếp</h2><p>${data.playedToday?'Bạn đã giữ chuỗi hôm nay!':'Hoàn thành một game hôm nay để '+(data.streak?'giữ chuỗi.':'bắt đầu chuỗi.')}</p></div></div>
      <div class="streak-days" aria-label="Hoạt động 7 ngày gần nhất">${data.week.map(day=>{
        const date=new Date(day.date+'T00:00:00Z');
        return `<div class="streak-day ${day.active?'streak-active':''}" title="${esc(fullDay.format(date))}"><span>${esc(shortDay.format(date))}</span><span class="streak-dot" aria-label="${day.active?'Đã học':'Chưa học'}">${day.active?'✓':'·'}</span></div>`;
      }).join('')}</div>
      <p class="streak-best">Kỷ lục của bạn <strong>${data.best} ngày</strong></p>
      ${showBattlefield?`<p class="streak-best">⚔ Battlefield · ${data.battlefield?.wins??0} wins · ${data.battlefield?.losses??0} losses</p>`:''}
    </section>`;
    return withGoal(streak)+`<section class="panel achievement-panel">
      <div class="sectionhead"><h2>Danh hiệu</h2><span class="tag">${data.games} game đã hoàn thành</span></div>
      <p>Mỗi game được tính một lần vào danh hiệu. Chơi lại vẫn có thể giữ chuỗi ngày học.</p>
      <div class="achievement-grid">${milestones.map(({count,title,image,color})=>`<article class="achievement-card ${color}" data-earned="${data.games>=count}">
        ${data.games>=count?`<img class="achievement-image" src="${image}" alt="" width="384" height="384" loading="lazy" decoding="async">`:'<span class="achievement-lock" aria-hidden="true">🔒</span>'}
        <h3>${title}</h3>
        <p>${data.games>=count?'Đã đạt · '+count+' game':data.games+' / '+count+' game'}</p>
        <progress value="${Math.min(data.games,count)}" max="${count}" aria-label="${title}"></progress>
      </article>`).join('')}</div>
    </section>`;
  }

  function feedbackForm(){
    return `<section class="panel feedback-panel">
      <h2>Báo cáo lỗi</h2>
      <p>Gặp lỗi khi dùng Reasy? Bạn có thể mô tả lỗi, đính kèm ảnh chụp màn hình, hoặc gửi cả hai cho admin.</p>
      <form id="studentFeedbackForm">
        <fieldset class="feedback-fields">
          <label class="field"><span>Mô tả lỗi</span><textarea name="message" maxlength="2000" rows="5" placeholder="Bạn đang ở trang nào và gặp lỗi gì?"></textarea></label>
          <label class="feedback-drop" id="feedbackDrop">
            <span>Thả ảnh vào đây hoặc chọn tệp</span><small>PNG, JPG hoặc WebP</small>
            <input type="file" name="attachment" accept="image/png,image/jpeg,image/webp">
          </label>
          <div id="feedbackAttachment" hidden><img alt="Ảnh đính kèm" id="feedbackPreview"><button type="button" class="tiny ghost" id="removeFeedbackImage">Gỡ ảnh</button></div>
          <button class="primary" type="submit">Gửi phản hồi</button>
        </fieldset>
        <p id="feedbackStatus" role="status" aria-live="polite"></p>
      </form>
    </section>`;
  }

  const imageLimit=2*1024*1024;
  function readDataUrl(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(Error('Không đọc được ảnh.'));
      reader.readAsDataURL(blob);
    });
  }

  async function prepareImage(file){
    if(!/^(image\/png|image\/jpeg|image\/webp)$/.test(file.type))throw Error('Chọn ảnh PNG, JPG hoặc WebP.');
    if(file.size>20*1024*1024)throw Error('Ảnh quá lớn. Chọn ảnh dưới 20 MB.');
    const bitmap=await createImageBitmap(file);
    try{
      if(bitmap.width*bitmap.height>16000000)throw Error('Ảnh có độ phân giải quá lớn.');
      const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82));
      if(!blob||blob.size>imageLimit)throw Error('Không thể nén ảnh xuống 2 MB. Hãy chọn ảnh nhỏ hơn.');
      return readDataUrl(blob);
    }finally{bitmap.close();}
  }

  function bindFeedback(form,api){
    const drop=form.querySelector('#feedbackDrop');
    const preview=form.querySelector('#feedbackPreview');
    const attachment=form.querySelector('#feedbackAttachment');
    const fileInput=form.elements.attachment;
    const status=form.querySelector('#feedbackStatus');
    const send=form.querySelector('[type="submit"]');
    const fields=form.querySelector('fieldset');
    let image=null, selection=0, requestId=crypto.randomUUID();
    function clearImage(){
      image=null;
      preview.removeAttribute('src');
      attachment.hidden=true;
      fileInput.value='';
    }
    async function choose(file){
      if(!file||fields.disabled)return;
      const version=++selection;
      send.disabled=true;
      status.textContent='Đang chuẩn bị ảnh…';
      try{
        const prepared=await prepareImage(file);
        if(version!==selection)return;
        image=prepared;
        preview.src=image;
        attachment.hidden=false;
        status.textContent='Đã đính kèm ảnh.';
      }catch(error){
        if(version!==selection)return;
        fileInput.value='';
        status.textContent=error.message;
      }finally{if(version===selection)send.disabled=false;}
    }
    fileInput.addEventListener('change',()=>void choose(fileInput.files[0]));
    drop.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('drag-over');});
    drop.addEventListener('dragleave',()=>drop.classList.remove('drag-over'));
    drop.addEventListener('drop',event=>{
      event.preventDefault();
      drop.classList.remove('drag-over');
      void choose(event.dataTransfer.files[0]);
    });
    form.querySelector('#removeFeedbackImage').addEventListener('click',()=>{
      selection++;
      clearImage();
      send.disabled=false;
      status.textContent='Đã gỡ ảnh.';
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(send.disabled||fields.disabled)return;
      const message=form.elements.message.value.trim();
      if(!message&&!image){status.textContent='Nhập mô tả lỗi hoặc đính kèm ảnh.';return;}
      fields.disabled=true;
      status.textContent='Đang gửi…';
      try{
        await api('submitFeedback',{message,image,requestId},true);
        form.reset();
        clearImage();
        requestId=crypto.randomUUID();
        status.textContent='Đã gửi phản hồi cho admin. Cảm ơn bạn!';
      }catch(error){status.textContent=error.message;}
      finally{fields.disabled=false;}
    });
  }

  function inbox({items,loading,hasMore,error},esc){
    return `<section class="panel feedback-inbox">
      <div class="sectionhead"><h2>Báo cáo từ học sinh</h2><button class="ghost" data-act="refreshfeedback" ${loading?'disabled':''}>Làm mới</button></div>
      ${error?`<p role="alert">${esc(error)}</p>`:''}
      ${items.map(item=>`<article class="feedback-report">
        <div class="row"><strong>${esc(item.email||'Học sinh')}</strong><time>${esc(new Date(item.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}))}</time></div>
        ${item.message?`<p>${esc(item.message)}</p>`:''}
        ${item.hasImage?`<button class="tiny ghost" data-act="feedbackimage" data-id="${esc(item.id)}">Xem ảnh đính kèm</button>`:''}
      </article>`).join('')}
      ${loading?'<p role="status">Đang tải phản hồi…</p>':!items.length&&!error?'<p>Chưa có phản hồi nào.</p>':''}
      ${hasMore?`<button class="ghost" data-act="morefeedback" ${loading?'disabled':''}>Xem thêm</button>`:''}
    </section>`;
  }

  return {progress,feedbackForm,bindFeedback,inbox};
})();

