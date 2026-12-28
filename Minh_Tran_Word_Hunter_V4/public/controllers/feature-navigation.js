'use strict';

// Adapter between the application shell and independently mounted feature views.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhFeatureNavigation = factory();
})(typeof window === 'object' ? window : null, () => {
  function create({state, app, $, api, authSession, runtime, teacher, student,
      clearProgressRefresh, stop, copy, modal, script, location, history, features}) {
    const roomShell = id => '<main class="scan-room-shell"><header class="scan-room-brand"><img class="reasy-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291"></header><div id="'+id+'"></div></main>';
    function showScanningRoom(roomId) {
      features.WhScanningZone.unmount();features.WhReading?.unmount();
      clearProgressRefresh();
      stop();
      const host = new URLSearchParams(location.search).get('host') === '1';
      app.innerHTML = roomShell('scanningRoom');
      features.WhScanningZone.mount($('#scanningRoom'),{api,user:authSession.user,roomId,host,copy});
    }
    function showScanningZone(levelId) {
      if (!['teacher','admin','student'].includes(authSession.user?.role)) return;
      const isTeacher = authSession.user.role !== 'student';
      if (isTeacher) {state.page='scanning';teacher();}
      else {state.studentPage='scanning';student();}
      features.WhScanningZone.mount($('#scanningZone'),{
        api,user:authSession.user,teacher:isTeacher,isAdmin:authSession.user.role==='admin',levelId,copy,modal,script
      });
    }
    function showBattlefield(roomId) {
      if (!authSession.user) return;
      history.replaceState({},'','/battlefield'+(roomId?'/'+roomId:''));
      if (authSession.user.role==='student') {state.studentPage='battlefield';student();}
      else {state.page='battlefield';teacher();}
      features.WhBattlefield.mount($('#battlefieldApp'),{api,user:authSession.user,roomId});
    }
    function showDecisionRoom(roomId) {
      features.WhScanningZone.unmount();features.WhReading?.unmount();clearProgressRefresh();stop();
      const host = new URLSearchParams(location.search).get('host') === '1';
      app.innerHTML = roomShell('decisionRoom');
      features.WhDecision.mount($('#decisionRoom'),{api,user:authSession.user,roomId,host,copy});
    }
    function showDecision() {
      if (!authSession.user) return;
      const params = new URLSearchParams(location.search);
      const assignment = params.get('classAssignment'), content = params.get('content');
      history.replaceState({},'','/decision-making'+(assignment&&content?'?classAssignment='+encodeURIComponent(assignment)+'&content='+encodeURIComponent(content):''));
      if (authSession.user.role==='student') {state.studentPage='decision';student();}
      else {state.page='decision';teacher();}
      features.WhDecision.mount($('#decisionApp'),{api,user:authSession.user,assignment,content});
    }
    function showDecoder(direct=false) {
      if (!authSession.user || !runtime.decoderEnabled) return;
      const params = direct ? new URLSearchParams(location.search) : new URLSearchParams();
      if (!direct) history.replaceState({},'','/decoding-lab');
      if (authSession.user.role==='student') {state.studentPage='decoder';student();}
      else {state.page='decoder';teacher();}
      features.WhDecoder.mount($('#decoderApp'),{api,user:authSession.user,passage:params.get('passage'),attempt:params.get('attempt'),assignment:params.get('classAssignment'),content:params.get('content')});
    }
    function showReading(mode,options={}) {
      const role = authSession.user?.role, teacherAccess = role==='teacher'||role==='admin';
      features.WhScanningZone.unmount();features.WhReading?.unmount();
      clearProgressRefresh();stop();
      if (teacherAccess) {state.page=mode==='studio'?'readingStudio':'readingEscape';teacher();}
      else if (role==='student') {state.studentPage=mode==='studio'?'readingStudio':'readingEscape';student();}
      else {app.innerHTML=roomShell('readingApp');}
      features.WhReading.mount($('#readingApp'),{api,user:authSession.user,mode,copy,...options});
    }
    return {showScanningRoom,showScanningZone,showBattlefield,showDecisionRoom,showDecision,showDecoder,showReading};
  }
  return {create};
});
