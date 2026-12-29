'use strict';
window.WhStudentSettings=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const profileHtml=(profile,name='')=>'<div class="student-profile-summary"><p><b>Display name:</b> '+esc(profile?.display_name||name||'Not set')+'</p><p><b>Learning goal:</b></p><p style="white-space:pre-wrap">'+esc(profile?.goal||'Not set')+'</p><p><b>Exam date:</b> '+esc(profile?.exam_date||'Not set')+'</p></div>';
 const modeList=[
  ['word','Word Hunter','blue'],['scanning','Scanning Zone','mint'],
  ['studio','Reading Studio','violet'],['escape','Escape Room','amber'],
  ['decision','Critical Strike','rose'],['battlefield','Battlefield','orange'],
  ['decoder','Decoding Lab','teal']
 ];
 const goal=10;
 function modeProgress(data,milestones,vi,decoderEnabled){
  const values={...data?.modes,word:milestones?.games,battlefield:milestones?.battlefield?.wins};
  const rows=modeList.filter(([id])=>id!=='decoder'||decoderEnabled).map(([id,label,color])=>{
   const count=Number.isFinite(values[id])?Math.max(0,values[id]):null;
   const unit=id==='battlefield'?(vi?'trận thắng':'wins'):(vi?'bài hoàn thành':'completed');
   const value=count===null?'—':count+' '+unit;
   return '<article class="settings-mode" data-energy="'+color+'"><div class="settings-mode-head"><h3>'+label+'</h3><span>'+value+'</span></div>'+
    '<progress max="'+goal+'" value="'+Math.min(goal,count??0)+'" aria-label="'+label+' · '+value+'"></progress></article>';
  }).join('');
  const note=vi?'Mốc mỗi thanh là 10 bài khác nhau. Battlefield tính 10 trận thắng xếp hạng.':'Each bar targets 10 different completed activities. Battlefield targets 10 ranked wins.';
  return '<section class="panel settings-modes"><div class="sectionhead"><h2>'+(vi?'Tiến độ theo chế độ':'Mode progress')+'</h2></div><p>'+note+'</p><div class="settings-mode-grid">'+rows+'</div></section>';
 }
 function levelPanel(progress,vi,error=false){
  const heading=vi?'Cấp tài khoản':'Account level';
  if(!progress)return '<section class="panel settings-level"><h2>'+heading+'</h2><p role="status">'+
   (error?(vi?'Chưa tải được cấp tài khoản.':'Account level is unavailable.'):(vi?'Đang tải EXP…':'Loading EXP…'))+'</p></section>';
  const badge=(vi?'Cấp ':'Level ')+progress.level;
  const next=(vi?'Cấp ':'Level ')+(progress.level+1);
  const details=progress.nextExp===0
   ? '<p>'+(vi?'Đã đạt cấp tối đa':'Max level reached')+'</p>'
   : '<progress max="'+progress.nextExp+'" value="'+progress.exp+'" aria-label="'+next+'"></progress>'+
     '<p>'+progress.exp+' / '+progress.nextExp+' EXP · '+next+'</p>';
  return '<section class="panel settings-level"><div class="settings-level-head"><div><h2>'+heading+'</h2><p class="settings-level-badge">'+badge+'</p></div>'+
   '<p>'+progress.totalExp+' EXP · '+(vi?'Tổng tích lũy':'Total earned')+'</p></div>'+details+'</section>';
 }
 function learningGoal(text,vi){
  const message=text===undefined?(vi?'Đang tải…':'Loading…'):text===null?(vi?'Chưa tải được mục tiêu.':'Learning goal is unavailable.'):(text||(vi?'Bạn chưa đặt mục tiêu.':'You have not set a goal yet.'));
  const edit=vi?(text?'Chỉnh sửa mục tiêu':'Đặt mục tiêu'):(text?'Edit goal':'Set goal');
  return '<button type="button" class="settings-goal" data-settings-goal-edit aria-label="'+esc(message+' · '+edit)+'" title="'+esc(text||edit)+'">'+
   '<span class="settings-goal-text">'+esc(message)+'</span></button>';
 }
 async function mount(root,{api,user,celebrations,onName,onPasswordChanged,loadExp=()=>api('studentExp',{},true),language='en',decoderEnabled=false}){
  if(!root)return;
  const vi=language==='vi';
  const rewardPreview=user.role==='student'&&user.demoStudent===true&&user.email?.toLowerCase()==='nhocnam2002@gmail.com';
  root.innerHTML='<nav class="settings-pages" aria-label="Home">'+
    '<button type="button" class="ghost" data-settings-page="overview" aria-pressed="true" aria-controls="settingsOverview">'+(vi?'Tổng quan':'Overview')+'</button>'+
    '<button type="button" class="ghost" data-settings-page="pet" aria-pressed="false" aria-controls="settingsPet">Pet</button>'+
    '<button type="button" class="ghost" data-settings-page="account" aria-pressed="false" aria-controls="settingsAccount">'+(vi?'Tài khoản':'Account')+'</button></nav>'+
    (rewardPreview?'<section class="reward-preview"><div><h2>'+(vi?'Xem thử thông báo':'Preview celebrations')+'</h2><p>'+
     (vi?'Trải nghiệm lại hiệu ứng bằng tài khoản mẫu.':'Replay the effects with your demo account.')+'</p></div><div class="reward-preview-actions">'+
     '<button type="button" class="ghost" data-reward-preview="level">'+(vi?'Xem thử thăng cấp':'Preview level up')+'</button>'+
     '<button type="button" class="ghost" data-reward-preview="cat">'+(vi?'Xem thử nhận mèo':'Preview cat gift')+'</button></div></section>':'')+
    '<div id="settingsOverview"><div id="settingsAchievements"></div><div id="settingsLevel"></div><div id="settingsModes"></div></div><div id="settingsPet" class="student-pet" hidden></div><div id="settingsAccount" hidden></div>';
  const overview=root.querySelector('#settingsOverview');
  const achievement=root.querySelector('#settingsAchievements');
  const level=root.querySelector('#settingsLevel');
  const modes=root.querySelector('#settingsModes');
  const account=root.querySelector('#settingsAccount');
  const pet=root.querySelector('#settingsPet');
  function refreshLevel(){
   return loadExp().then(data=>{if(level.isConnected)level.innerHTML=levelPanel(data,vi);})
    .catch(()=>{if(level.isConnected)level.innerHTML=levelPanel(null,vi,true);});
  }
  const petPage=window.WhPet.mount(pet,{api,language,user,celebrations,decoderEnabled,onEnergyTick:refreshLevel});
  level.innerHTML=levelPanel(null,vi);
  modes.innerHTML=modeProgress(null,null,vi,decoderEnabled);
  let accountReady=false,accountLoading=false;
  let modeData=null,milestones=null,milestoneError='',goalText,profileRequest;
  function showAchievements(){
   if(achievement.isConnected)achievement.innerHTML=window.WhEngagement.progress(milestones,milestoneError,esc,{showBattlefield:false,goalPanel:learningGoal(goalText,vi)});
  }
  async function fetchProfile(){
   if(!profileRequest)profileRequest=api('studentSettingsGet',{},true).then(result=>{
    goalText=result.profile?.goal||'';showAchievements();return result;
   }).catch(error=>{
    profileRequest=null;goalText=null;showAchievements();throw error;
   });
   return profileRequest;
  }
  showAchievements();
  function showModeProgress(){if(modes.isConnected)modes.innerHTML=modeProgress(modeData,milestones,vi,decoderEnabled);}
  async function loadAccount(){
   if(accountReady||accountLoading)return;
   accountLoading=true;
   account.innerHTML='<section class="panel" role="status">'+(vi?'Đang tải tài khoản…':'Loading account…')+'</section>';
   try{
    const r=await fetchProfile();
    if(!account.isConnected)return;
    const p=r.profile||{};
    account.innerHTML='<section class="panel"><h2>Profile</h2><p class="muted">'+esc(user.email)+'</p><form data-settings="profile"><label class="field"><span>Display name</span><input name="displayName" maxlength="60" required value="'+esc(p.display_name||r.displayName)+'" autocomplete="nickname"></label><p class="muted">Used in your classrooms and new game attempts.</p><label class="field"><span>Learning goal</span><textarea rows="3" maxlength="500" name="goal" placeholder="E.g. IELTS Reading 8.0">'+esc(p.goal)+'</textarea></label><label class="field"><span>Upcoming exam date (optional)</span><input name="examDate" type="date" min="1900-01-01" max="2100-12-31" value="'+esc(p.exam_date)+'"></label><p class="muted">Only you, teachers of your active classrooms and administrators can see your goal and exam date.</p><button class="primary">Save changes</button><p data-settings-status role="status"></p></form></section><section class="panel"><h2>Security</h2><form data-settings="password"><label class="field"><span>Current password</span><input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label class="field"><span>New password</span><input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label class="field"><span>Confirm new password</span><input name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label class="field"><span>Authenticator code (if enabled)</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><p class="muted">Changing your password signs you out of your Reasy sessions.</p><button class="primary">Change password</button><p data-settings-status role="status"></p></form></section>';
    accountReady=true;
   }catch(error){
    if(account.isConnected)account.innerHTML='<section class="panel"><p role="alert">'+esc(error.message)+'</p><button type="button" class="ghost" data-settings-retry>'+(vi?'Thử lại':'Try again')+'</button></section>';
   }finally{accountLoading=false;}
  }
  root.onclick=async event=>{
   const preview=event.target.closest('[data-reward-preview]');
   if(preview&&rewardPreview){celebrations?.preview(user,language,preview.dataset.rewardPreview);return;}
   if(event.target.closest('[data-settings-retry]')){void loadAccount();return;}
   const editGoal=event.target.closest('[data-settings-goal-edit]');
   const tab=editGoal?root.querySelector('[data-settings-page="account"]'):event.target.closest('[data-settings-page]');
   if(!tab)return;
   const page=tab.dataset.settingsPage;
   if(page==='overview'&&overview.hidden)void refreshLevel();
   overview.hidden=page!=='overview';pet.hidden=page!=='pet';account.hidden=page!=='account';
   petPage.setVisible(page==='pet');
   for(const item of root.querySelectorAll('[data-settings-page]'))item.setAttribute('aria-pressed',String(item===tab));
   if(page==='pet')void petPage.refresh();
   if(page==='account'){
    await loadAccount();
    if(editGoal)account.querySelector('[name=goal]')?.focus();
   }
  };
   root.onsubmit=async e=>{
    const f=e.target.closest('form[data-settings]');if(!f)return;e.preventDefault();
    const status=f.querySelector('[data-settings-status]'),button=f.querySelector('button');if(button.disabled)return;
    const values=Object.fromEntries(new FormData(f));button.disabled=true;status.textContent='';
    try{
      if(f.dataset.settings==='profile'){
        const result=await api('studentSettingsSave',values,true);
        goalText=result.profile?.goal??values.goal.trim();
        showAchievements();onName(result.displayName);status.textContent='Changes saved.';
      }else{
        if(values.newPassword!==values.confirmPassword)throw Error('Passwords do not match.');
        await api('studentPasswordChange',{currentPassword:values.currentPassword,newPassword:values.newPassword,code:values.code},true);
        f.reset();onPasswordChanged();
      }
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
   };
  await Promise.all([
   fetchProfile().catch(()=>{}),
   refreshLevel(),
   api('studentMilestones',{},true).then(data=>{
    milestones=data;
    showAchievements();
    showModeProgress();
   }).catch(error=>{milestoneError=error.message;showAchievements();}),
   api('studentModeStats',{},true).then(data=>{modeData=data;showModeProgress();}).catch(()=>{
    if(modes.isConnected){const warning=document.createElement('p');warning.setAttribute('role','status');warning.textContent=vi?'Chưa tải được tiến độ của một số chế độ.':'Some mode statistics could not be loaded.';modes.after(warning);}
   })
  ]);
 }
 return {mount,profileHtml};
})();
