'use strict';

// Shared feature availability and student-library state. UI-only, never authority.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhAppState = factory();
})(typeof window === 'object' ? window : null, () => {
  function create() {
    let online = false, ai = false, decoder = false, decoderAdminOnly = false;
    let decoderEnabled = false;
    return {
      get online() { return online; },
      get ai() { return ai; },
      get decoderEnabled() { return decoderEnabled; },
      get decoderPublic() { return decoderEnabled && !decoderAdminOnly; },
      studentGames: [],
      notice: '',
      applyConfig(config) {
        online = Boolean(config.online);
        ai = Boolean(config.ai);
        decoder = config.decoder === true;
        decoderAdminOnly = config.decoderAdminOnly === true;
      },
      applyRole(user) {
        decoderEnabled = decoder && (!decoderAdminOnly || user?.role === 'admin' || user?.demoStudent === true);
      },
      clearAccountView() {
        this.studentGames = [];
        this.notice = '';
        this.applyRole(null);
      }
    };
  }
  return {create};
});
