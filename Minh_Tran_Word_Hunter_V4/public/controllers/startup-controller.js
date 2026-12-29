'use strict';

// Executes matched routes in their established priority order. Account restoration
// and runtime configuration are performed by the composition root before open().
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/router.js'));
  else root.WhStartupController = factory(root.WhRouter);
})(typeof window === 'object' ? window : null, router => {
  function create({state, runtime, authSession, location, history, api, workspace, loadCloud,
      views, esc}) {
    async function loadStaffWorkspace() {
      if (authSession.user && authSession.user.role !== 'student') {
        try { await loadCloud(); }
        catch (error) { views.workspaceUnavailable(error); return false; }
      }
      return true;
    }

    async function openEntry(entry) {
      if (entry.kind === 'welcome') {views.showStudentWelcome();return true;}
      if (entry.studentPage) state.studentPage = entry.studentPage;
      switch (entry.kind) {
        case 'student-adventure':
          authSession.clearWelcome();
          await views.openStudentAdventure();
          return true;
        case 'class-word-host':
          try {
            await loadCloud();state.page='classroom';history.replaceState({},'','/');views.teacher();
            const {room}=await api('roomInfo',{id:entry.id},true);views.openRoomBoard(room);
          } catch (error) {views.workspaceUnavailable(error);}
          return true;
        case 'scan-room': await views.showScanningRoom(entry.id);return true;
        case 'decision-room': await views.showDecisionRoom(entry.id);return true;
        case 'battlefield': await views.showBattlefield(entry.id);return true;
        case 'decoder':
          if (await loadStaffWorkspace()) await views.showDecoder(true);
          return true;
        case 'decision':
          if (await loadStaffWorkspace()) await views.showDecision();
          return true;
        case 'reading':
          if (await loadStaffWorkspace()) await views.showReading(entry.mode,entry.options);
          return true;
        case 'login':
          if (entry.redirect) authSession.redirectToLogin();
          views.login();return true;
        case 'student-classroom': views.student();return true;
        case 'continue':
          if (entry.redirectStudent) {
            history.replaceState({},'','/exams');
            runtime.notice='Students only have permission to access the Word Hunter and Knowledge Library and take activities.';
          }
          return false;
        default: throw Error('Unknown entry route '+entry.kind);
      }
    }

    async function openActivity(activity) {
      switch (activity.kind) {
        case 'word-room':
          try {
            if (!runtime.online) throw Error('Live Room cần kết nối online.');
            const {room}=await api('roomInfo',{id:activity.id},authSession.hasCredential());
            views.roomLobby(room);
          } catch (error) {
            views.gameShell(`<div class="panel"><h2>Không vào được phòng</h2><p>${esc(error.message)}</p></div>`);
          }
          return true;
        case 'word-result':
          try {
            const submitted=await api('studentResult',{gameId:activity.id,resultId:activity.attempt},true);
            state.studentResultView=true;
            await views.prepareStudentReview(submitted.result);views.reviewPage(submitted.result);
          } catch (error) {
            views.gameShell('<div class="panel"><h2>Result unavailable</h2><p>'+esc(error.message)+'</p><button class="ghost" data-act="studentlibrary">← Word Hunter</button></div>');
          }
          return true;
        case 'word-game':
          try {
            const g=runtime.online?(await api('game',{id:activity.id,invite:activity.invite},true)).game:
              workspace.data.games.find(g=>g.id===activity.id&&g.published);
            if (!g) throw Error('Game not found or not published.');
            if (g.invitedName) state.studentConfig.name=g.invitedName;
            views.lobby(g,false);
          } catch (error) {
            views.gameShell(`<div class="panel"><h2>Game unavailable</h2><p>${esc(error.message)}</p></div>`);
          }
          return true;
        case 'landing': return false;
        default: throw Error('Unknown activity route '+activity.kind);
      }
    }

    async function openLanding() {
      const resolve=()=>router.resolveLanding(location,{
        online:runtime.online,user:authSession.user,page:state.page,studentPage:state.studentPage
      });
      if (runtime.online && authSession.user?.role==='student') {
        try {
          const target=resolve();
          if (target.kind==='scanning') {await views.showScanningZone(target.id);return;}
          if (['settings','feedback'].includes(target.page)) {views.student();return;}
          if (target.page==='history') {await views.showStudentHistory();return;}
          if (target.page==='starred') {await views.loadStudentStars();views.student();return;}
          if (target.page==='knowledge') await views.loadKnowledge();
          await views.loadStudentLibrary();
        } catch (error) {runtime.notice=error.message;views.student();}
        return;
      }
      if (runtime.online) {
        try {
          await loadCloud();
          const target=resolve();
          if (target.kind==='scanning') {await views.showScanningZone(target.id);return;}
          state.page=target.page;
          if (target.page==='feedback' && authSession.user?.role==='admin') {await views.showFeedbackInbox();return;}
          if (target.page==='admin' && authSession.user?.role==='admin') await views.refreshAdminDashboard();
          else if (target.page==='knowledge' && router.normalizedPath(location)==='/knowledge-library') await views.loadKnowledge();
          views.teacher();
        } catch (error) {if(error.status===401)views.login();else views.workspaceUnavailable(error);}
        return;
      }
      if (router.normalizedPath(location)==='/knowledge-library') {
        state.page='knowledge';await views.loadKnowledge();
      }
      views.teacher();
    }

    async function open() {
      if (runtime.online) {
        const entry=router.resolveEntry(location,{user:authSession.user,decoderEnabled:runtime.decoderEnabled,welcome:authSession.shouldShowWelcome()});
        // Keep Home/Pet level notices initialized for direct Word Hunter links.
        // Student welcome still takes precedence over starting an activity.
        if (entry.kind !== 'welcome' && authSession.user?.role === 'student' && router.hasWordLink(location)) {
          void views.syncStudentExp().catch(()=>{});
        }
        if (await openEntry(entry)) return;
      }
      let activity;
      try {activity=router.resolveActivity(location,authSession.user);}
      catch (error) {
        views.gameShell(`<div class="panel"><h2>Game unavailable</h2><p>${esc(error.message)}</p></div>`);
        return;
      }
      if (await openActivity(activity)) return;
      await openLanding();
    }
    return {open};
  }
  return {create};
});
