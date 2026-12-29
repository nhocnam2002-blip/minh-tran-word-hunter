'use strict';

window.WhRoleUI = (() => {
  let authView = 'login';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

  const wordHunterThemes = [
    ['health', /\b(health|body|medicine|medical|disease|fitness|nutrition)\b/],
    ['education', /\b(people|society|social|education|school|learning|students)\b/],
    ['history', /\b(history|historical|culture|cultural|museum|heritage|ancient)\b/],
    ['economy', /\b(work|economy|economic|business|trade|finance|money)\b/],
    ['research', /\b(reasoning|research|evidence|argument|thinking|analysis)\b/],
    ['design', /\b(design|technology|engineering|process|innovation)\b/],
    ['time-space', /\b(time|space|location|movement|direction|travel|place|sequence)\b/],
    ['nature', /\b(nature|science|biology|environment|climate|animal|plants)\b/],
  ];

  function wordHunterCover(game) {
    const subject = [game.title, game.topic, game.folder].join(' ').toLowerCase();
    const theme = wordHunterThemes.find(([, pattern]) => pattern.test(subject))?.[0] || 'language';
    return `<div class="read-cover word-hunter-cover" aria-hidden="true">
      <span class="read-cover-placeholder">📖</span>
      <img src="/word-hunter-covers/${theme}.webp" alt="" width="320" height="320" loading="lazy" decoding="async">
    </div>`;
  }

  function login({ app, cat, api, notify, onAuthenticated, notice = '' }) {
    const signup = authView === 'signup';
    app.innerHTML = `<main class="login">
      <div class="panel hero login-welcome"><div class="login-mascot">${cat}</div><img class="reasy-logo login-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291">
        <h1>Welcome.</h1><p>Your Journey to Become a Reading Warrior</p>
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
            <label class="field"><span>Account role</span><select id="signupRole"><option value="student">Student</option><option value="teacher">Teacher</option></select></label>
            <label class="field" id="teacherCodeField" hidden><span>Teacher invitation code</span><input type="password" id="teacherCode" autocomplete="off"></label>` : ''}
          <label class="checkline"><input type="checkbox" id="remember" checked> Remember this device</label>
          <button class="primary" style="width:100%;margin-top:12px">${signup ? 'Create account' : 'Sign in'}</button>
        </form>
      </div>
    </main>`;

    document.querySelector('#showLogin').onclick = () => { authView = 'login'; login({ app, cat, api, notify, onAuthenticated, notice }); };
    document.querySelector('#showSignup').onclick = () => { authView = 'signup'; login({ app, cat, api, notify, onAuthenticated, notice }); };
    const role = document.querySelector('#signupRole');
    if (role) role.onchange = () => {
      const teacher = role.value === 'teacher';
      document.querySelector('#teacherCodeField').hidden = !teacher;
      document.querySelector('#teacherCode').required = teacher;
    };
    document.querySelector('#accountForm').onsubmit = async event => {
      event.preventDefault();
      const password = document.querySelector('#accountPassword').value;
      if (signup && password !== document.querySelector('#confirmPassword').value) return notify('Passwords do not match.');
      const payload = {
        email: document.querySelector('#accountEmail').value.trim(),
        password,
        ...(signup ? { role: role.value, teacherKey: document.querySelector('#teacherCode')?.value || '' } : {}),
      };
      const button = event.submitter;
      button.disabled = true;
      try {
        const remember = document.querySelector('#remember').checked;
        let result = await api(signup ? 'signup' : 'login', {...payload,remember});
        if (result.pendingConfirmation) return notify('Check your email to verify the account, then sign in.');
        if(result.mfaRequired)result=await verifyMfaScreen(app,api,result,remember,notify);
        if (!result.session) return notify('Account request completed. Contact your teacher if you cannot sign in.');
        await onAuthenticated(result, remember);
      } catch (error) {
        notify(error.message || 'Could not sign in.');
      } finally {
        button.disabled = false;
      }
    };
  }

  function verifyMfaScreen(app,api,challenge,remember,notify){
    return new Promise((resolve,reject)=>{
      app.innerHTML='<main class="login"><section class="panel hero"><h1>Two-step verification</h1><p>Use your authenticator app to verify this account.</p></section><section class="panel"><div id="mfaSetup"></div><form id="mfaForm"><label class="field"><span>6-digit code</span><input id="mfaCode" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="primary" style="width:100%">Verify and sign in</button></form><button id="mfaCancel" class="ghost" style="margin-top:12px">Back to sign in</button></section></main>';
      if(challenge.setup){
        const setup=document.querySelector('#mfaSetup');
        const message=document.createElement('p');message.textContent='Add Reasy in Google Authenticator or another TOTP app using the QR code or setup key below. Save access to your authenticator.';
        setup.append(message);
        const qr=challenge.setup.qrCode;
        if(typeof qr==='string'&&qr.startsWith('data:image/svg+xml;')){
          const img=document.createElement('img');img.src=qr;img.alt='Authenticator setup QR code';img.width=180;img.height=180;setup.append(img);
        }
        const label=document.createElement('label');label.className='field';label.textContent='Setup key';
        const key=document.createElement('input');key.value=challenge.setup.secret;key.readOnly=true;label.append(key);setup.append(label);
      }
      document.querySelector('#mfaCancel').onclick=()=>{location.reload();reject(Error('Verification cancelled.'));};
      document.querySelector('#mfaForm').onsubmit=async event=>{
        event.preventDefault();
        event.submitter.disabled=true;
        try{
          const result=await api('verifyMfa',{pending:challenge.pending,code:document.querySelector('#mfaCode').value,remember});
          if(!result.session)throw Error('Verification failed.');
          resolve(result);
        }catch(error){notify(error.message);event.submitter.disabled=false;}
      };
      document.querySelector('#mfaCode').focus();
    });
  }

  const libraryIcons = {
    hunter: icon('<path d="M5 3Q23 1 21 19M5 3l3 13 13 3M4 20 20 4m-6 0h6v6"/>'),
    escape: icon('<circle cx="16" cy="8" r="5"/><path d="m12.5 11.5-9 9H2v-4l3-3h3v-3l4.5-4.5"/>'),
    strike: icon('<path d="M5 12V7a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6c0 3-2 5-4 6v2H9v-4l-4-3a3 3 0 0 1 0-4l2-2a2 2 0 0 1 3 0l3 3"/><path d="M9 7v2m4-3v4m4-2v4"/>'),
    books: icon('<rect x="4" y="3" width="16" height="5" rx="1"/><rect x="2" y="9.5" width="18" height="5" rx="1"/><rect x="5" y="16" width="17" height="5" rx="1"/><path d="M7 3v5m8 1.5v5m-7 1.5v5"/>'),
    exams: icon('<path d="M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 12l2 2 4-4"/><rect x="9" y="3" width="6" height="4" rx="1"/>'),
    knowledge: icon('<path d="M12 6v14m0-14c-3-2-6-3-10-2v14c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2z"/>'),
    history: icon('<path d="M3 3v5h5M3.8 8A9 9 0 1 1 3 14M12 7v5l3 2"/>'),
    progress: icon('<path d="M12 22a7 7 0 0 0 7-7c0-5-4-7-6-12-1 4-5 6-5 10-1-1-1-2-1-3-1 1-2 3-2 5a7 7 0 0 0 7 7zM12 22a3 3 0 0 0 3-3c0-2-2-3-3-5-1 2-3 3-3 5a3 3 0 0 0 3 3z"/>'),
    feedback: icon('<path d="M21 5H3v13h4v4l5-4h9zM8 10h8m-8 4h5"/>'),
    scan: icon('<path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4m4-8h10M7 12h10M7 16h7"/>'),
    play: icon('<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>')
  };
  function icon(path) {
    return `<svg width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" style="vertical-align:-.2em;margin-inline-end:.35em">${path}</svg>`;
  }
  let examQuery='';
  const searchText=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  function student({ app, email, games, categoryHtml, emptyMessage, notice = '', page = 'exams', language='en', decoderEnabled=false, demoStudent=false, knowledgeHtml = '', starredHtml = '', historyHtml = '', milestonesHtml = '', feedbackHtml = '' }) {
    const vi=language==='vi',t={classroom:vi?'Lớp học của tôi':'My Classrooms',history:vi?'Lịch sử':'History',feedback:vi?'Phản hồi':'Feedback',settings:'Home',workspace:vi?'Không gian học tập':'Student workspace',student:vi?'Học sinh':'Student',logout:vi?'Đăng xuất':'Sign out',refresh:vi?'Làm mới':'Refresh',display:vi?'Giao diện & ngôn ngữ':'Display & language',search:vi?'Tìm bài trong Word Hunter':'Search Word Hunter',placeholder:vi?'Tên bài, chủ đề hoặc thư mục':'Activity, topic or folder',noMatch:vi?'Không tìm thấy bài phù hợp.':'No matching activities.',published:vi?'Đã phát hành':'Published',completed:vi?'✓ Hoàn thành':'✓ Completed',questions:vi?'câu hỏi':'questions',play:vi?'Bắt đầu':'Play'};
    const pages=[
      ['settings','studentsettings','<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M3 10 12 3l9 7v11h-7v-7h-4v7H3Z"/></svg>',t.settings],
      ['exams','studentlibrary',libraryIcons.hunter,'Word Hunter'],
      ['scanning','studentscanning',libraryIcons.scan,'Scanning Zone'],
      ['readingStudio','studentreadingstudio',libraryIcons.knowledge,'Reading Studio'],
      ['readingEscape','studentreadingescape',libraryIcons.escape,'Escape Room'],
      ['decision','studentdecision',libraryIcons.strike,'Critical Strike'],
      ['battlefield','studentbattlefield','⚔ ','Battlefield'],
      ...(decoderEnabled?[['decoder','studentdecoder','⌕ ','Decoding Lab']]:[]),
      ['classroom','studentclassroom','▣ ',t.classroom],
      ['knowledge','studentknowledge',libraryIcons.books,'Knowledge Library'],
      ['starred','studentstars','★ ','Starred Zone'],
      ['history','studenthistory',libraryIcons.history,t.history],
      ['feedback','studentfeedback',libraryIcons.feedback,t.feedback],
    ];
    const content={adventure:'<p class="adventure-landing" role="status">'+(vi?'Đang tải Reasy Island 3D…':'Loading Reasy Island 3D…')+'</p>',decoder:'<div id="decoderApp"></div>',classroom:'<div id="classroomApp"></div>',knowledge:knowledgeHtml,starred:starredHtml,history:historyHtml,settings:'<div id="studentSettingsApp"></div>',feedback:feedbackHtml,scanning:'<div id="scanningZone"></div>',readingStudio:'<div id="readingApp"></div>',readingEscape:'<div id="readingApp"></div>',decision:'<div id="decisionApp"></div>',battlefield:'<div id="battlefieldApp"></div>'};
    app.innerHTML = `<div class="layout" lang="${vi?'vi':'en'}">
      <aside>${window.WhDashboard.toggleButton()}<div class="brand"><small>Minh Tran Learning</small><img class="reasy-logo sidebar-logo" src="/reasy-sidebar-logo.webp" alt="Reasy" width="588" height="237"></div>
        <div class="nav">${pages.map(([key,action,iconHtml,label])=>`<button type="button" title="${esc(label)}" aria-label="${esc(label)}" class="${page===key?'active':''}" data-act="${action}">${window.WhDashboard.navContent(iconHtml,label)}</button>`).join('')}</div>
        <div class="asidefoot"><small>${esc(email || 'Student')}</small><br>
          <button class="tiny ghost" style="color:white;margin-top:10px" data-act="logout">${t.logout}</button>
        </div>
      </aside>
      <main class="main"><div class="top"><div><div class="eyebrow">${t.workspace} <span class="tag">${demoStudent?(vi?'Học sinh mẫu':'Demo student'):t.student}</span></div><h1>${pages.find(([key])=>key===page)?.[3]||(page==='adventure'?'Reasy Island':page==='settings'?t.settings:'Word Hunter')}</h1></div>
        ${page==='exams'?`<button class="ghost" data-act="studentlibrary">${t.refresh}</button>`:page==='settings'?`<button class="ghost" data-act="studentexperience">${t.display}</button>`:''}</div>
        ${notice ? `<div class="notice" role="status">${notice}</div>` : ''}
        <div id="content">${page !== 'exams' ? content[page] : `${categoryHtml}<label class="field scan-search"><span>${t.search}</span><input type="search" id="examSearch" placeholder="${t.placeholder}"></label><div class="grid read-illustrated-grid word-hunter-grid">${games.map(game => `<article class="panel exam-card read-illustrated-test">${wordHunterCover(game)}<div class="read-illustrated-content"><div class="read-card-badges"><span class="tag">${t.published}</span>${game.completed?`<span class="tag completed-tag">${t.completed}</span>`:''}</div>
          <h2>${esc(String(game.title||'').replaceAll('&amp;', '&').replace(/^Boost Your Vocabulary\s*·\s*/i, ''))}</h2><p>${esc(game.type)} · ${Number(game.count)||0} ${t.questions} · ${esc(game.level || '')}</p>
          <div class="read-actions"><button class="primary" data-act="takeactivity" data-id="${esc(game.id)}">${libraryIcons.play}${t.play}</button></div></div></article>`).join('') || `<div class="empty">${emptyMessage}</div>`}</div><p class="empty" data-exam-no-match hidden role="status">${t.noMatch}</p>`}</div>
      </main>
    </div>`;
    if(page==='exams'){
      const grid=app.querySelector('.word-hunter-grid');
      grid.addEventListener('error',event=>{
        if(event.target.matches?.('.word-hunter-cover img'))event.target.remove();
      },true);
      const input=app.querySelector('#examSearch');
      const cards=[...app.querySelectorAll('.exam-card')];
      const entries=cards.map((card,index)=>({card,text:searchText([card.querySelector('h2').textContent,games[index].topic,games[index].folder,games[index].type].join(' '))}));
      const filter=()=>{
        examQuery=input.value;
        const words=searchText(examQuery).trim().split(/\s+/);
        let shown=0;
        for(const {card,text} of entries){
          card.hidden=!window.WhCoreUtils.matchesCatalog(text,examQuery);
          if(!card.hidden)shown++;
        }
        app.querySelector('[data-exam-no-match]').hidden=!cards.length||Boolean(shown);
      };
      input.value=examQuery;
      input.addEventListener('input',filter);
      filter();
    }
  }

  return { login, student, libraryIcons, wordHunterCover, get view() { return authView; } };
})();
