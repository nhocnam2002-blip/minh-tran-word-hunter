'use strict';

const crypto = require('node:crypto');
const {sessionToken, hashedKey} = require('./security.cjs');

module.exports = function createAuth({ env, fail, safeEqual, sign, db, consumeBudget }) {
  const isDemoStudent=(role,email)=>role==='student'&&typeof email==='string'&&
    hashedKey(email.trim().toLowerCase())===env.DEMO_STUDENT_EMAIL_SHA256;
  const sessionCache = new Map();
  const staffRoleCache = new Map();
  const profileCache=new Map();
  const invalidateProfile=id=>profileCache.delete(id);
  async function displayName(id,email){
    let cached=profileCache.get(id);
    if(!cached||cached.until<=Date.now()){
      const [row]=await db("wh_student_profiles","student_id=eq."+encodeURIComponent(id)+"&select=display_name");
      cached={name:row?.display_name||"",until:Date.now()+5000};
      if(profileCache.size>=1024&&!profileCache.has(id))profileCache.delete(profileCache.keys().next().value);
      profileCache.set(id,cached);
    }return cached.name;
  }
  const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
  const staffLifetime = 24 * 60 * 60 * 1000;
  function cacheSession(sid, value) {
    if(sessionCache.size >= 1024 && !sessionCache.has(sid)) sessionCache.delete(sessionCache.keys().next().value);
    sessionCache.set(sid, value);
  }

  async function supabase(path, method = 'POST', body, privileged = false, accessToken) {
    const headers = {
      apikey: privileged ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
      'Content-Type': 'application/json',
    };
    if (privileged) headers.Authorization = `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`;
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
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
      if (response.status === 404 && path.startsWith('admin/users/') && (code === 'user_not_found' || message.includes('user not found'))) {
        fail('Tài khoản không còn tồn tại. Hãy cập nhật danh sách.', 404);
      }
      const authError = `${message} ${code}`;
      if (path.startsWith('factors') && response.status !== 429) fail('Authenticator verification failed. Check your code and try again.', 401);
      if ([409, 422].includes(response.status) || /already registered|already been registered|already exists|email_exists|user_already_exists/.test(authError)) {
        fail('This email already has an account. Sign in, or use another email to create a separate Student account.', 409);
      }
      if (response.status === 429 || /rate.?limit|too many requests/.test(authError)) {
        fail('Too many account attempts. Wait a few minutes, then sign in if this email already has an account.', 429);
      }
      if (response.status === 400 || response.status === 401) fail(path.startsWith('factors/')?'Verification code is incorrect or expired.':'Email or password is incorrect, or the account needs email confirmation.', 401);
      console.error('Supabase Auth error', response.status);
      fail('Could not complete authentication. Check Supabase Auth configuration.', 502);
    }
    return data;
  }
  const mfa=require('./mfa.cjs')({env,fail,supabase,consumeBudget});

  function bearer(event) {
    return sessionToken(event);
  }

  function decode(token) {
    const [payload, signature, extra] = String(token || '').split('.');
    if (!payload || !signature || extra !== undefined || !safeEqual(signature, sign(payload))) fail('Please sign in again.', 401);
    let claims;
    try { claims = JSON.parse(Buffer.from(payload, 'base64url').toString()); }
    catch { fail('Please sign in again.', 401); }
    if (!claims.exp || claims.exp <= Date.now()) fail('Your session expired. Please sign in again.', 401);
    return claims;
  }

  async function requireUser(event, roles, fresh = false) {
    const claims = decode(bearer(event));
    if (claims.sid) {
      let cached = sessionCache.get(claims.sid);
      if (fresh || !cached || cached.until <= Date.now()) {
        const rows = await db('wh_auth_sessions', `id=eq.${encodeURIComponent(claims.sid)}&revoked_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id,user_id,role,email,created_at`);
        cached = rows[0] ? { ...rows[0], until: Math.min(Date.now() + 5000, claims.exp) } : null;
        if (cached) cacheSession(claims.sid, cached);
      }
      if (!cached || cached.role !== claims.role || cached.user_id !== claims.sub) fail('Please sign in again.', 401);
      const age=Date.now()-Date.parse(cached.created_at);
      if(Number.isFinite(age)&&age>(claims.role==='student'?sessionLifetime:staffLifetime))fail('Please sign in again.',401);
    } else {
      fail('Please sign in again.', 401);
    }
    if (claims.legacy || !claims.sub) fail('Use an email and password account.', 401);
    if (!['teacher', 'student', 'admin'].includes(claims.role)) fail('This account has no valid role.', 403);
    if(claims.role!=='student'){
      let current=staffRoleCache.get(claims.sub);
      if(fresh||!current||current.until<=Date.now()){
        const user=await supabase('admin/users/'+encodeURIComponent(claims.sub),'GET',undefined,true);
        const record=user.user||user;
        current={role:record.app_metadata?.role,mfaRequired:record.app_metadata?.reasy_mfa===true,blocked:Date.parse(record.banned_until)>Date.now()||Boolean(record.deleted_at),until:Date.now()+60000};
        if(staffRoleCache.size>=512&&!staffRoleCache.has(claims.sub))staffRoleCache.delete(staffRoleCache.keys().next().value);
        staffRoleCache.set(claims.sub,current);
      }
      if(current.blocked||current.role!==claims.role)fail('Your account permissions changed. Sign in again.',401);
      if(current.mfaRequired&&claims.mfa!==true)fail('Two-step verification required. Sign in again.',401);
    }
    if (roles && !roles.includes(claims.role)) fail('You do not have permission to access this feature.', 403);
    return { role: claims.role, email: claims.email || null, sub: claims.sub || null, exp: claims.exp, sid: claims.sid || null, ...(claims.role==='student'?{displayName:await displayName(claims.sub,claims.email)}:{}), ...(isDemoStudent(claims.role,claims.email)?{demoStudent:true}:{}) };
  }

  async function issueSession(user, role, verified=false) {
    const sid = crypto.randomUUID();
    const exp = Date.now() + (role === 'student' ? sessionLifetime : staffLifetime);
    const claims = {
      role,
      email: user.email || null,
      sub: user.id || null,
      sid,
      exp,
      mfa:verified,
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
    cacheSession(sid, { id: sid, user_id: claims.sub, role, email: claims.email, until: Math.min(Date.now() + 5000, exp) });
    return { token, expiresAt: exp, user: { role, email: claims.email } };
  }

  async function createStaffInvite(body, event) {
    const actor = await requireUser(event, ['admin']);
    const email = String(body.email || '').trim().toLowerCase();
    const role = body.role;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !['teacher','admin'].includes(role)) fail('Enter an email and staff role.');
    const code = crypto.randomBytes(24).toString('base64url');
    await db('wh_workspace','','POST',{id:'staff-invite-'+hashedKey(code),data:{email,role,createdBy:actor.sub,expiresAt:Date.now()+86400000,used:false}},true);
    return {code,expiresInHours:24};
  }

  async function consumeStaffInvite(code,email,role) {
    if(typeof code!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(code))fail('Staff invitation is invalid or expired.',403);
    const key='staff-invite-'+hashedKey(code);
    const filter='id=eq.'+key+'&data->>used=eq.false&data->>expiresAt=gt.'+Date.now();
    const [row]=await db('wh_workspace',filter+'&select=data');
    if(row?.data?.email!==email||row.data.role!==role)fail('Staff invitation is invalid or expired.',403);
    const updated=await db('wh_workspace',filter,'PATCH',{data:{...row.data,used:true,usedAt:Date.now()}});
    if(!updated.length)fail('Staff invitation is invalid or expired.',403);
  }

  async function signup(body) {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const requestedRole = body.role || 'student';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail('Enter a valid email address.');
    if (password.length < 12 || password.length > 128) fail('Use a password between 12 and 128 characters.');
    if (requestedRole === 'admin' || body.adminKey) fail('Sign in as a Teacher and open Settings to request Admin access.',403);
    if (!['teacher', 'student'].includes(requestedRole)) fail('Choose a valid account role.');
    if (requestedRole === 'teacher') await consumeStaffInvite(body.teacherKey,email,'teacher');
    const role = requestedRole;
    const created = await supabase('signup', 'POST', { email, password });
    const user = created.user || created;
    if (!user.id) fail('Account was created but could not be initialized. Contact the administrator.', 502);
    await supabase(`admin/users/${encodeURIComponent(user.id)}`, 'PUT', { app_metadata: { role } }, true);
    if (!created.access_token) return { pendingConfirmation: true, email };
    const authenticated = await supabase('token?grant_type=password', 'POST', { email, password });
    const savedRole = authenticated.user?.app_metadata?.role;
    if (savedRole !== role) fail('Account role could not be verified. Contact the administrator.', 403);
    return completePasswordLogin(authenticated,authenticated.user,role,body);
  }

  async function login(body) {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (body.adminKey) fail('Sign in as a Teacher and open Settings to request Admin access.',403);
    if (!email || !password) fail('Enter your email and password.');
    const result = await supabase('token?grant_type=password', 'POST', { email, password });
    const user = result.user || {};
    const role = user.app_metadata?.role || 'student';
    if (!user.id || !['teacher', 'student', 'admin'].includes(role)) fail('This account has no valid role.', 403);
    return completePasswordLogin(result,user,role,body);
  }

  async function completePasswordLogin(result,user,role,body){
    const verified=(user.factors||[]).some(f=>f.factor_type==='totp'&&f.status==='verified');
    if(role!=='student'||verified)return mfa.begin(result,user,role,body);
    return issueSession(user,role);
  }

  async function verifyMfa(body){
    const {user,pending}=await mfa.verify(body);
    const role=user.app_metadata?.role||'student';
    if(role!==pending.role)fail('Account permissions changed. Sign in again.',403);
    // A legacy MFA challenge must never elevate the account.
    if(pending.adminKey)fail('Sign in as a Teacher and open Settings to request Admin access.',403);
    if(role!=='student'&&user.app_metadata?.reasy_mfa!==true){
      await supabase(`admin/users/${encodeURIComponent(user.id)}`,'PUT',{app_metadata:{...user.app_metadata,reasy_mfa:true}},true);
      await db('wh_auth_sessions','user_id=eq.'+encodeURIComponent(user.id)+'&revoked_at=is.null','PATCH',{revoked_at:new Date().toISOString()});
      sessionCache.clear();
      staffRoleCache.delete(user.id);
    }
    return issueSession(user,role,true);
  }

  async function promoteToAdmin(body,event) {
    const actor=await requireUser(event,['teacher']);
    if(decode(bearer(event)).mfa!==true)fail('Two-step verification required. Sign in again.',401);
    await consumeBudget('admin-promotion:'+actor.sub,5,900);
    const response=await supabase('admin/users/'+encodeURIComponent(actor.sub),'GET',undefined,true);
    const user=response.user||response;
    if(user.id!==actor.sub||user.app_metadata?.role!=='teacher'||user.app_metadata?.reasy_mfa!==true||Date.parse(user.banned_until)>Date.now()||user.deleted_at)fail('Your account permissions changed. Sign in again.',401);
    await consumeStaffInvite(body.code,String(user.email||'').trim().toLowerCase(),'admin');
    const updatedResponse=await supabase('admin/users/'+encodeURIComponent(user.id),'PUT',{app_metadata:{...user.app_metadata,role:'admin',reasy_mfa:true}},true);
    const updated=updatedResponse.user||updatedResponse;
    if(updated.id!==user.id||updated.app_metadata?.role!=='admin')fail('Could not verify Admin access. Contact the administrator before retrying.',502);
    staffRoleCache.delete(user.id);
    for(const [sid,session] of sessionCache)if(session.user_id===user.id)sessionCache.delete(sid);
    await db('wh_auth_sessions','user_id=eq.'+encodeURIComponent(user.id)+'&revoked_at=is.null','PATCH',{revoked_at:new Date().toISOString()});
    console.info(JSON.stringify({event:'security_audit',action:'promoteToAdmin',actor:hashedKey(actor.sub),outcome:'success'}));
    return {promoted:true};
  }

  async function isActiveStudent(id){
    const record=await supabase('admin/users/'+encodeURIComponent(id),'GET',undefined,true);
    const user=record?.user||record;
    return user?.id===id&&(user.app_metadata?.role||'student')==='student'&&!user.deleted_at&&!(Date.parse(user.banned_until)>Date.now());
  }

  async function deleteAccount(body, event) {
    const actor = await requireUser(event, ['admin'], true);
    const {userId, confirmEmail, role} = body;
    if (typeof userId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(userId) ||
        typeof confirmEmail !== 'string' || !confirmEmail.trim()) fail('Chọn tài khoản và nhập email xác nhận.');
    if (userId === actor.sub) fail('Bạn đang sử dụng tài khoản này.', 403);
    await consumeBudget('delete-account:' + actor.sub, 20, 60);
    const path = 'admin/users/' + userId;
    const response = await supabase(path, 'GET', undefined, true);
    const target = response.user || response;
    const currentRole = target.app_metadata?.role || 'student';
    if (!['student', 'teacher'].includes(currentRole)) fail('Tài khoản này được bảo vệ.', 403);
    if (target.id !== userId || target.deleted_at || currentRole !== role ||
        target.email?.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
      fail('Thông tin tài khoản không khớp. Hãy kiểm tra lại email và vai trò.', 409);
    }

    // wh_auth_sessions references auth.users with ON DELETE CASCADE.
    await supabase(path, 'DELETE', {should_soft_delete:false}, true);
    for (const [sid, session] of sessionCache) {
      if (session.user_id === userId) sessionCache.delete(sid);
    }
    staffRoleCache.delete(userId);
    invalidateProfile(userId);
    console.info(JSON.stringify({event:'security_audit', action:'deleteAccount', actor:hashedKey(actor.sub), target:hashedKey(userId), outcome:'success'}));
    return {deleted:true};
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
        ...(isDemoStudent(user.app_metadata?.role||'student',user.email)?{demoStudent:true}:{}),
        createdAt: user.created_at || null,
        lastSignInAt: user.last_sign_in_at || null,
      })));
      if (rows.length < 1000) break;
    }
    return users;
  }

  async function legacyLogin(key) {
    fail('Use an email and password account.', 401);
  }

  async function changeStudentPassword(body,event){
    const u=await requireUser(event,['student']);
    await consumeBudget('password-change:'+u.sub,5,900);
    if(typeof body.currentPassword!=='string'||!body.currentPassword||body.currentPassword.length>128||typeof body.newPassword!=='string'||body.newPassword.length<12||body.newPassword.length>128||body.newPassword===body.currentPassword)fail('Enter your current password and a different new password (12–128 characters).');
    let verified;
    try{verified=await supabase('token?grant_type=password','POST',{email:u.email,password:body.currentPassword});}catch(error){if(error.status===401)fail('Current password is incorrect.');throw error;}
    if(verified.user?.id!==u.sub||!verified.access_token||(verified.user?.app_metadata?.role||'student')!=='student')fail('Account verification failed.',401);
    let access=verified.access_token;
    const account=await supabase('user','GET',undefined,false,access);
    if(account.id!==u.sub)fail('Account verification failed.',401);
    const factor=(account.factors||[]).find(f=>f.factor_type==='totp'&&f.status==='verified');
    if(factor){
      if(!/^\d{6}$/.test(String(body.code||'')))fail('Enter your six-digit authenticator code.');
      const path='factors/'+encodeURIComponent(factor.id);
      const challenge=await supabase(path+'/challenge','POST',{},false,access);
      let result;try{result=await supabase(path+'/verify','POST',{challenge_id:challenge.id,code:String(body.code)},false,access);}catch(error){if(error.status===401)fail('Authenticator code is incorrect.');throw error;}
      access=result.access_token;
      if(!access)fail('Verification failed.',401);
    }
    await supabase('user','PUT',{password:body.newPassword},false,access);
    await db('wh_auth_sessions','user_id=eq.'+encodeURIComponent(u.sub)+'&revoked_at=is.null','PATCH',{revoked_at:new Date().toISOString()});
    for(const [sid,session] of sessionCache)if(session.user_id===u.sub)sessionCache.delete(sid);
    return {changed:true};
  }

  async function logout(event) {
    const user = await requireUser(event);
    if (user.sid) {
      await db('wh_auth_sessions', `id=eq.${encodeURIComponent(user.sid)}&revoked_at=is.null`, 'PATCH', { revoked_at: new Date().toISOString() });
      sessionCache.delete(user.sid);
    }
    return { loggedOut: true };
  }

  return { requireUser, signup, login, verifyMfa, legacyLogin, logout, isActiveStudent, listUsers, deleteAccount, createStaffInvite, promoteToAdmin, changeStudentPassword, invalidateProfile };
};
