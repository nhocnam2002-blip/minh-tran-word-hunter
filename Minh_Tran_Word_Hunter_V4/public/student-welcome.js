'use strict';
window.WhStudentWelcome=(()=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const copy={
    en:{intro:'Choose how you want to explore Reasy today.',language:'Language',mode:'Choose your experience',classic:'Classic mode',classicDesc:'A familiar dashboard with all your learning activities, organised in one place.',adventure:'Adventure mode',adventureDesc:'Explore Reasy Island, visit its learning areas and train with your companion Reasy.',locked:'Adventure is in preview. Ask your teacher or admin for access.',go:"Let’s go!",saving:'Getting ready…',error:'Could not save your preferences. Please try again.',back:'Back',logout:'Sign out',settings:'Display & language',switchView:'Adventure',map:'Back to map'},
    vi:{intro:'Chọn cách bạn muốn khám phá Reasy hôm nay.',language:'Ngôn ngữ',mode:'Chọn giao diện học tập',classic:'Classic mode',classicDesc:'Bảng điều khiển quen thuộc, với các hoạt động học tập được sắp xếp rõ ràng.',adventure:'Adventure mode',adventureDesc:'Khám phá đảo Reasy, ghé thăm từng vùng đất và rèn luyện cùng người bạn Reasy.',locked:'Adventure đang thử nghiệm. Hãy liên hệ giáo viên hoặc admin để được cấp quyền.',go:"Let’s go!",saving:'Đang chuẩn bị…',error:'Chưa lưu được lựa chọn. Hãy thử lại nhé.',back:'Quay lại',logout:'Đăng xuất',settings:'Giao diện & ngôn ngữ',switchView:'Phiêu lưu',map:'Về bản đồ'}
  };
  function language(user){return user?.experience?.language==='vi'?'vi':'en';}
  function mount(app,{user,onSave,onBack,mascot=''}){
    let selectedLanguage=language(user),allowed=!!user.adventure,mode=user.adventure?.active?'adventure':'classic',busy=false,error='';
    if(!allowed)mode='classic';
    function render(focus){
      const t=copy[selectedLanguage],name=user.displayName||String(user.email||'').split('@')[0]||'Warrior';
      app.innerHTML='<main class="reasy-welcome" lang="'+selectedLanguage+'"><div class="reasy-welcome-card"><header class="reasy-welcome-header"><div class="reasy-welcome-mascot">'+mascot+'</div><div><img src="/reasy-logo.webp" alt="Reasy" class="reasy-welcome-logo"><h1>Hello, '+esc(name)+'!</h1><p>'+t.intro+'</p></div></header><div class="reasy-welcome-body"><fieldset class="reasy-welcome-language"><legend>'+t.language+'</legend>'+[['vi','Tiếng Việt'],['en','English']].map(([v,label])=>'<label class="reasy-choice language"><input type="radio" name="welcome-language" value="'+v+'" '+(v===selectedLanguage?'checked':'')+(busy?' disabled':'')+'><span>'+label+'</span></label>').join('')+'</fieldset><fieldset class="reasy-welcome-modes"><legend>'+t.mode+'</legend>'+[['classic',t.classic,t.classicDesc,'▦'],['adventure',t.adventure,t.adventureDesc,'✦']].map(([v,title,desc,icon])=>'<label class="reasy-choice mode '+(v==='adventure'&&!allowed?'is-locked':'')+'"><input type="radio" name="welcome-mode" value="'+v+'" '+(mode===v?'checked':'')+((busy||v==='adventure'&&!allowed)?' disabled':'')+'><span class="reasy-mode-icon" aria-hidden="true">'+icon+'</span><span><strong>'+title+'</strong><small>'+desc+'</small>'+(v==='adventure'&&!allowed?'<small class="reasy-lock">🔒 '+t.locked+'</small>':'')+'</span></label>').join('')+'</fieldset>'+(error?'<p class="reasy-welcome-error" role="alert">'+esc(error)+'</p>':'')+'<div class="reasy-welcome-actions">'+(onBack?'<button type="button" class="ghost" data-welcome-back '+(busy?'disabled':'')+'>'+t.back+'</button>':'<button type="button" class="ghost" data-act="logout" '+(busy?'disabled':'')+'>'+t.logout+'</button>')+'<button type="button" class="primary" data-welcome-go '+(busy?'disabled':'')+'>'+(busy?t.saving:t.go)+' <span aria-hidden="true">→</span></button></div></div></div></main>';
      app.querySelectorAll('input[name="welcome-language"]').forEach(el=>el.addEventListener('change',()=>{selectedLanguage=el.value;render('input[name="welcome-language"]:checked');}));
      app.querySelectorAll('input[name="welcome-mode"]').forEach(el=>el.addEventListener('change',()=>{mode=el.value;render('input[name="welcome-mode"]:checked');}));
      const button=app.querySelector('[data-welcome-go]');
      button.addEventListener('click',async()=>{
        if(busy||mode==='adventure'&&!allowed)return;
        busy=true;error='';render();
        try{await onSave({mode,language:selectedLanguage});}
        catch(e){busy=false;if(e.status===403&&mode==='adventure'){allowed=false;mode='classic';}error=copy[selectedLanguage].error;render('[data-welcome-go]');}
      });
      app.querySelector('[data-welcome-back]')?.addEventListener('click',onBack);
      if(focus)app.querySelector(focus)?.focus();
    }
    render();
  }
  return {mount,language,copy};
})();
