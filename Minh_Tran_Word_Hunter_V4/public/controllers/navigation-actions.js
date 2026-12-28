'use strict';

// Role navigation and student feature entry actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhNavigationActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, authSession, loadReadingLiveResults, loadStudentLibrary, openAdventure, refreshAdminDashboard, refreshOnlineProgress, runtime, showBattlefield, showDecision, showDecoder, showFeedbackInbox, showReading, showScanningZone, showStudentWelcome, student, teacher}) {
  async function adventureAction({b}) {
    await openAdventure(b);return;
  }

  async function studentexperienceAction({}) {
    showStudentWelcome(true);return;
  }

  async function navAction({id}) {
    if(authSession.user?.role==='student'){runtime.notice='Students can only access the Word Hunter and Knowledge Library and take activities.';student();return;}if(id==='settings'){state.page='settings';history.replaceState({},'','/settings');teacher();return;}if(id==='classroom'){state.page='classroom';history.replaceState({},'','/classroom');teacher();return;}if(id==='decoder'){await showDecoder();return;}if(id==='battlefield'){await showBattlefield();return;}if(id==='decision'){await showDecision();return;}if(id==='readingStudio'||id==='readingEscape'){await showReading(id==='readingStudio'?'studio':'escape');return;}if(id==='scanning'){
      await showScanningZone();
      return;
    }if(id==='feedback'){
      if(authSession.user?.role!=='admin')throw Error('Admin access required.');
      state.page=id;
      history.replaceState({},'','/admin/feedback');
      await showFeedbackInbox();
      return;
    }state.page=id;if(id==='knowledge'){history.replaceState({},'','/knowledge-library');await window.WhKnowledgeLibrary.load()}else history.replaceState({},'','/');if(id==='admin'){if(authSession.user?.role!=='admin')throw Error('Admin access required.');await refreshAdminDashboard()}teacher();if(id==='progress'&&runtime.online){await loadReadingLiveResults();teacher();await refreshOnlineProgress();}return;
  }

  async function studentdecoderAction({}) {
    {await showDecoder();return;}
  }

  async function studentbattlefieldAction({}) {
    {await showBattlefield();return;}
  }

  async function studentdecisionAction({}) {
    {await showDecision();return;}
  }

  async function studentreadingstudioAction({a}) {
    {await showReading(a==='studentreadingstudio'?'studio':'escape');return;}
  }

  async function studentscanningAction({}) {
    {
      if(authSession.user?.role==='student')await showScanningZone();
      return;
    }
  }

  async function studentmilestonesAction({}) {
    {
      if(authSession.user?.role!=='student')return;
      state.studentPage='settings';
      history.replaceState({},'','/settings');
      student();
      return;
    }
  }

  async function studentfeedbackAction({}) {
    {
      if(authSession.user?.role!=='student')return;
      state.studentPage='feedback';
      history.replaceState({},'','/feedback');
      student();
      return;
    }
  }

  async function studentclassroomAction({}) {
    state.studentPage='classroom';history.replaceState({},'','/classroom');student();return;
  }

  async function studentknowledgeAction({}) {
    state.studentPage='knowledge';history.replaceState({},'','/knowledge-library');await window.WhKnowledgeLibrary.load();student();return;
  }

  async function studentlibraryAction({}) {
    state.studentPage='exams';history.replaceState({},'','/exams');await loadStudentLibrary();return;
  }

  async function takeactivityAction({id}) {
    location.href='/exams/'+encodeURIComponent(id)+'/take';return;
  }

  async function backteacherAction({}) {
    if(['teacher','admin'].includes(authSession.user?.role))teacher();else{runtime.notice='Students can only access the Word Hunter and Knowledge Library and take activities.';student()}return;
  }
  return Object.freeze({
    'adventure': adventureAction,
    'studentexperience': studentexperienceAction,
    'nav': navAction,
    'studentdecoder': studentdecoderAction,
    'studentbattlefield': studentbattlefieldAction,
    'studentdecision': studentdecisionAction,
    'studentreadingstudio': studentreadingstudioAction,
    'studentreadingescape': studentreadingstudioAction,
    'studentscanning': studentscanningAction,
    'studentmilestones': studentmilestonesAction,
    'studentsettings': studentmilestonesAction,
    'studentfeedback': studentfeedbackAction,
    'studentclassroom': studentclassroomAction,
    'studentknowledge': studentknowledgeAction,
    'studentlibrary': studentlibraryAction,
    'takeactivity': takeactivityAction,
    'backteacher': backteacherAction
  });
}
return {create};
});
