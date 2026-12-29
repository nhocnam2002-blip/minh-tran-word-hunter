'use strict';

// Read-only route matching and startup selection. Keep paths and legacy aliases
// stable: links are used by students, teachers and classroom assignments.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhRouter = factory();
})(typeof window === 'object' ? window : null, () => {
  const studentHome = new Set(['/', '/login', '/exams', '/exam-library']);
  const studentPages = new Map([
    ['/knowledge-library','knowledge'], ['/starred-questions','starred'],
    ['/history','history'], ['/learning-progress','settings'],
    ['/settings','settings'], ['/feedback','feedback']
  ]);
  const normalizedPath = loc => loc.pathname.replace(/\/$/, '') || '/';
  const query = loc => new URLSearchParams(loc.search);
  const roomId = loc => query(loc).get('room');
  const inviteCode = loc => query(loc).get('invite');
  const gamePath = loc => loc.pathname.match(/^\/(?:exams|exam-library)\/([^/]+)\/(?:take|result)$/);
  const hasWordLink = loc => Boolean(query(loc).get('game') || gamePath(loc) || roomId(loc));
  const gameId = loc => query(loc).get('game') || (gamePath(loc) ? decodeURIComponent(gamePath(loc)[1]) : null);
  const readingPath = loc => loc.pathname.match(/^\/(reading-studio|reading-escape-room)(?:\/(room|attempt)\/([a-zA-Z0-9_-]{1,100}))?\/?$/);
  const scanningPath = loc => loc.pathname.match(/^\/scanning-zone(?:\/([0-9a-f-]{36}))?\/?$/);
  const scanningRoom = loc => loc.pathname.match(/^\/scanning-zone\/room\/([0-9a-f-]{36})\/?$/)?.[1];
  const decisionRoom = loc => loc.pathname.match(/^\/decision-making\/room\/([0-9a-f-]{36})\/?$/)?.[1];
  const shouldRestoreAdventure = (loc,user) => !!user?.adventure?.active &&
    ['/', '/login', '/admin', '/exams', '/exam-library'].includes(loc.pathname) && !loc.search;

  function resolveEntry(loc, {user, decoderEnabled, welcome}) {
    const path = normalizedPath(loc), params = query(loc);
    const isStudent = user?.role === 'student';
    const studentPage = isStudent && studentHome.has(path) ? 'exams' : undefined;
    const route = (kind, fields = {}) => ({kind, studentPage, ...fields});
    // A returning Adventure student already chose their experience. Only bypass
    // Welcome on a normal landing; explicit assignments and room URLs keep priority.
    if (isStudent && studentHome.has(path) && !loc.search && user.adventure?.active === true &&
        (!welcome || ['vi','en'].includes(user.experience?.language))) return route('student-adventure');
    if (welcome) return route('welcome');
    const classWordHost = params.get('classWordHost');
    if (classWordHost && user && !isStudent) return route('class-word-host', {id: classWordHost});
    const scanRoom = scanningRoom(loc);
    if (scanRoom) return route('scan-room', {id: scanRoom});
    const criticalRoom = decisionRoom(loc);
    if (criticalRoom && user) return route('decision-room', {id: criticalRoom});
    if (user && /^\/battlefield(?:\/[a-f0-9-]{36})?$/.test(path)) return route('battlefield', {id:path.split('/')[2]});
    if (path === '/decoding-lab' && user && decoderEnabled) return route('decoder');
    if (path === '/decision-making' && user) return route('decision');
    const reading = readingPath(loc);
    const host = params.get('host') === '1';
    if (reading && (user || reading[1] === 'reading-escape-room' && reading[2] === 'room' && !host)) {
      return route('reading', {mode:reading[1] === 'reading-studio' ? 'studio' : 'escape', options:{
        roomId:reading[2] === 'room' ? reading[3] : undefined,
        attemptId:reading[2] === 'attempt' ? reading[3] : undefined,
        host, historyView:params.get('view') === 'history'
      }});
    }
    if (!user && !roomId(loc)) return route('login', {redirect:path !== '/login'});
    if (isStudent && path === '/classroom') return route('student-classroom', {studentPage:'classroom'});
    if (isStudent && !studentHome.has(path) && !studentPages.has(path) && !scanningPath(loc) && !gamePath(loc)) {
      return route('continue', {redirectStudent:true});
    }
    return route('continue', {studentPage:isStudent ? studentPages.get(path) || studentPage : undefined});
  }

  // Called after entry handling (which may replace the URL for a denied route).
  function resolveActivity(loc, user) {
    if (roomId(loc)) return {kind:'word-room', id:roomId(loc)};
    if (user?.role === 'student' && /\/result$/.test(loc.pathname)) {
      return {kind:'word-result', id:gameId(loc), attempt:query(loc).get('attempt')};
    }
    const id = gameId(loc);
    return id ? {kind:'word-game', id, invite:inviteCode(loc)} : {kind:'landing'};
  }

  function resolveLanding(loc, {online, user, page, studentPage}) {
    const path = normalizedPath(loc);
    if (!online) return {kind:'local-staff', page:path === '/knowledge-library' ? 'knowledge' : page};
    if (user?.role === 'student') {
      const scan = scanningPath(loc);
      if (scan) return {kind:'scanning', id:scan[1]};
      return {kind:'student', page:studentPage};
    }
    if (path === '/settings') return {kind:'staff', page:'settings'};
    if (path === '/classroom') return {kind:'staff', page:'classroom'};
    const scan = scanningPath(loc);
    if (scan) return {kind:'scanning', id:scan[1]};
    if (/^\/exam-library\/?$/.test(loc.pathname)) return {kind:'staff', page:'library'};
    if (user?.role === 'admin') return {kind:'staff', page:loc.pathname === '/admin/feedback' ? 'feedback' : 'admin'};
    if (path === '/knowledge-library') return {kind:'staff', page:'knowledge'};
    return {kind:'staff', page:page === 'knowledge' || page === 'admin' ? 'studio' : page};
  }

  return {normalizedPath, query, gameId, roomId, inviteCode, hasWordLink, shouldRestoreAdventure,
    resolveEntry, resolveActivity, resolveLanding};
});
