'use strict';

// Staff administration, feedback and account profile actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhStaffActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, api, authSession, esc, modal, notify, refreshAdminDashboard, showFeedbackInbox, showOnlineTime, teacher}) {
  async function onlinetimesummaryAction({b}) {
    await showOnlineTime(b);return;
  }

  async function studentprofileAction({id}) {
    {const r=await api('studentProfileView',{studentId:id},true);modal({title:'Student profile',body:window.WhStudentSettings.profileHtml(r.profile)});return;}
  }

  function deleteAccountAction({b, id}) {
    const actor=authSession.user;
    const {email,role}=b.dataset;
    if(actor?.role!=='admin'||actor.sub===id||!email||!['student','teacher'].includes(role))return;
    const dialog=document.createElement('dialog');
    dialog.className='account-delete-dialog';
    dialog.setAttribute('aria-labelledby','account-delete-title');
    dialog.innerHTML='<form><h2 id="account-delete-title">Xóa tài khoản?</h2>'+
      '<p><strong>'+esc(email)+'</strong> · '+(role==='student'?'Học sinh':'Giáo viên')+'</p>'+
      '<p>Tài khoản đăng nhập sẽ bị xóa vĩnh viễn và các phiên đăng nhập sẽ kết thúc. Lịch sử học tập và số liệu online đã ghi nhận vẫn được lưu.</p>'+
      '<label class="field"><span>Nhập lại email để xác nhận</span><input name="confirmEmail" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" required autofocus></label>'+
      '<p role="alert"></p><div class="row"><button type="button" class="ghost">Hủy</button>'+
      '<button type="submit" class="danger" disabled>Xóa vĩnh viễn</button></div></form>';
    const form=dialog.querySelector('form');
    const input=form.elements.confirmEmail;
    const cancel=form.querySelector('[type="button"]');
    const submit=form.querySelector('[type="submit"]');
    const status=form.querySelector('[role="alert"]');
    const matches=()=>input.value.trim().toLowerCase()===email.trim().toLowerCase();
    input.oninput=()=>{submit.disabled=!matches();};
    cancel.onclick=()=>dialog.close();
    dialog.oncancel=event=>{if(input.disabled)event.preventDefault();};
    dialog.onclose=()=>dialog.remove();
    form.onsubmit=async event=>{
      event.preventDefault();
      if(input.disabled||!matches()||authSession.user!==actor)return;
      input.disabled=cancel.disabled=submit.disabled=true;
      status.textContent='Đang xóa tài khoản…';
      try{
        await api('deleteAccount',{userId:id,confirmEmail:input.value.trim(),role},true);
      }catch(error){
        if(authSession.user!==actor){dialog.close();return;}
        status.textContent=error.message;
        input.disabled=cancel.disabled=false;
        submit.disabled=error.status===404||error.status===403;
        return;
      }
      dialog.close();
      if(authSession.user!==actor||state.page!=='admin')return;
      b.closest('tr')?.remove();
      try{
        await refreshAdminDashboard();
        if(authSession.user===actor&&state.page==='admin'){
          teacher();
          notify('Đã xóa tài khoản '+email);
        }
      }catch{
        notify('Đã xóa tài khoản. Bấm Cập nhật để tải lại số liệu.');
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  async function refreshfeedbackAction({}) {
    await showFeedbackInbox();return;
  }

  async function morefeedbackAction({}) {
    await showFeedbackInbox(true);return;
  }

  async function feedbackimageAction({b, id}) {
    {
      if(authSession.user?.role!=='admin')return;
      const actor=authSession.user;
      b.disabled=true;
      try{
        const {image}=await api('adminFeedbackImage',{id},true);
        if(authSession.user===actor&&state.page==='feedback'){
          const panel=modal({title:'Ảnh đính kèm',body:'<img class="feedback-full-image" alt="Ảnh lỗi do học sinh gửi">'});
          panel.querySelector('img').src=image;
        }
      }finally{b.disabled=false;}
      return;
    }
  }

  async function staffinviteAction({}) {
    {const email=prompt('Staff email');if(!email)return;const role=prompt('Role: teacher (new account) or admin (upgrade in Teacher Settings)','teacher');if(!role)return;const result=await api('createStaffInvite',{email,role},true);modal({title:'One-time invitation',body:'<p>Expires in 24 hours. Send privately to the intended staff member.</p>'+(role==='admin'?'<p>The teacher enters this code in Settings → Upgrade to Admin.</p>':'')+'<input readonly value="'+esc(result.code)+'">'});return;}
  }

  async function refreshadminAction({}) {
    await refreshAdminDashboard();teacher();return;
  }
  return Object.freeze({
    'onlinetimesummary': onlinetimesummaryAction,
    'deleteaccount': deleteAccountAction,
    'studentprofile': studentprofileAction,
    'refreshfeedback': refreshfeedbackAction,
    'morefeedback': morefeedbackAction,
    'feedbackimage': feedbackimageAction,
    'staffinvite': staffinviteAction,
    'refreshadmin': refreshadminAction
  });
}
return {create};
});
