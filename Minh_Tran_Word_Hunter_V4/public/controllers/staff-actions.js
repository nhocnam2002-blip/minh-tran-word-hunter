'use strict';

// Staff administration, feedback and account profile actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhStaffActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, api, authSession, esc, modal, refreshAdminDashboard, showFeedbackInbox, showOnlineTime, teacher, toggleAdventureGrant}) {
  async function onlinetimesummaryAction({b}) {
    await showOnlineTime(b);return;
  }

  async function adventuregrantAction({b}) {
    await toggleAdventureGrant(b);return;
  }

  async function studentprofileAction({id}) {
    {const r=await api('studentProfileView',{studentId:id},true);modal({title:'Student profile',body:window.WhStudentSettings.profileHtml(r.profile)});return;}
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
    'adventuregrant': adventuregrantAction,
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
