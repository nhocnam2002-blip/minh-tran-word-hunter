'use strict';

window.WhRoleUI = (() => {
  let authView = 'login';

  function login({ app, cat, api, notify, onAuthenticated, notice = '' }) {
    const signup = authView === 'signup';
    app.innerHTML = `<main class="login">
      <div class="panel hero" style="display:block">${cat}<div class="eyebrow">Word Hunter accounts</div>
        <h1>Welcome.</h1><p>Students can join the Exam Library. Teachers have full access.</p>
      </div>
      <div class="panel">
        <div class="row" style="margin-bottom:14px">
          <button type="button" class="${signup ? 'ghost' : 'primary'}" id="showLogin">Sign in</button>
          <button type="button" class="${signup ? 'primary' : 'ghost'}" id="showSignup">Create account</button>
        </div>
        ${notice ? `<div class="notice" role="status">${notice}</div>` : ''}
        <form id="accountForm">
          <label class="field"><span>Email</span><input type="email" id="accountEmail" autocomplete="email" maxlength="254" required></label>
          <label class="field"><span>Password</span><input type="password" id="accountPassword" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="12" maxlength="128" ${signup ? 'placeholder="At least 12 characters"' : ''} required></label>
          ${signup ? `<label class="field"><span>Confirm password</span><input type="password" id="confirmPassword" autocomplete="new-password" minlength="12" maxlength="128" required></label>
            <label class="field"><span>Account role</span><select id="signupRole"><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">Admin</option></select></label>
            <label class="field" id="teacherCodeField" hidden><span>Teacher setup code</span><input type="password" id="teacherCode" autocomplete="off"></label>
            <label class="field" id="adminCodeField" hidden><span>Admin setup code</span><input type="password" id="adminCode" autocomplete="off"></label>` : `<details style="margin-top:10px"><summary>Upgrade a Teacher account to Admin</summary><label class="field"><span>Admin setup code</span><input type="password" id="upgradeAdminCode" autocomplete="off"></label></details>`}
          <label class="checkline"><input type="checkbox" id="remember" checked> Remember this device</label>
          <button class="primary" style="width:100%;margin-top:12px">${signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <p class="muted" style="margin-top:12px">Teacher and Admin accounts require their private setup codes. Never share them with students.</p>
      </div>
    </main>`;

    document.querySelector('#showLogin').onclick = () => { authView = 'login'; login({ app, cat, api, notify, onAuthenticated, notice }); };
    document.querySelector('#showSignup').onclick = () => { authView = 'signup'; login({ app, cat, api, notify, onAuthenticated, notice }); };
    const role = document.querySelector('#signupRole');
    if (role) role.onchange = () => {
      const teacher = role.value === 'teacher';
      const admin = role.value === 'admin';
      document.querySelector('#teacherCodeField').hidden = !teacher;
      document.querySelector('#teacherCode').required = teacher;
      document.querySelector('#adminCodeField').hidden = !admin;
      document.querySelector('#adminCode').required = admin;
    };
    document.querySelector('#accountForm').onsubmit = async event => {
      event.preventDefault();
      const password = document.querySelector('#accountPassword').value;
      if (signup && password !== document.querySelector('#confirmPassword').value) return notify('Passwords do not match.');
      const payload = {
        email: document.querySelector('#accountEmail').value.trim(),
        password,
        ...(signup ? { role: role.value, teacherKey: document.querySelector('#teacherCode')?.value || '', adminKey: document.querySelector('#adminCode')?.value || '' } : { adminKey: document.querySelector('#upgradeAdminCode')?.value || '' }),
      };
      const button = event.submitter;
      button.disabled = true;
      try {
        const result = await api(signup ? 'signup' : 'login', payload);
        if (result.pendingConfirmation) return notify('Check your email to verify the account, then sign in.');
        if (!result.token) return notify('Account request completed. Contact your teacher if you cannot sign in.');
        const remember = document.querySelector('#remember').checked;
        if (remember) {
          localStorage.setItem('wh_token', JSON.stringify(result.token));
          sessionStorage.removeItem('wh_session');
        } else {
          localStorage.removeItem('wh_token');
          sessionStorage.setItem('wh_session', result.token);
        }
        await onAuthenticated(result);
      } catch (error) {
        notify(error.message || 'Could not sign in.');
      } finally {
        button.disabled = false;
      }
    };
  }

  function student({ app, cat, email, games, notice = '', page = 'exams', knowledgeHtml = '' }) {
    app.innerHTML = `<div class="layout">
      <aside><div class="brand"><small>Minh Tran Learning</small>WORD<br>HUNTER.</div>
        <div class="nav"><button class="${page === 'exams' ? 'active' : ''}" data-act="studentlibrary">▦ Exam Library</button><button class="${page === 'knowledge' ? 'active' : ''}" data-act="studentknowledge">▤ Knowledge Library</button></div>
        <div class="asidefoot">Signed in as Student<br>${email || 'Student'}<br>
          <button class="tiny ghost" style="color:white;margin-top:10px" data-act="logout">Sign out</button>
        </div>
      </aside>
      <main class="main"><div class="top"><div><div class="eyebrow">Student workspace <span class="tag">Student</span></div><h1>${page === 'knowledge' ? 'Knowledge Library' : 'Exam Library'}</h1></div>
        ${page === 'exams' ? '<button class="ghost" data-act="studentlibrary">Refresh</button>' : ''}</div>
        ${notice ? `<div class="notice" role="status">${notice}</div>` : ''}
        <div id="content">${page === 'knowledge' ? knowledgeHtml : `<div class="grid">${games.map(game => `<article class="panel"><span class="tag">Published</span>
          <h2 style="margin:13px 0 7px">${game.title}</h2><p>${game.type} · ${game.count || 0} questions · ${game.level || ''}</p>
          <button class="primary" data-act="takeactivity" data-id="${game.id}">Open activity</button></article>`).join('') || '<div class="empty">No activities have been assigned by your teacher yet.</div>'}</div>`}</div>
      </main>
    </div>`;
  }

  return { login, student, get view() { return authView; } };
})();
