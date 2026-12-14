'use strict';

const crypto = require('node:crypto');

module.exports = function createAuth({ env, fail, safeEqual, sign, db }) {
  const sessionCache = new Map();
  const sessionLifetime = 30 * 24 * 60 * 60 * 1000;

  async function supabase(path, method = 'POST', body, privileged = false) {
    const headers = {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      'Content-Type': 'application/json',
    };
    if (privileged) headers.Authorization = `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`;
    let response;
    try {
      response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      fail('Authentication service is unavailable. Try again later.', 503);
    }
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const message = String(data.msg || data.message || data.error_description || data.error || '').toLowerCase();
      const code = String(data.code || data.error_code || '').toLowerCase();
      const authError = `${message} ${code}`;
      if ([409, 422].includes(response.status) || /already registered|already been registered|already exists|email_exists|user_already_exists/.test(authError)) {
        fail('This email already has an account. Sign in, or use another email to create a separate Student account.', 409);
      }
      if (response.status === 429 || /rate.?limit|too many requests/.test(authError)) {
        fail('Too many account attempts. Wait a few minutes, then sign in if this email already has an account.', 429);
      }
      if (response.status === 400 || response.status === 401) fail('Email or password is incorrect, or the account needs email confirmation.', 401);
      console.error('Supabase Auth error', response.status);
      fail('Could not complete authentication. Check Supabase Auth configuration.', 502);
    }
    return data;
  }

  function bearer(event) {
    return String(event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  }

  function decode(token) {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature || !safeEqual(signature, sign(payload))) fail('Please sign in again.', 401);
    let claims;
    try { claims = JSON.parse(Buffer.from(payload, 'base64url').toString()); }
    catch { fail('Please sign in again.', 401); }
    if (!claims.exp || claims.exp <= Date.now()) fail('Your session expired. Please sign in again.', 401);
    return claims;
  }

  async function requireUser(event, roles) {
    const claims = decode(bearer(event));
    if (claims.sid) {
      let cached = sessionCache.get(claims.sid);
      if (!cached || cached.until <= Date.now()) {
        const rows = await db('wh_auth_sessions', `id=eq.${encodeURIComponent(claims.sid)}&revoked_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id,user_id,role,email`);
        cached = rows[0] ? { ...rows[0], until: Math.min(Date.now() + 5000, claims.exp) } : null;
        if (cached) sessionCache.set(claims.sid, cached);
      }
      if (!cached || cached.role !== claims.role || cached.user_id !== claims.sub) fail('Please sign in again.', 401);
    } else if (claims.role !== 'teacher' || !claims.legacy) {
      fail('Please sign in again.', 401);
    }
    if (!['teacher', 'student', 'admin'].includes(claims.role)) fail('This account has no valid role.', 403);
    if (roles && !roles.includes(claims.role)) fail('You do not have permission to access this feature.', 403);
    return { role: claims.role, email: claims.email || null, sub: claims.sub || null, exp: claims.exp, sid: claims.sid || null };
  }

  async function issueSession(user, role) {
    const sid = crypto.randomUUID();
    const exp = Date.now() + sessionLifetime;
    const claims = {
      role,
      email: user.email || null,
      sub: user.id || null,
      sid,
      exp,
    };
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const token = `${payload}.${sign(payload)}`;
    await db('wh_auth_sessions', '', 'POST', {
      id: sid,
      user_id: user.id || null,
      role,
      email: user.email || null,
      expires_at: new Date(exp).toISOString(),
    });
    sessionCache.set(sid, { id: sid, user_id: claims.sub, role, email: claims.email, until: Math.min(Date.now() + 5000, exp) });
    return { token, user: { role, email: claims.email } };
  }

  async function signup(body) {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const requestedRole = body.role || 'student';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail('Enter a valid email address.');
    if (password.length < 12 || password.length > 128) fail('Use a password between 12 and 128 characters.');
    if (!['teacher', 'student', 'admin'].includes(requestedRole)) fail('Choose a valid account role.');
    if (requestedRole === 'teacher' && (!env.TEACHER_KEY || !safeEqual(String(body.teacherKey || ''), env.TEACHER_KEY))) {
      fail('Teacher setup code is incorrect.', 403);
    }
    if (requestedRole === 'admin' && (!env.ADMIN_SETUP_CODE || !safeEqual(String(body.adminKey || ''), env.ADMIN_SETUP_CODE))) {
      fail('Admin setup code is incorrect.', 403);
    }
    const role = requestedRole;
    const created = await supabase('signup', 'POST', { email, password });
    const user = created.user || created;
    if (!user.id) fail('Account was created but could not be initialized. Contact the administrator.', 502);
    await supabase(`admin/users/${encodeURIComponent(user.id)}`, 'PUT', { app_metadata: { role } }, true);
    if (!created.access_token) return { pendingConfirmation: true, email };
    const authenticated = await supabase('token?grant_type=password', 'POST', { email, password });
    const savedRole = authenticated.user?.app_metadata?.role;
    if (savedRole !== role) fail('Account role could not be verified. Contact the administrator.', 403);
    return issueSession(authenticated.user, role);
  }

  async function login(body) {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) fail('Enter your email and password.');
    const result = await supabase('token?grant_type=password', 'POST', { email, password });
    const user = result.user || {};
    const role = user.app_metadata?.role || 'student';
    if (!user.id || !['teacher', 'student', 'admin'].includes(role)) fail('This account has no valid role.', 403);
    if (body.adminKey) {
      if (role !== 'teacher' && role !== 'admin') fail('Only an existing teacher account can be upgraded to Admin.', 403);
      if (!env.ADMIN_SETUP_CODE || !safeEqual(String(body.adminKey), env.ADMIN_SETUP_CODE)) {
        fail('Admin setup code is incorrect.', 403);
      }
      if (role === 'teacher') {
        const updated = await supabase(`admin/users/${encodeURIComponent(user.id)}`, 'PUT', { app_metadata: { role: 'admin' } }, true);
        if (updated.id !== user.id || updated.app_metadata?.role !== 'admin') {
          fail('Could not verify Admin access. Sign in again before retrying.', 502);
        }
        return issueSession(updated, 'admin');
      }
    }
    return issueSession(user, role);
  }

  async function listUsers() {
    const users = [];
    for (let page = 1; page <= 100; page++) {
      const response = await supabase(`admin/users?page=${page}&per_page=1000`, 'GET', undefined, true);
      const rows = Array.isArray(response.users) ? response.users : [];
      users.push(...rows.map(user => ({
        id: String(user.id || ''),
        email: String(user.email || ''),
        role: ['teacher', 'student', 'admin'].includes(user.app_metadata?.role) ? user.app_metadata.role : 'student',
        createdAt: user.created_at || null,
        lastSignInAt: user.last_sign_in_at || null,
      })));
      if (rows.length < 1000) break;
    }
    return users;
  }

  async function legacyLogin(key) {
    if (typeof key !== 'string' || !env.TEACHER_KEY || !safeEqual(key, env.TEACHER_KEY)) fail('Incorrect teacher key.', 401);
    const sid = crypto.randomUUID();
    const exp = Date.now() + sessionLifetime;
    const claims = { role: 'teacher', legacy: true, sub: null, sid, exp };
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const token = `${payload}.${sign(payload)}`;
    await db('wh_auth_sessions', '', 'POST', { id: sid, user_id: null, role: 'teacher', email: null, expires_at: new Date(exp).toISOString() });
    sessionCache.set(sid, { id: sid, user_id: null, role: 'teacher', email: null, until: Math.min(Date.now() + 5000, exp) });
    return { token, user: { role: 'teacher', email: null } };
  }

  async function logout(event) {
    const user = await requireUser(event);
    if (user.sid) {
      await db('wh_auth_sessions', `id=eq.${encodeURIComponent(user.sid)}&revoked_at=is.null`, 'PATCH', { revoked_at: new Date().toISOString() });
      sessionCache.delete(user.sid);
    }
    return { loggedOut: true };
  }

  return { requireUser, signup, login, legacyLogin, logout, listUsers };
};
