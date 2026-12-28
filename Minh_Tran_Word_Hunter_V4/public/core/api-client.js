'use strict';

// One transport for all Reasy features; no rendering or feature-specific logic.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./session.js'));
  else root.WhApiClient = factory(root.WhSession);
})(typeof window === 'object' ? window : null, sessionModule => {
  function endpoint(hostname) {
    return hostname.endsWith('.netlify.app') ? '/.netlify/functions/api' : '/api';
  }

  function create({session, hostname, transport, onExpired = () => {}, onSuccess = () => {}}) {
    const path = endpoint(hostname);
    return async function api(action, payload = {}, auth = false) {
      const captured = session.snapshot();
      const response = await transport(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(auth ? (captured.token === 'cookie'
            ? {'X-Reasy-Session': '1'}
            : {Authorization: 'Bearer ' + captured.token}) : {})
        },
        body: JSON.stringify({action, ...payload})
      });
      if (auth && !session.isCurrent(captured)) throw sessionModule.changedError();
      let value;
      try { value = await response.json(); }
      catch { throw Object.assign(Error('Server is unavailable.'), {status: response.status}); }
      if (auth && !session.isCurrent(captured)) throw sessionModule.changedError();

      if (!response.ok) {
        // An old bearer request must not invalidate a newly upgraded cookie session.
        if (auth && response.status === 401 && session.user &&
            session.snapshot().token === captured.token) {
          session.expire();
          onExpired();
        }
        throw Object.assign(Error(value.error || 'Request failed'), {status: response.status});
      }
      if (action === 'me' && value.session) session.upgradeLegacy(captured);
      if (session.isCurrent(captured)) onSuccess({action, value, payload, auth, requestUser: captured.user});
      return value;
    };
  }
  return {create, endpoint};
});
