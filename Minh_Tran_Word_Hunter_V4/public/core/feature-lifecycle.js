'use strict';

// Single owner of mounted feature views. Modules may remain cached, but their
// listeners, timers, requests and UI belong to a specific route/account.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhFeatureLifecycle = factory();
})(typeof window === 'object' ? window : null, () => {
  const labels = {reading:'Reading',scanning:'Scanning Zone',decision:'Critical Strike',battlefield:'Battlefield',decoder:'Decoding Lab'};
  function create({loader, authSession, onError = () => {}}) {
    let current = null;
    const valid = entry => current === entry && entry.root.isConnected !== false && authSession.isCurrent(entry.session);
    function dispose(entry) {
      if (!entry?.feature) return;
      const feature = entry.feature;
      entry.feature = null;
      try { feature.unmount(); } catch (error) { onError(error); }
    }
    function leave() {
      const previous = current;
      current = null;
      dispose(previous);
    }
    async function open(entry) {
      const {root,name,options} = entry;
      const label = labels[name] || 'Activity';
      entry.status = 'loading';
      root.innerHTML = '<section class="panel" role="status" aria-live="polite" aria-busy="true">Loading '+label+'…</section>';
      try {
        const feature = await loader.load(name);
        if (!valid(entry)) return false;
        entry.feature = feature;
        // Feature mount is a synchronous setup; asynchronous activity work
        // belongs to the feature, which cancels its own lifetime on unmount.
        feature.mount(root, options);
        if (!valid(entry)) { dispose(entry); return false; }
        entry.status = 'mounted';
        return true;
      } catch (error) {
        if (!valid(entry)) return false;
        dispose(entry);
        entry.status = 'failed';
        onError(error);
        // A failed download must not strand the user or require a full reload.
        root.innerHTML = '<section class="panel"><p role="alert">Could not open '+label+'. Please try again.</p><button type="button" class="primary" data-feature-retry>Retry</button></section>';
        root.querySelector('[data-feature-retry]')?.addEventListener('click', () => {
          if (valid(entry) && entry.status === 'failed') void refresh();
        });
        return false;
      }
    }
    function enter(name, root, options) {
      leave();
      if (!root) return Promise.resolve(false);
      const session = authSession.snapshot();
      // A feature's delayed cleanup (for example a final draft save) must
      // never send a request under a different account's credentials.
      const scoped = typeof options.api === 'function' ? {...options,api:(...args) => {
        if (!authSession.isCurrent(session)) return Promise.reject(Object.assign(Error('Your session changed.'),{code:'SESSION_CHANGED'}));
        return options.api(...args);
      }} : options;
      current = {name,root,options:scoped,session,status:'loading',feature:null};
      return open(current);
    }
    // Retry a failed entry without restarting a mounted student attempt or room.
    function refresh() {
      if (!current || !valid(current) || current.status !== 'failed') return Promise.resolve(false);
      return open(current);
    }
    return {enter,leave,refresh};
  }
  return {create};
});
