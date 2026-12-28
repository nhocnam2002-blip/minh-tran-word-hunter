'use strict';

// Owns delegated action registration and dispatch. Features retain their own role
// checks, data mutations and rendering. Server authorization remains authoritative.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhActionRegistry = factory();
})(typeof window === 'object' ? window : null, () => {
  function create(controllers, {syncForm, findGame, notify}) {
    const handlers = new Map();
    for (const controller of controllers) {
      for (const [name, handler] of Object.entries(controller)) {
        if (handlers.has(name)) throw Error('Duplicate action: ' + name);
        if (typeof handler !== 'function') throw TypeError('Invalid action: ' + name);
        handlers.set(name, handler);
      }
    }
    async function dispatch(button) {
      const a = button.dataset.act;
      const id = button.dataset.id;
      const scope = button.dataset.scope || 'draft';
      const g = findGame(id);
      try {
        // Preserve the established editor synchronization before any action,
        // including feature-specific actions owned by other listeners.
        syncForm();
        const handler = handlers.get(a);
        if (handler) await handler({a, id, scope, g, b: button});
      } catch (error) {
        notify(error.message);
      }
    }
    async function handleClick(event) {
      const button = event.target.closest('[data-act]');
      if (button) await dispatch(button);
    }
    return {handleClick, dispatch, actionNames: () => [...handlers.keys()]};
  }
  return {create};
});
