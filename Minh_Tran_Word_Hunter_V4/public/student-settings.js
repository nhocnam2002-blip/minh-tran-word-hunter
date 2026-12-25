'use strict';
window.WhStudentSettings=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const profileHtml=(profile,name='')=>'<div class="student-profile-summary"><p><b>Display name:</b> '+esc(profile?.display_name||name||'Not set')+'</p><p><b>Learning goal:</b></p><p style="white-space:pre-wrap">'+esc(profile?.goal||'Not set')+'</p><p><b>Exam date:</b> '+esc(profile?.exam_date||'Not set')+'</p></div>';
 async function mount(root,{api,user,onName,onPasswordChanged}){
  if(!root)return;
  root.innerHTML='<section class="panel" role="status">Loading settings…</section>';
  try{
   const r=await api('studentSettingsGet',{},true);
   if(!root.isConnected)return;
   const p=r.profile||{};
   root.innerHTML='<section class="panel"><h2>Profile</h2><p class="muted">'+esc(user.email)+'</p><form data-settings="profile"><label class="field"><span>Display name</span><input name="displayName" maxlength="60" required value="'+esc(p.display_name||r.displayName)+'" autocomplete="nickname"></label><p class="muted">Used in your classrooms and new game attempts.</p><label class="field"><span>Learning goal</span><textarea rows="3" maxlength="500" name="goal" placeholder="E.g. IELTS Reading 8.0">'+esc(p.goal)+'</textarea></label><label class="field"><span>Upcoming exam date (optional)</span><input name="examDate" type="date" min="1900-01-01" max="2100-12-31" value="'+esc(p.exam_date)+'"></label><p class="muted">Only you, teachers of your active classrooms and administrators can see your goal and exam date.</p><button class="primary">Save changes</button><p data-settings-status role="status"></p></form></section><section class="panel"><h2>Security</h2><form data-settings="password"><label class="field"><span>Current password</span><input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label class="field"><span>New password</span><input name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label class="field"><span>Confirm new password</span><input name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label class="field"><span>Authenticator code (if enabled)</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><p class="muted">Changing your password signs you out of your Reasy sessions.</p><button class="primary">Change password</button><p data-settings-status role="status"></p></form></section><section class="panel"><h2>Appearance</h2><p class="muted">Theme selection will be available in a future update.</p></section><div id="settingsAchievements"></div>';
   root.onsubmit=async e=>{
    const f=e.target.closest('form[data-settings]');if(!f)return;e.preventDefault();
    const status=f.querySelector('[data-settings-status]'),button=f.querySelector('button');if(button.disabled)return;
    const values=Object.fromEntries(new FormData(f));button.disabled=true;status.textContent='';
    try{
      if(f.dataset.settings==='profile'){
        const result=await api('studentSettingsSave',values,true);onName(result.displayName);status.textContent='Changes saved.';
      }else{
        if(values.newPassword!==values.confirmPassword)throw Error('Passwords do not match.');
        await api('studentPasswordChange',{currentPassword:values.currentPassword,newPassword:values.newPassword,code:values.code},true);
        f.reset();onPasswordChanged();
      }
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
   };
   const achievement=root.querySelector('#settingsAchievements');
   achievement.innerHTML=window.WhEngagement.progress(null,'',esc);
   try{const data=await api('studentMilestones',{},true);if(achievement.isConnected)achievement.innerHTML=window.WhEngagement.progress(data,'',esc);}
   catch(error){if(achievement.isConnected)achievement.innerHTML=window.WhEngagement.progress(null,error.message,esc);}
  }catch(error){if(root.isConnected)root.innerHTML='<section class="panel"><p role="alert">'+esc(error.message)+'</p><button class="ghost" data-act="studentsettings">Try again</button></section>';}
 }
 return {mount,profileHtml};
})();
