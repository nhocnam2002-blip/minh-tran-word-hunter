'use strict';

// Browser session lifecycle. The server remains the authority for identity and roles.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhSession = factory();
})(typeof window === 'object' ? window : null, () => {
  const TOKEN_KEY = 'wh_token';
  const SESSION_KEY = 'wh_session';
  const RETURN_KEY = 'wh_return_to';
  const WELCOME_KEY = 'wh_student_welcome_pending';

  function changedError() {
    return Object.assign(Error('Your session changed. Please try again.'), {
      status: 409, code: 'SESSION_CHANGED'
    });
  }

  function create({load, store, local, tab, location, history}) {
    let credential = load('token', '') || tab.getItem(SESSION_KEY) || '';
    let user = null;
    let generation = 0;

    const snapshot = () => ({generation, token: credential, user});
    const isCurrent = captured => captured.generation === generation;
    const hasCredential = () => Boolean(credential);
    const clearWelcome = () => tab.removeItem(WELCOME_KEY);

    function clear() {
      generation++;
      credential = '';
      user = null;
      store('token', '');
      tab.removeItem(SESSION_KEY);
    }

    // A staff promotion invalidates the server session before the UI signs out.
    function invalidateCredential() {
      generation++;
      credential = '';
    }

    function redirectToLogin() {
      tab.setItem(RETURN_KEY, location.pathname + location.search);
      history.replaceState({}, '', '/login' + location.search);
    }

    function expire() {
      tab.setItem(RETURN_KEY, location.pathname + location.search);
      clear();
      history.replaceState({}, '', '/login' + location.search);
    }

    function acceptAuthentication(result, remember) {
      // Retain the same persistence and cookie sentinel as the previous login UI.
      if (remember) {
        local.setItem(TOKEN_KEY, JSON.stringify('cookie'));
        tab.removeItem(SESSION_KEY);
      } else {
        local.removeItem(TOKEN_KEY);
        tab.setItem(SESSION_KEY, 'cookie');
      }
      generation++;
      credential = 'cookie';
      user = result.user;
      if (user?.role === 'student') tab.setItem(WELCOME_KEY, user.email || user.sub);
      else clearWelcome();
      const destination = tab.getItem(RETURN_KEY);
      if (destination) {
        history.replaceState({}, '', destination);
        tab.removeItem(RETURN_KEY);
      }
    }

    function shouldShowWelcome() {
      return user?.role === 'student' && tab.getItem(WELCOME_KEY) === (user.email || user.sub);
    }

    function upgradeLegacy(captured) {
      if (!isCurrent(captured) || credential === 'cookie' || captured.token !== credential) return;
      if (load('token', '')) store('token', 'cookie');
      else tab.setItem(SESSION_KEY, 'cookie');
      credential = 'cookie';
    }

    async function restore(api) {
      const captured = snapshot();
      try {
        const result = await api('me', {}, true);
        if (!isCurrent(captured)) return 'superseded';
        if (!result.user) throw Error('Server did not return the current account.');
        // Another tab may have replaced the shared server cookie.
        const changed = Boolean(user && ((user.sub || user.email) !== (result.user.sub || result.user.email) ||
            user.role !== result.user.role));
        if (changed) generation++;
        user = result.user;
        return changed ? 'changed' : 'restored';
      } catch (error) {
        if (!isCurrent(captured)) return 'superseded';
        if (error.status !== 401) throw error;
        if (captured.token !== credential) return 'superseded';
        clear();
        return 'missing';
      }
    }

    function accountDisplayName() {
      return String(user?.displayName || String(user?.email || '').split('@')[0]).trim().slice(0, 80) || 'Student';
    }

    return {
      get user() { return user; },
      snapshot, isCurrent, hasCredential, clear, invalidateCredential, expire, redirectToLogin,
      acceptAuthentication, shouldShowWelcome, clearWelcome, upgradeLegacy, restore, accountDisplayName
    };
  }
  return {create, changedError};
});
