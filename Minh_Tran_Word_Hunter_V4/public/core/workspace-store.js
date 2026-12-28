'use strict';

// Owns the workspace snapshot, revision and serialized server writes.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./session.js'));
  else root.WhWorkspaceStore = factory(root.WhSession);
})(typeof window === 'object' ? window : null, sessionModule => {
  function create({load, store, clone, seed, mergeHandbook, mergeKnowledgeCatalog,
      handbook, api, isOnline, session, notify}) {
    let data = load('data', seed());
    let revision = '';
    let queue = Promise.resolve();
    if (mergeHandbook(data, handbook)) store('data', data);

    function scope(captured = session.snapshot()) {
      const active = () => session.isCurrent(captured);
      const ensure = () => { if (!active()) throw sessionModule.changedError(); };
      return {
        active, ensure,
        async request(action, payload) {
          ensure();
          const result = await api(action, payload, true);
          ensure();
          return result;
        }
      };
    }

    function enqueue(work, captured = session.snapshot()) {
      const owner = scope(captured);
      const request = queue.catch(() => {}).then(() => {
        owner.ensure();
        return work(owner);
      });
      queue = request;
      return request;
    }

    function save() {
      if (!isOnline()) {
        store('data', data);
        return queue;
      }
      const snapshot = clone(data);
      const owner = session.snapshot();
      const request = enqueue(async scoped => {
        const result = await scoped.request('save', {data: snapshot, workspaceRevision: revision});
        revision = result.workspaceRevision;
        for (const game of data.games) if (result.owners?.[game.id]) game.ownerId = result.owners[game.id];
      }, owner).catch(error => {
        if (session.isCurrent(owner)) notify('Cloud save failed: ' + error.message);
        throw error;
      });
      queue = request;
      // Some UI actions intentionally save in the background.
      request.catch(() => {});
      return request;
    }

    async function loadCloud(captured = session.snapshot()) {
      const result = await scope(captured).request('load', {});
      revision = result.workspaceRevision;
      data = result.data || seed();
      const imported = mergeHandbook(data, result.handbook);
      const catalogAdded = mergeKnowledgeCatalog(data, result.knowledgeCatalog);
      if (!result.data || imported || catalogAdded) void save().catch(() => {});
    }

    function reset() {
      data = seed();
      revision = '';
      queue = Promise.resolve();
    }

    return {get data() { return data; }, enqueue, save, loadCloud, reset};
  }
  return {create};
});
