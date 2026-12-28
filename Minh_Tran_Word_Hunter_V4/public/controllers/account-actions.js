'use strict';

// Session transition actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhAccountActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, api, authSession, login, resetAccountView}) {
  async function logoutAction({}) {
    {
      clearTimeout(state.onlineTimeTimer);
      authSession.clearWelcome();
      state.closeAdventure();
      const owner=authSession.snapshot();
      try{if(authSession.hasCredential())await api('logout',{},true)}catch{}
      if(!authSession.isCurrent(owner))return;
      authSession.clear();
      resetAccountView();
      history.replaceState({},'','/login');
      login();
      return;
    }
  }
  return Object.freeze({
    'logout': logoutAction
  });
}
return {create};
});
