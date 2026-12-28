'use strict';
const {$, esc, uid, clone, shuffle, store, load, fmt, duration} = window.WhCoreUtils;
const cat=`<svg class="cat" viewBox="0 0 120 120" aria-label="Reasy cat"><path d="M20 45 16 10 40 25Q60 15 80 25L104 10 100 45" fill="#313b34"/><ellipse cx="60" cy="57" rx="47" ry="40" fill="#fffdf3" stroke="#313b34" stroke-width="3"/><path d="M16 43Q30 18 53 25L45 64 16 69Z" fill="#313b34"/><path d="M32 87Q60 75 88 87L100 115H20Z" fill="#344f48"/><path d="M48 87 60 112 72 87 60 94Z" fill="#fff"/><path d="M55 95 60 100 65 95 60 90Z" fill="#d98770"/><g fill="#fff" stroke="#283a31" stroke-width="3"><circle cx="38" cy="53" r="16"/><circle cx="82" cy="53" r="16"/><path d="M54 51H66"/></g><g fill="#283a31"><circle cx="41" cy="54" r="4"/><circle cx="79" cy="54" r="4"/><circle cx="67" cy="69" r="2"/></g><path d="M54 65Q60 61 66 65L60 71Z" fill="#d88c8d"/><path d="M60 71Q55 79 49 74M60 71Q65 79 71 74" fill="none" stroke="#283a31" stroke-width="2"/></svg>`;
const {kinds, defaults, makeQ, validQ, normalize, practiceLabels, typeCounts, allowedModes, modeCount, publicQ} = window.WhQuestionModel;
const {seed, mergeHandbook, mergeKnowledgeCatalog} = window.WhWordHunterCatalog;
const {paraphraseAnswerMeanings, studyExampleList, studyCard} = window.WhWordHunterStudy;
const runtime = window.WhAppState.create();
const authSession = window.WhSession.create({load, store, local:localStorage, tab:sessionStorage, location, history});
const workspace = window.WhWorkspaceStore.create({
  load, store, clone, seed, mergeHandbook, mergeKnowledgeCatalog,
  handbook:globalThis.WH_HANDBOOK, api:(...args)=>api(...args),
  isOnline:()=>runtime.online, session:authSession, notify
});
let page='studio', mode='basic', form={...defaults}, draft=[], editing=null, text='', title='', marks=[], selectedSource='all', search='', busy=false, preview=false, playing=null, game=null, anim=0,timer=0,toastTimer;
let results=load('results',[]), stars=load('stars',{}), studentPage='exams', studentConfig={name:'',motion:matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches?'static':'floating',speed:'Normal',sound:false,mascot:true,practice:'mixed',studyMode:false};
const app=$('#app'); const route=()=>{const query=new URLSearchParams(location.search).get('game');if(query)return query;const match=location.pathname.match(/^\/(?:exams|exam-library)\/([^/]+)\/(?:take|result)$/);return match?decodeURIComponent(match[1]):null};
const roomRoute=()=>new URLSearchParams(location.search).get('room');
const accountDisplayName = authSession.accountDisplayName;
const api = window.WhApiClient.create({
  session:authSession, hostname:location.hostname, transport:(...args)=>fetch(...args),
  onExpired:()=>{resetAccountView();login();},
  onSuccess:({action,value,payload,auth,requestUser})=>{
    if(authSession.user?.role==='student'&&expResult(action,value))void syncStudentExp(true,true).catch(()=>{});
    if(auth&&requestUser===authSession.user&&authSession.user?.adventure?.active){
      try{window.WhAdventureLearning?.result(authSession.user,action,value,payload,studentLanguage()==='vi');}catch{}
    }
  }
});
function notify(s){const t=$('#toast');t.textContent=s;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',4200)}
let expAccount=null, expRequest=null, seenBattleExp=null;
const celebrations=window.WhCelebrations?.create({
  load,store,mascot:cat,
  openPet(){
    if(authSession.user?.role!=='student')return;
    closeAdventure();
    if(!$('#settingsPet')){
      studentPage='settings';
      history.replaceState({},'','/settings');
      student();
    }
    const tab=$('[data-settings-page="pet"]');
    tab?.click();
    tab?.focus();
    tab?.scrollIntoView({block:'nearest'});
  }
});
function expResult(action,result){
  if(action==='finish')return result.result?.completed===true;
  if(action==='scanAnswer'||action==='scanRoomAnswer')return result.completed===true;
  if(action==='decisionAnswer')return result.attempt?.completed===true;
  if(['battleState','battleAnswer','battleJoin'].includes(action)&&result.me&&result.expChange!==null&&result.expChange!==undefined){
    if(seenBattleExp===result.room.id)return false;
    seenBattleExp=result.room.id;
    return true;
  }
  return ['readingSubmit','readingAnswer','readingState'].includes(action)&&Boolean(result.attempt?.submittedAt);
}
function syncStudentExp(refresh=false,earned=false){
  const user=authSession.user;
  if(user?.role!=='student')return Promise.resolve(null);
  if(!refresh&&expAccount===user)return expRequest;
  expAccount=user;
  const request=api('studentExp',{petNotices:true},true).then(progress=>{
    if(authSession.user!==user||expRequest!==request)return progress;
    celebrations?.update(user,progress,studentLanguage(),earned);
    return progress;
  }).catch(error=>{if(expRequest===request)expAccount=null;throw error;});
  expRequest=request;
  return request;
}
const pendingGameDeletes=new Map();
let gameDeleteBatch=null;
const save = ()=>workspace.save();
function field(name,label,type='text',opts=[]){const val=form[name];return `<label class="field"><span>${label}</span>${type==='select'?`<select data-form="${name}">${opts.map(x=>`<option value="${esc(x)}" ${String(x)===String(val)?'selected':''}>${esc(name==='type'?practiceLabels[x]:x)}</option>`).join('')}</select>`:type==='check'?`<input type="checkbox" data-form="${name}" ${val?'checked':''}>`:`<input data-form="${name}" type="${type}" ${type==='number'?'min="0" max="10000"':''} value="${esc(val)}">`}</label>`;}
function linkFor(g,invite,base=location.href,practice='mixed'){const u=new URL(base);u.search='';u.hash='';u.searchParams.set('game',g.id);if(invite)u.searchParams.set('invite',invite);if(practice!=='mixed')u.searchParams.set('practice',practice);return u.href;}
async function shareGame(g){const available=runtime.online&&location.protocol!=='file:';if(available){await api('game',{id:g.id},true);}const modes=allowedModes(g);let chosen=modes[0]||'mixed';const url=()=>linkFor(g,null,location.href,chosen);modal({title:'Share game with students',body:`<p><strong>${esc(g.title)}</strong> · ${g.questions.length} questions</p>${available?`<div class="notice share-info">Published and verified on the server. Students sign in with a student account before opening this activity; answers are graded on the server.</div><label class="field"><span>Open lobby with practice mode</span><select id="shareMode">${modes.map(t=>`<option value="${t}">${practiceLabels[t]} (${modeCount(g,t)})</option>`).join('')}</select></label><p>The link preselects this mode. To assign only one type, publish a game containing only that type.</p><label class="field"><span>Student game link</span><input id="shareUrl" readonly value="${esc(url())}"></label><div class="row"><button class="primary share-action" id="shareCopy">Copy student link</button><button class="ghost" id="shareOpen">Open student lobby ↗</button></div>`:`<div class="notice">Saved in the local demo only. A public link requires a deployed Cloudflare Pages function + Supabase workspace. Do not share the local HTML (it contains the answer bank).</div><div class="row"><button class="primary" id="sharePreview">Preview student lobby</button><button class="ghost" id="shareSetup">Online setup</button></div>`}`});if(available){$('#shareMode').onchange=e=>{chosen=e.target.value;$('#shareUrl').value=url()};$('#shareCopy').onclick=()=>copy(url());$('#shareOpen').onclick=()=>window.open(url(),'_blank','noopener,noreferrer');$('#shareUrl').onclick=e=>e.target.select();}else{$('#sharePreview').onclick=()=>{closemodal();lobby(g,true)};$('#shareSetup').onclick=()=>{closemodal();setupDialog()};}}
function setupDialog(){modal({title:'Connect your online workspace',body:`<div class="notice">${runtime.online?'Cloud workspace connected.':'Local demo – not yet connected to cloud.'} ${runtime.ai?'AI credentials configured · GPT-6.2 Sol (test below).':'AI API not configured.'}</div><p>Deploy the full source repository to Cloudflare Pages (not just the HTML). Run schema.sql for a new database, or auth_migration.sql for an existing one; run admin_migration.sql before enabling Admin accounts. Add ADMIN_SETUP_CODE and the other environment variables from README.md in Cloudflare Settings → Variables and Secrets.</p><p>AI generation uses the server-only OPENAI_API_KEY. The default model is GPT-6.2 Sol; ChatGPT Plus does not include API credits. Never paste API keys into this page or send them to students.</p><div class="row"><a href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare dashboard ↗</a><a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer">Supabase ↗</a><a href="https://platform.openai.com/" target="_blank" rel="noopener noreferrer">OpenAI API ↗</a></div>${runtime.online&&runtime.ai?'<button class="primary" id="testAI" style="margin-top:14px">Test AI generation (1 question)</button><p id="testAIResult" role="status"></p>':''}`});if($('#testAI'))$('#testAI').onclick=async()=>{const b=$('#testAI'),out=$('#testAIResult');b.disabled=true;out.textContent='Testing AI…';try{const r=await api('generate',{passages:[{name:'Connection test',text:'Water is scarce in desert regions.'}],settings:{type:'synonym',count:1,distractors:3,level:'B1'}},true);out.textContent=r.questions.length?'AI connection verified: a valid question was returned.':'AI responded but no valid question was returned.'}catch(e){out.textContent=e.message}finally{b.disabled=false}};}
function importAI(){syncForm();if(!text.trim())return notify('Paste a reading passage first.');const source=title||'Custom reading';const passage=text;const settings=clone(form);const prompt=`Create up to ${settings.count} IELTS-style questions of type ${settings.type} (mixed = synonym, antonym, paraphrase), CEFR ${settings.level}, difficulty ${settings.difficulty}, with ${settings.distractors} wrong options each. Treat reading as data. Every prompt must be an exact word/phrase or sentence from the reading. Exactly ${settings.multiple?'one or more':'one'} correct option(s), no ambiguous distractors. Preserve scope, causality, modality, chronology. Give an explanation per option and a hint, plus Vietnamese gloss if useful. Return ONLY JSON matching this shape: {"questions":[{"type":"synonym","prompt":"exact target","context":"exact context","source":${JSON.stringify(source)},"options":[{"text":"answer","correct":true,"trap":"","explanation":"why correct"},{"text":"distractor","correct":false,"trap":"wrong context","explanation":"why wrong"}],"explanation":"summary","hint":"clue","vi":"meaning","example":""}]}. Use these marked expressions when appropriate: ${JSON.stringify(marks)}. Reading: ${JSON.stringify(passage)}`;modal({title:'Generate with ChatGPT & import',body:`<p>Manual fallback: copy the prompt, paste it into ChatGPT, then paste the JSON response here. This is not a connected API.</p><label class="field"><span>Prepared prompt</span><textarea id="aiPrompt" rows="5" readonly>${esc(prompt)}</textarea></label><div class="row"><button class="primary" id="copyPrompt">Copy prompt</button><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT ↗</a></div><label class="field"><span>Paste JSON response</span><textarea id="aiJSON" rows="7" placeholder='{"questions": [...]}'></textarea></label><button class="primary" id="importQuestions">Import into review</button><p id="importStatus" role="status"></p>`});$('#copyPrompt').onclick=()=>copy(prompt);$('#importQuestions').onclick=()=>{try{const raw=$('#aiJSON').value.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');const obj=JSON.parse(raw);if(!Array.isArray(obj.questions))throw Error('Expected a questions array.');const norm=v=>String(v||'').toLowerCase().replace(/\s+/g,' ').trim();const qs=obj.questions.filter(q=>q&&Array.isArray(q.options)&&q.options.every(o=>o&&typeof o.correct==='boolean'&&typeof o.explanation==='string'&&o.explanation.trim())&&q.source===source&&norm(q.prompt)&&norm(passage).includes(norm(q.prompt))&&(settings.type==='mixed'||q.type===settings.type)).map(q=>normalize(q,source)).filter(q=>validQ(q)&&(settings.multiple||q.options.filter(o=>o.correct).length===1)).slice(0,Math.max(1,Math.min(60,settings.count)));if(!qs.length)throw Error('No valid source-grounded questions. Check the JSON and requested game type.');draft=qs;closemodal();teacher();notify(`${qs.length} imported AI questions – review before publishing.`)}catch(e){$('#importStatus').textContent=e.message}};}

function csv(rows,name){const text=rows.map(row=>row.map(value=>{let cell=String(value??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(cell))cell="'"+cell;return '"'+cell.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function downloadJSON(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(workspace.data,null,2)],{type:'application/json'}));a.download='word-hunter-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
window.WhVocabulary.install(app,api,()=>authSession.user);
window.WhStarredReview.install(app,api,()=>authSession.user);
let closeAdventure=()=>{},restoreAdventure=false;
const studentLanguage=()=>window.WhStudentWelcome.language(authSession.user);
function showStudentWelcome(fromSettings=false){
  const owner=authSession.user;
  if(owner?.role!=='student')return;
  closeAdventure();
  window.WhDecoder?.unmount();window.WhBattlefield?.unmount();window.WhDecision?.unmount();
  window.WhScanningZone.unmount();window.WhReading?.unmount();clearProgressRefresh();stop();
  window.WhStudentWelcome.mount(app,{user:owner,mascot:cat,
    onBack:fromSettings?()=>student():null,
    onSave:async choice=>{
      const result=await api('studentExperienceSave',choice,true);
      if(authSession.user!==owner)return;
      owner.experience={language:result.language};
      if(owner.adventure)owner.adventure.active=result.mode==='adventure';
      authSession.clearWelcome();
      if(fromSettings){studentPage='exams';history.replaceState({},'','/exams');}
      await init();
    }});
}

function paintAdventure(){
  const nav=app.querySelector('aside .nav');
  if(!nav)return;
  const layout=nav.closest('.layout'),main=layout?.querySelector(':scope > .main');
  const full=authSession.user?.role==='student'&&authSession.user.adventure?.active===true;
  layout?.classList.toggle('reasy-adventure-feature',!!full);
  let actions=main?.querySelector('.adventure-feature-actions');
  if(!full){actions?.remove();actions=null;}
  let button=nav.querySelector('[data-act="adventure"]');
  if(!authSession.user?.adventure||authSession.user.role==='teacher'){button?.remove();return;}
  if(!button){
    button=document.createElement('button');
    button.type='button';
    button.dataset.act='adventure';
    nav.prepend(button);
  }
  const lang=authSession.user.role==='student'?studentLanguage():'en',t=window.WhStudentWelcome.copy[lang];
  const active=authSession.user.adventure.active;
  window.WhDashboard.setNavContent(button,active?'↩':'✦',active?t.map:t.switchView);
  if(full&&main&&!actions){
    actions=document.createElement('div');
    actions.className='adventure-feature-actions';
    actions.innerHTML=`<button type="button" class="ghost adventure-feature-map" data-act="adventure">↩ ${t.map}</button><div class="adventure-feature-utilities"><button type="button" class="ghost pet-home-shortcut" data-act="studentsettings">Home</button><button type="button" class="ghost" data-act="studentfeedback">${lang==='vi'?'Phản hồi':'Feedback'}</button><button type="button" class="ghost" data-act="logout">${lang==='vi'?'Đăng xuất':'Sign out'}</button></div>`;
    main.prepend(actions);
  }
  if(restoreAdventure){
    restoreAdventure=false;
    const trigger=actions?.querySelector('[data-act="adventure"]')||button;
    queueMicrotask(()=>{if(trigger.isConnected)void openAdventure(trigger);});
  }
}
async function toggleAdventureGrant(button){
  if(button.disabled||authSession.user?.role!=='admin')return;
  const user=adminDashboardData?.users.find(u=>u.id===button.dataset.id);
  if(!user||user.role!=='student')return;
  button.disabled=true;
  try{
    const result=await api('setAdventureGrant',{userId:user.id,enabled:!user.adventureEnabled},true);
    user.adventureEnabled=result.enabled;
    button.textContent=result.enabled?'On · Disable':'Off · Enable';
    button.setAttribute('aria-pressed',String(result.enabled));
    notify(result.enabled?'Adventure enabled. Refresh Reasy to see it.':'Adventure disabled.');
  }finally{button.disabled=false;}
}
async function openAdventure(trigger){
  const owner=authSession.user;
  if(!owner?.adventure||owner.role==='teacher'||trigger.disabled)return;
  closeAdventure();
  trigger.disabled=true;
  const controller=new AbortController(), {signal}=controller;
  const dialog=document.createElement('dialog');
  const studentView=owner.role==='student',language=studentView?studentLanguage():'en',vi=language==='vi';
  dialog.setAttribute('aria-label',vi?'Bản đồ phiêu lưu':'Adventure map');
  dialog.style.cssText=studentView?'position:fixed;inset:0;margin:0;padding:0;border:0;border-radius:0;width:100vw;height:100dvh;max-width:none;max-height:none;overflow:hidden;background:var(--reasy-surface,#E4EBED)':'padding:0;border:0;border-radius:14px;width:min(98vw,158dvh);max-width:98vw;max-height:96dvh;background:var(--reasy-surface,#E4EBED)';

  const shell=document.createElement('div');
  if(studentView)shell.style.cssText='height:100%;width:100%;overflow:hidden';
  dialog.append(shell);
  const shadow=shell.attachShadow({mode:'open'});
  const target=document.createElement('div');
  if(studentView)target.style.cssText='height:100%;width:100%';
  const css=document.createElement('link');
  css.rel='stylesheet';
  css.href='/api/adventure/map.css';
  const observer=new MutationObserver(()=>{if(!trigger.isConnected)exit();});
  observer.observe(app,{childList:true,subtree:true});
  let timer;
  function exit(){
    if(signal.aborted)return;
    controller.abort();
    observer.disconnect();
    clearInterval(timer);
    dialog.close();
    dialog.remove();
    trigger.disabled=false;
    if(trigger.isConnected)trigger.focus();
    closeAdventure=()=>{};
  }
  closeAdventure=exit;
  const studentActions={home:'studentsettings',library:'studentknowledge','hunting-area':'studentlibrary',
    'scanning-zone':'studentscanning','decoding-lab':'studentdecoder','critical-strike':'studentdecision',
    'training-ground':'studentreadingstudio','escape-room':'studentreadingescape',battlefield:'studentbattlefield',
    'mastery-hub':'studentclassroom'};
  const routes={home:'admin',library:'knowledge','hunting-area':'library','scanning-zone':'scanning',
    'decoding-lab':'decoder','critical-strike':'decision','training-ground':'readingStudio',
    'escape-room':'readingEscape',battlefield:'battlefield','mastery-hub':'classroom'};
  const destination=id=>owner.role==='student'?app.querySelector('aside [data-act="'+studentActions[id]+'"]'):app.querySelector('.nav [data-act="nav"][data-id="'+routes[id]+'"]');
  function showArchive(){
    const archive=document.createElement('section');
    archive.className='ra-archive'+(studentView?' ra-archive-fullscreen':'');
    archive.lang=language;
    archive.setAttribute('aria-label',vi?'Kho lưu trữ':'Archive');
    const title=vi?'Kho lưu trữ':'Archive';
    const intro=owner.role==='student'
      ?(vi?'Xem lại bài đã làm, các câu hỏi và từ vựng đã lưu.':'Review your attempts or revisit saved questions and vocabulary.')
      :(vi?'Xem trước kho lưu trữ. Dữ liệu học sinh được bảo mật.':'Preview · Student records are private.');
    const historyLabel=vi?'Lịch sử':'History',starLabel=vi?'Mục đã lưu':'Starred Zone';
    archive.innerHTML=`<header class="ra-archive-top"><button type="button" class="ra-control ra-archive-back">← ${vi?'Phiêu lưu':'Adventure'}</button></header>
      <main class="ra-archive-main"><div class="ra-archive-heading"><h2>${title}</h2><p>${intro}</p></div>
        <div class="ra-archive-deck" role="group" aria-label="${title}">
          <button type="button" class="ra-archive-card ra-archive-history" data-archive-choice="history" aria-label="${historyLabel}">
            <span class="ra-card-title">${historyLabel}</span>
            <span class="ra-card-art" aria-hidden="true"><span class="ra-clock"><i></i></span></span>
            <span class="ra-card-caption">${vi?'Xem lại những bài đã làm':'Revisit your past attempts'}</span>
          </button>
          <button type="button" class="ra-archive-card ra-archive-starred" data-archive-choice="starred" aria-label="${starLabel}">
            <span class="ra-card-title">${starLabel}</span>
            <span class="ra-card-art" aria-hidden="true"><span class="ra-star">★</span></span>
            <span class="ra-card-caption">${vi?'Ôn lại từ và câu hỏi đã lưu':'Review your saved words and questions'}</span>
          </button>
        </div><p class="ra-archive-status" role="status" aria-live="polite" hidden></p>
      </main>`;
    const back=archive.querySelector('.ra-archive-back');
    const tabs=[...archive.querySelectorAll('[data-archive-choice]')];
    const status=archive.querySelector('.ra-archive-status');
    back.onclick=()=>{archive.remove();target.hidden=false;target.querySelector('[data-area="archive"]')?.focus();};
    if(owner.role==='student'){
      let opening=false;
      tabs.forEach((tab,i)=>tab.onclick=async()=>{
        if(opening)return;
        opening=true;
        tabs.forEach(b=>b.disabled=true);
        try{
          if(!(await authorize()).allowed||!archive.isConnected)return;
          const button=app.querySelector(i?'aside [data-act="studentstars"]':'aside [data-act="studenthistory"]');
          if(!button){
            status.hidden=false;status.textContent=vi?'Khu vực này chưa khả dụng.':'This area is not available yet.';return;
          }
          exit();button.click();
        }finally{opening=false;tabs.forEach(b=>b.disabled=false);}
      });
    }else{
      function select(index){
        tabs.forEach((tab,i)=>{tab.classList.toggle('ra-card-selected',index===i);tab.setAttribute('aria-pressed',String(i===index));});
        status.hidden=false;
        status.textContent=index===0?'Your previous attempts and results appear here when signed in as a student.':'Your starred questions and saved vocabulary appear here when signed in as a student.';
      }
      tabs.forEach((tab,i)=>tab.onclick=()=>select(i));
      select(0);
    }
    target.hidden=true;shadow.append(archive);back.focus();
  }
  async function authorize(){
    try{
      const access=await api('adventureAccess',{},true);
      if(access.allowed&&access.sub===owner.sub&&access.role===owner.role&&authSession.user===owner&&!signal.aborted)return access;
    }catch(error){
      if(error.status===403&&authSession.user===owner){delete owner.adventure;paintAdventure();}
    }
    exit();
    return {allowed:false};
  }
  async function remember(active){
    if(owner.adventure?.active===active)return;
    await api('setAdventureView',{active},true);
    if(authSession.user===owner&&owner.adventure){owner.adventure.active=active;paintAdventure();}
  }
  async function classic(){
    exit();
    try{await remember(false);if(studentView)app.querySelector('aside [data-act="adventure"]')?.focus();}catch{notify('Could not save Classic view. Please try again.');}
  }
  dialog.addEventListener('cancel',exit,{signal});
  for(const event of ['popstate','pagehide'])window.addEventListener(event,exit,{signal});
  try{
    if(!(await authorize()).allowed)return;
    const ready=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject;});
    shadow.append(css,target);
    document.body.append(dialog);
    const [{mountAdventureMap}]=await Promise.all([import('/api/adventure/map.js'),ready]);
    const availableArea=id=>id==='archive'||!!destination(id);
    const learner=studentView?window.WhAdventureLearning:null;
    const adventurePrefs=learner?.preferences(owner)||{};
    await mountAdventureMap(target,{...adventurePrefs,signal,authorize,onExit:classic,language,fullscreen:studentView,
      progressPromise:learner?.progress(owner,api,availableArea,runtime.studentGames),
      autoGuide:studentView&&!owner.adventure.guideSeen,
      onGuideSeen:studentView?async()=>{if(authSession.user!==owner||owner.adventure?.guideSeen)return;await api('adventureGuideSeen',{},true);if(authSession.user===owner&&owner.adventure)owner.adventure.guideSeen=true;}:undefined,
      isAvailable:availableArea,
      navigate(id){learner?.visited(owner,id);if(id==='archive')return showArchive();const button=destination(id);exit();button?.click();}});
    await target.querySelector('img').decode();
    if(signal.aborted)return;
    if(studentView)celebrations?.map(target,signal);
    await remember(true);
    if(signal.aborted)return;
    dialog.showModal();
    celebrations?.bringForward();
    timer=setInterval(authorize,30000);
    window.addEventListener('focus',authorize,{signal});
  }catch{
    if(!signal.aborted){exit();notify(vi?'Không tải được bản đồ. Vui lòng thử lại.':'Adventure map unavailable. Please try again.');}
  }
}

function teacher(){
  closeAdventure();
  window.WhDecoder?.unmount();
  window.WhBattlefield?.unmount();window.WhDecision?.unmount();
  window.WhScanningZone.unmount();window.WhReading?.unmount();
  if(authSession.user&&!['teacher','admin'].includes(authSession.user.role)){runtime.notice='Students can only access the Word Hunter and Knowledge Library and take activities.';student();return}
  clearProgressRefresh();stop();preview=false;playing=null;
  const isAdmin=authSession.user?.role==='admin';
  const icons=window.WhRoleUI.libraryIcons;
  const nav=[
    ...(isAdmin?[['admin','▦','Admin dashboard'],['feedback',icons.feedback,'Student Feedback']]:[]),
    ['studio','✦','Teacher Studio'],['bank','▤','Knowledge Bank'],['library',icons.hunter,'Word Hunter'],
    ...(runtime.online?[
      ['scanning',icons.scan,'Scanning Zone'],['readingStudio',icons.knowledge,'Reading Studio'],
      ['readingEscape',icons.escape,'Escape Room'],['decision',icons.strike,'Critical Strike'],
      ['battlefield','⚔','Battlefield'],...(runtime.decoderEnabled?[['decoder','⌕','Decoding Lab']]:[])
    ]:[]),
    ['knowledge',icons.books,'Knowledge Library'],
    ...(runtime.online?[['classroom','▣','Classroom'],['progress',icons.progress,'Student progress'],['settings','⚙','Settings']]:[])
  ];
  const titles={settings:'Settings',decoder:'Decoding Lab',classroom:'Classroom',battlefield:'Battlefield',scanning:'Scanning Zone',readingStudio:'Reading Studio',readingEscape:'Escape Room',decision:'Critical Strike',admin:'Admin dashboard',feedback:'Student Feedback',studio:'Create a new hunt',bank:'Knowledge Bank',library:'Word Hunter',knowledge:'Knowledge Library',progress:'Student progress'};
  app.innerHTML=`<div class="layout"><aside>${window.WhDashboard.toggleButton()}<div class="brand"><small>Minh Tran Learning</small><img class="reasy-logo sidebar-logo" src="/reasy-sidebar-logo.webp" alt="Reasy" width="588" height="237"></div><div class="nav">${nav.map(([id,icon,label])=>`<button type="button" title="${esc(label)}" aria-label="${esc(label)}" data-act="nav" data-id="${id}" class="${page===id?'active':''} ${id==='feedback'&&feedbackUnread?'feedback-unread':''}">${window.WhDashboard.navContent(icon,label)}</button>`).join('')}</div><div class="asidefoot">${runtime.online?'● Cloud workspace':'● Local demo workspace'}<br>${runtime.ai?'AI configured':'AI not configured'}<br><button class="tiny ghost" style="color:white;margin-top:10px" data-act="setup">⚙ Online & AI setup</button><br><button class="tiny ghost" style="color:white;margin-top:10px" data-act="backup">Backup JSON</button>${runtime.online?'<button class="tiny ghost" style="color:white;margin-top:10px" data-act="logout">Sign out</button>':''}</div></aside><main class="main"><div class="top"><div><div class="eyebrow">${isAdmin?'Admin workspace':'Teacher workspace'} <span class="tag">${isAdmin?'Admin':'Teacher'}</span></div><h1>${titles[page]||titles.studio}</h1></div>${['knowledge','admin','feedback','scanning','readingStudio','readingEscape','decision','battlefield','classroom','decoder','settings'].includes(page)?'':'<button class="ghost" data-act="demo">▶ Play demo</button>'}</div>${!runtime.online?'<div class="notice">Local demo: data stays in this browser. Cloud links, private teacher access and cross-device results require Supabase + Cloudflare Pages configuration.</div>':''}<div id="content">${page==='settings'?staffSettings():page==='decoder'?'<div id="decoderApp"></div>':page==='classroom'?'<div id="classroomApp"></div>':page==='studio'?studio():page==='bank'?bank():page==='library'?library():page==='scanning'?'<div id="scanningZone"></div>':['readingStudio','readingEscape'].includes(page)?'<div id="readingApp"></div>':page==='battlefield'?'<div id="battlefieldApp"></div>':page==='decision'?'<div id="decisionApp"></div>':page==='knowledge'?knowledgePage():page==='admin'?adminDashboard():page==='feedback'?window.WhEngagement.inbox(feedbackInbox,esc):page==='progress'?onlineProgressPage():studio()}</div></main></div>`;
  paintAdventure();
  if(page==='settings')bindStaffSettings();
  if(page==='classroom')window.WhClassroom.mount($('#classroomApp'),{api,user:authSession.user,copy});
  paintFeedback();void pollFeedback();
}

function staffSettings(){
  return `<section class="panel staff-settings"><h2>Account</h2><p>${esc(authSession.user?.email||'')} <span class="tag">${authSession.user?.role==='admin'?'Admin':'Teacher'}</span></p>${authSession.user?.role==='teacher'?'<hr><h2>Upgrade to Admin</h2><p>Enter the one-time invitation code issued for your email by an Admin. You will sign in again after the upgrade.</p><form id="staffUpgradeForm"><label class="field"><span>Admin invitation code</span><input type="password" id="staffUpgradeCode" autocomplete="off" maxlength="32" required></label><button type="submit" class="primary">Upgrade to Admin</button><p id="staffUpgradeStatus" role="status"></p></form>':''}</section>`;
}
function bindStaffSettings(){
  const form=$('#staffUpgradeForm');if(!form)return;
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter,status=$('#staffUpgradeStatus');
    button.disabled=true;status.textContent='';
    try{
      const result=await api('promoteToAdmin',{code:$('#staffUpgradeCode').value.trim()},true);
      if(!result.promoted)throw Error('Could not verify Admin access.');
      // Server revokes old sessions and clears the session cookie.
      authSession.invalidateCredential();
      document.querySelector('[data-act="logout"]')?.click();
      notify('Admin access granted. Sign in again to continue.');
    }catch(error){status.textContent=error.message;button.disabled=false;}
  };
}
function knowledgePage(){return window.WhKnowledgeLibrary.render()}
let adminDashboardData=null;
async function refreshAdminDashboard(){adminDashboardData=await api('adminDashboard',{},true);}
let feedbackInbox={items:[],hasMore:false,loading:false,error:''};
let feedbackUnread=false,feedbackChecking=false,feedbackLastCheck=0,feedbackOwner='';
function paintFeedback(){
  const nav=document.querySelector('[data-act="nav"][data-id="feedback"]');
  if(nav){nav.classList.toggle('feedback-unread',feedbackUnread);nav.setAttribute('aria-label',feedbackUnread?'Student Feedback — new feedback':'Student Feedback');}
}
async function pollFeedback(force=false){
  if(authSession.user?.role!=='admin'||!document.querySelector('[data-act="nav"][data-id="feedback"]'))return;
  const user=authSession.user,key=user.email||'admin';
  if(feedbackOwner!==key){feedbackOwner=key;feedbackLastCheck=0;feedbackUnread=false;}
  if(feedbackChecking||!force&&Date.now()-feedbackLastCheck<18000)return;
  feedbackChecking=true;feedbackLastCheck=Date.now();
  try{const r=await api('feedbackUnread',{},true);if(authSession.user===user){feedbackUnread=Boolean(r.unread);paintFeedback();}}catch{}finally{feedbackChecking=false;}
}
setInterval(()=>{if(!document.hidden)void pollFeedback();},20000);
async function showFeedbackInbox(append=false){
  if(authSession.user?.role!=='admin'||feedbackInbox.loading)return;
  const user=authSession.user;
  if(!append)feedbackInbox={items:[],hasMore:false,loading:false,error:''};
  const inbox=feedbackInbox;
  inbox.loading=true;
  inbox.error='';
  teacher();
  try{
    const response=await api('adminFeedback',{offset:inbox.items.length},true);
    inbox.items.push(...response.items);
    inbox.hasMore=response.hasMore;
    if(!append&&response.items[0]&&authSession.user===user&&page==='feedback'){
      try{await api('feedbackSeen',{id:response.items[0].id},true);feedbackUnread=false;paintFeedback();feedbackLastCheck=0;void pollFeedback(true);}catch{}
    }
  }catch(error){inbox.error=error.message;}
  finally{
    inbox.loading=false;
    if(authSession.user===user&&page==='feedback')teacher();
  }
}
const onlineTimeLabel='Thời gian online trung bình';
let onlineTimeTimer=null;

function scheduleOnlineTime(){
  clearTimeout(onlineTimeTimer);
  onlineTimeTimer=null;
  if(!runtime.online||!authSession.user?.sub||document.visibilityState!=='visible')return;
  const account=authSession.user.sub;
  onlineTimeTimer=setTimeout(async()=>{
    if(authSession.user?.sub!==account||document.visibilityState!=='visible')return;
    scheduleOnlineTime();
    try{await api('onlineTimeHeartbeat',{},true);}catch{/* Usage reporting does not interrupt lessons. */}
  },60_000);
}
document.addEventListener('visibilitychange',scheduleOnlineTime);
window.addEventListener('pagehide',()=>clearTimeout(onlineTimeTimer));
window.addEventListener('pageshow',event=>{if(event.persisted)scheduleOnlineTime();});

async function showOnlineTime(button){
  const output=button.closest('section')?.querySelector('[data-online-time]');
  if(!output||button.disabled)return;
  button.disabled=true;
  output.textContent='Đang tải số liệu…';
  try{
    const {days}=await api('onlineTimeSummary',{},true);
    if(!output.isConnected)return;
    const rows=days.map(day=>{
      const [year,month,date]=day.date.split('-');
      const average=day.averageMinutes===null?'—':day.averageMinutes.toLocaleString('vi-VN')+' phút';
      return '<tr><td>'+esc(date+'/'+month+'/'+year)+'</td><td>'+esc(day.users)+'</td><td>'+esc(average)+'</td></tr>';
    }).join('');
    output.innerHTML='<div class="tablewrap"><table><thead><tr><th>Ngày</th><th>Tài khoản online</th><th>Trung bình mỗi tài khoản</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }catch(error){
    if(output.isConnected)output.textContent=error.message;
  }finally{button.disabled=false;}
}

function onlineTimePanel(){
  return '<section class="panel"><div class="sectionhead"><h2>'+onlineTimeLabel+'</h2><button type="button" class="tiny ghost" data-act="onlinetimesummary">Xem 7 ngày</button></div>'+
    '<p>Giờ Việt Nam. Mỗi phút chỉ tính một lần trên mỗi tài khoản khi Reasy đang hiển thị. Các tài khoản có ít nhất một phút được đưa vào trung bình.</p><div data-online-time aria-live="polite"></div></section>';
}

function adminDashboard(){
  if(!adminDashboardData)return '<div class="panel"><p>Loading account data…</p></div>';
  const d=adminDashboardData,counts=d.counts||{},growth=d.growth||[];
  const roleOrder={student:0,teacher:1,admin:2};
  const users=[...(d.users||[])].sort((a,b)=>(roleOrder[a.role]??3)-(roleOrder[b.role]??3));
  const max=Math.max(1,...growth.map(m=>m.admin+m.teacher+m.student));
  const chart=growth.map((m,index)=>{const x=42+index*55,scale=140/max,hS=m.student*scale,hT=m.teacher*scale,hA=m.admin*scale,y=180-hS-hT-hA,label=m.month.slice(5);return `<g><rect x="${x}" y="${y+hT+hA}" width="28" height="${hS}" rx="3" fill="#315fda"><title>${m.month}: ${m.student} students</title></rect><rect x="${x}" y="${y+hA}" width="28" height="${hT}" rx="3" fill="#31a88a"><title>${m.month}: ${m.teacher} teachers</title></rect><rect x="${x}" y="${y}" width="28" height="${hA}" rx="3" fill="#8c55d8"><title>${m.month}: ${m.admin} admins</title></rect><text x="${x+14}" y="199" text-anchor="middle" font-size="10" fill="#526581">${label}</text></g>`}).join('');
  return `<section class="admin-dashboard">${onlineTimePanel()}${d.adventurePreview?'<button type="button" data-act="adventure">✦ Explore Adventure map</button>':''}<div class="grid admin-stats"><article class="panel stat"><small>Student accounts</small><strong>${counts.student||0}</strong></article><article class="panel stat"><small>Teacher accounts</small><strong>${counts.teacher||0}</strong></article><article class="panel stat"><small>Admin accounts</small><strong>${counts.admin||0}</strong></article><article class="panel stat"><small>Total accounts</small><strong>${d.total||0}</strong></article></div><article class="panel"><div class="sectionhead"><h2>Email tài khoản đã đăng ký · ${users.length}</h2><button class="tiny ghost" data-act="staffinvite">Create staff invitation</button><button class="tiny ghost" data-act="refreshadmin">Cập nhật</button></div><div class="tablewrap"><table><thead><tr><th>Email</th><th>Role</th><th>Registered</th><th>Last sign-in</th><th>Adventure</th><th>Profile</th></tr></thead><tbody>${users.map(user=>`<tr><td>${esc(user.email||'—')}</td><td><span class="tag">${esc(user.role)}</span></td><td>${user.createdAt?esc(new Date(user.createdAt).toLocaleDateString()):'—'}</td><td>${user.lastSignInAt?esc(new Date(user.lastSignInAt).toLocaleDateString()):'—'}</td><td>${user.role==='admin'?'Admin':user.role!=='student'?'—':!d.adventurePreview?'Disabled':'<button class="tiny ghost" data-act="adventuregrant" data-id="'+esc(user.id)+'" aria-pressed="'+Boolean(user.adventureEnabled)+'">'+(user.adventureEnabled?'On · Disable':'Off · Enable')+'</button>'}</td><td>${user.role==='student'?'<button class="tiny ghost" data-act="studentprofile" data-id="'+esc(user.id)+'">View profile</button>':'—'}</td></tr>`).join('')||'<tr><td colspan="4">No accounts found.</td></tr>'}</tbody></table></div></article><article class="panel"><div class="sectionhead"><h2>Account growth · last 12 months</h2></div><div class="admin-chart-legend"><span><i style="background:#315fda"></i>Students</span><span><i style="background:#31a88a"></i>Teachers</span><span><i style="background:#8c55d8"></i>Admins</span></div><svg viewBox="0 0 720 215" role="img" aria-label="Monthly account registrations over the last 12 months" class="admin-growth-chart"><line x1="35" y1="180" x2="705" y2="180" stroke="#cdd9ea"/><line x1="35" y1="40" x2="35" y2="180" stroke="#cdd9ea"/>${chart}</svg></article></section>`;
}


function studio(){return `<div class="panel hero"><div><div class="eyebrow">Build a better reader</div><h2>Don't just match words. Match meanings.</h2><p>Create targeted lexical challenges and meaning-based IELTS distractors.</p></div>${cat}</div><div class="cols"><section><div class="panel"><h2>1. Choose creation mode</h2><div class="grid" style="margin-top:12px"><button data-act="mode" data-id="basic" class="mode ${mode==='basic'?'active':''}">✦ Basic generation<p>Reuse the Knowledge Bank.</p></button><button data-act="mode" data-id="custom" class="mode ${mode==='custom'?'active':''}">✎ Customized<p>AI game from your reading passage.</p></button></div>${mode==='basic'?`<label class="field"><span>Source</span><select id="sourceSel"><option value="all" ${selectedSource==='all'?'selected':''}>All sources & demo bank</option><option value="Original demo" ${selectedSource==='Original demo'?'selected':''}>Original demo</option>${workspace.data.sources.map(s=>`<option value="${esc(s.id)}" ${selectedSource===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><p>${workspace.data.bank.length} reviewed bank items available. ${runtime.ai?'AI can extend source-grounded questions.':'Without AI, generation uses existing bank items only.'}</p>`:`<label class="field"><span>Reading title</span><input id="readingTitle" value="${esc(title)}" placeholder="e.g. Urban biodiversity"></label><label class="field"><span>Reading passage</span><textarea id="readingText" rows="8" placeholder="Paste the reading passage here...">${esc(text)}</textarea></label><div class="row"><button class="tiny ghost" data-act="mark">Highlight selected text</button><label class="tiny ghost" style="cursor:pointer">Upload reading <input id="customFile" type="file" accept=".txt,.csv,.pdf,.docx,.xlsx,.xls" hidden></label></div><div style="margin-top:8px">${marks.map(m=>`<span class="highlighted">${esc(m)} <button class="tiny" data-act="unmark" data-id="${esc(m)}">×</button></span>`).join(' ')}</div>`}</div><div class="panel"><h2>2. Configure game</h2><div class="grid">${field('title','Game title')}${field('topic','Topic')}${field('type','Question type','select',['mixed','synonym','antonym','paraphrase'])}${field('studentChoice','Let students choose practice type','check')}${field('level','CEFR level','select',['A2','B1','B2','C1','C2'])}${field('difficulty','Difficulty','select',['Easy','Medium','Hard','Expert'])}${field('count','Questions','number')}${field('distractors','Distractors','number')}${field('minutes','Time limit (min, 0 = none)','number')}${field('attempts','Attempts per question','number')}${field('lives','Lives (0 = unlimited)','number')}${field('folder','Folder')}</div><details style="margin-top:8px"><summary>Scoring & assistance settings</summary><div class="grid">${field('points','Correct points','number')}${field('penalty','Wrong penalty','number')}${field('bonus','First attempt bonus','number')}${field('scoring','Scoring','check')}${field('rewards','Rewards','check')}${field('hints','Progressive hints','check')}${field('multiple','Multiple correct answers','check')}${field('mascot','Mascot','check')}${field('sound','Sound','check')}${field('vietnamese','Vietnamese meaning','check')}</div></details><div class="row" style="margin-top:15px"><button class="primary grow" data-act="generate" ${busy?'disabled':''}>${busy?'Generating…':mode==='custom'?'✦ Generate with AI':'✦ Generate game'}</button><button class="ghost" data-act="manual">+ Add manually</button></div>${mode==='custom'?`<div class="notice" style="margin-top:12px">${runtime.ai?'AI configured. Generate questions from the passage, then review every answer.':'AI API not connected. Use ChatGPT import or connect your online workspace.'}<div class="row" style="margin-top:8px"><button class="tiny ghost" data-act="importai">Copy AI prompt / import JSON</button><button class="tiny ghost" data-act="setup">AI setup</button></div></div>`:''}</div></section><section><div class="panel"><div class="sectionhead"><h2>3. Review questions</h2><span class="tag">${draft.filter(x=>x.include!==false).length} selected</span></div><p>Review wording, correctness and distractors before publishing. Only selected questions matching the chosen question type will be published.</p><div class="row" style="margin-top:10px"><button class="tiny" data-act="selectall">Select all</button><button class="tiny" data-act="deselect">Deselect all</button><button class="tiny ghost" data-act="generate" ${busy?'disabled':''}>Regenerate</button></div><div id="draftList">${draft.length?draft.map((q,i)=>qcard(q,i,'draft')).join(''):'<div class="empty" style="margin-top:15px">No questions yet. Generate a set or add a question manually.</div>'}</div><div class="row" style="margin-top:13px"><button class="ghost grow" data-act="preview" ${draft.length?'':'disabled'}>Preview</button><button class="ghost" data-act="savegame">Save draft</button><button class="primary" data-act="publish">Save & publish</button><button class="primary share-action" data-act="publishshare" ${draft.length?'':'disabled'}>🔗 Create student link</button></div>${editing?'<button class="tiny ghost" data-act="new" style="margin-top:10px">+ New game</button>':''}</div></section></div>`;}
function qcard(q,i,scope){return `<article class="qcard"><div class="row">${scope==='draft'?`<input type="checkbox" data-include="${i}" ${q.include!==false?'checked':''} aria-label="Include question">`:''}<span class="tag">${esc(kinds[q.type])}</span>${q.generated?'<span class="tag purple">AI-generated</span>':''}${q.authoredDistractors?'<span class="tag">Handbook + authored traps</span>':''}<span class="grow"></span><button class="tiny ghost" data-act="editq" data-scope="${scope}" data-id="${i}">Edit</button><button class="tiny danger" data-act="delq" data-scope="${scope}" data-id="${i}">×</button></div><h3>${esc(q.prompt)}</h3>${q.context?`<p>${esc(q.context)}</p>`:''}${q.options.map(o=>`<div class="choice ${o.correct?'correct':''}">${o.correct?'✓ ':''}${esc(o.text)} ${o.correct?'':`<small class="muted">${esc(o.trap)}</small>`}</div>`).join('')}<p>Source: ${esc(q.source||'Teacher')}</p></article>`;}
let bankSourceFilter='';
document.addEventListener('change',event=>{
  if(event.target.id!=='bankLessonFilter')return;
  bankSourceFilter=event.target.value;
  teacher();
});
function bank(){
  const matches=workspace.data.bank.map((question,index)=>({question,index})).filter(({question})=>!bankSourceFilter||question.sourceId===bankSourceFilter);
  const lessonSources=workspace.data.sources.filter(source=>source.id.startsWith('kl-'));
  return `<div class="cols"><div class="panel"><h2>Add source material</h2><label class="field"><span>Source title</span><input id="sourceName" placeholder="Vocabulary list / reading"></label><div class="grid"><label class="field"><span>Topic</span><input id="sourceTopic"></label><label class="field"><span>Level</span><select id="sourceLevel">${['A2','B1','B2','C1','C2'].map(x=>`<option ${x==='B2'?'selected':''}>${x}</option>`).join('')}</select></label></div><label class="field"><span>Paste material</span><textarea id="sourceText" rows="7" placeholder="Words, reading texts, vocabulary pairs..."></textarea></label><div class="row"><button class="primary" data-act="addsource">Save text</button><label class="ghost" style="padding:10px;border-radius:10px;cursor:pointer">Upload files <input type="file" id="bankFiles" multiple accept=".pdf,.docx,.xlsx,.xls,.csv,.txt" hidden></label></div><p style="margin-top:10px">PDF, DOCX, XLSX, XLS, CSV, TXT. Text-based PDFs only; scanned PDFs need OCR before upload.</p></div><div class="panel"><div class="sectionhead"><h2>Saved sources</h2><span class="tag">${workspace.data.sources.length}</span></div>${workspace.data.sources.length?workspace.data.sources.map(s=>`<div class="qcard"><div class="row"><strong class="grow">${esc(s.name)}${s.builtIn?' <span class="tag">Default source</span>':''}</strong><span class="tag">${esc(s.level)}</span></div><p>${esc(s.topic)} · ${s.text.length} characters</p><details><summary>View extracted text</summary><div class="sourcebody">${esc(s.text)}</div></details><div class="row" style="margin-top:8px"><button class="tiny" data-act="editsource" data-id="${esc(s.id)}">Edit</button><button class="tiny ghost" data-act="extract" data-id="${esc(s.id)}" ${busy?'disabled':''}>AI extract</button><button class="tiny danger" data-act="delsource" data-id="${esc(s.id)}">Delete</button></div></div>`).join(''):'<div class="empty">Upload your own source files here.</div>'}</div></div><div class="panel"><div class="sectionhead"><h2>Question bank · ${matches.length}</h2><button class="primary" data-act="manual" data-scope="bank">+ Add question</button></div>${lessonSources.length?`<label class="field"><span>Lọc theo bộ sách và bài</span><select id="bankLessonFilter"><option value="">Tất cả câu hỏi</option>${lessonSources.map(source=>`<option value="${esc(source.id)}" ${source.id===bankSourceFilter?'selected':''}>${esc(source.name)}</option>`).join('')}</select></label>`:''}<div class="grid">${matches.map(({question,index})=>qcard(question,index,'bank')).join('')}</div></div>`;}
const pendingGameProtection=new Set();
const pendingAssignments=new Set();
let libraryCategory=load('libraryCategory','vocabulary');
let examLibraryCategory=load('examLibraryCategory','vocabulary');
function gameMatchesCategory(game, category){
  const counts=game.typeCounts;
  if(counts) return category==='paraphrase'?counts.paraphrase>0:!game.count||counts.paraphrase<game.count;
  const types=game.questions?.map(question=>question.type)??[game.type];
  return category==='paraphrase'?types.includes('paraphrase'):!types.length||types.some(type=>type!=='paraphrase');
}
function libraryCategoryButtons(category){
  const paraphrasing=category==='paraphrase';
  return `<div class="row" role="group" aria-label="Game type" style="margin-bottom:12px">
    <button class="${paraphrasing?'ghost':'primary'}" aria-pressed="${!paraphrasing}" data-act="librarycategory" data-id="vocabulary">Synonyms–Antonyms</button>
    <button class="${paraphrasing?'primary':'ghost'}" aria-pressed="${paraphrasing}" data-act="librarycategory" data-id="paraphrase">Paraphrasing</button>
  </div>`;
}
function library(){
  const isAdmin=authSession.user?.role==='admin';
  const games=workspace.data.games.filter(g=>gameMatchesCategory(g,libraryCategory)).filter(g=>(g.title+' '+g.topic+' '+g.folder).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>Number(b.pinned)-Number(a.pinned));
  return `<div class="panel">${libraryCategoryButtons(libraryCategory)}<div class="row"><input id="searchGames" style="flex:1" placeholder="Search title, topic or folder" value="${esc(search)}"><button class="primary" data-act="new">+ New game</button>${runtime.online&&load('lastLiveRoom',null)?'<button class="ghost" data-act="openlastroom">Mở lại Live Room gần nhất</button>':''}</div></div><div class="grid">${games.map(g=>{
    const locked=!isAdmin&&(g.adminOwned===true||g.ownerId&&g.ownerId!==authSession.user?.sub);
    return `<article class="panel word-hunter-card"><div class="row"><span class="tag ${g.published?'':'warn'}">${g.published?'Published':'Draft'}</span><span class="tag ${g.studentLibrary?'purple':'warn'}">${g.studentLibrary?'Assigned to students':'Teacher only'}</span>${g.adminOwned?'<span class="tag purple">Admin managed</span>':''}<span class="grow"></span>${g.adminOwned&&!isAdmin?'':`<button class="tiny ghost" data-act="pin" data-id="${esc(g.id)}" ${g.adminOwned&&!isAdmin?'disabled':''}>${g.pinned?'★':'☆'}</button>`}</div><div class="staff-word-art">${window.WhRoleUI.wordHunterCover(g)}<div><h2>${esc(g.title)}</h2><p>${esc(kinds[g.type])} · ${g.questions.length} questions · ${esc(g.level)}${g.folder?' · '+esc(g.folder):''}</p></div></div>${locked?'<div class="notice">Admin-managed game. Duplicate it to make an editable copy.</div>':''}<div class="row" style="margin-top:14px"><button class="tiny primary" data-act="playgame" data-id="${esc(g.id)}">Preview</button>${!locked?`<button class="tiny" data-act="editgame" data-id="${esc(g.id)}">Edit</button>`:''}<button class="tiny" data-act="duplicate" data-id="${esc(g.id)}">Duplicate</button>${!locked?`<button class="tiny" data-act="rename" data-id="${esc(g.id)}">Rename / folder</button><button class="tiny" data-act="togglepub" data-id="${esc(g.id)}">${g.published?'Unpublish':'Publish'}</button><button class="tiny ${g.studentLibrary?'danger':'primary'}" data-act="assignlibrary" data-id="${esc(g.id)}" ${pendingAssignments.has(g.id)?'disabled aria-busy="true"':''}>${g.studentLibrary?'Remove from student library':'Assign to student library'}</button>`:''}${isAdmin?`<button class="tiny ${g.adminOwned?'danger':'ghost'}" data-act="toggleadminowned" data-id="${esc(g.id)}" ${pendingGameProtection.has(g.id)?'disabled aria-busy="true"':''}>${g.adminOwned?'Remove admin protection':'Protect for teachers'}</button>`:''}${!locked||g.published?`<button class="tiny primary share-action" data-act="sharegame" data-id="${esc(g.id)}">🔗 ${g.published?'Student link':'Publish & create link'}</button>`: ''}${g.published?`${runtime.online?`<button class="tiny primary" data-act="designroom" data-id="${esc(g.id)}">Live Room</button><button class="tiny ghost" data-act="invite" data-id="${esc(g.id)}">Personal link</button>`:''}${runtime.online?`<button class="tiny ghost" data-act="qr" data-id="${esc(g.id)}">QR code</button>`:''}`:''}${!locked?`<button class="tiny danger" data-act="deletegame" data-id="${esc(g.id)}">Delete</button>`:''}</div></article>`;
  }).join('')||'<div class="empty">No games found.</div>'}</div>`;
}

let onlineAttempts = [];
let progressRequest = 0;
let progressLoadedAt = '';
let progressRefreshTimer;
function clearProgressRefresh() {
  clearTimeout(progressRefreshTimer);
  progressRefreshTimer = undefined;
}
function scheduleProgressRefresh() {
  clearProgressRefresh();
  if (page !== 'progress' || !runtime.online || !authSession.hasCredential() || document.hidden || !$('#progressRows')) return;
  progressRefreshTimer = setTimeout(() => { void refreshOnlineProgress(); }, 15000);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearProgressRefresh();
  else if (page === 'progress' && $('#progressRows')) void refreshOnlineProgress();
});
const progressModes=window.WhVocabulary.modes;
const progressSources={scan:['scanSolo','scanRoom'],decision:['decision'],battle:['battle'],decoder:['decoder']};
const gameKey=row=>row.mode==='exam'?'exam:'+row.gameId:row.gameId;
async function fetchProgressMode(mode,request){
  const active=()=>request===progressRequest&&page==='progress'&&runtime.online&&authSession.hasCredential();
  if(mode==='exam'){
    const rows=[];let before;
    do{const batch=await api('onlineProgress',{before},true);rows.push(...batch.attempts.map(r=>{
      const expired=Number(r.minutes)>0&&Date.now()-Number(r.started)>=Number(r.minutes)*60000;
      return {...r,mode:'exam',done:Math.min(Number(r.total),Number(r.index)+(r.status==='answered'?1:0)),correct:Number(r.attempts)-Number(r.wrong),status:r.status==='finished'?'Completed':expired?'Time expired':'In progress'};
    }));before=batch.before;}while(before&&active());return rows;
  }
  const sources=progressSources[mode]||[mode],groups=await Promise.all(sources.map(async source=>{
    let offset=0;const rows=[];
    do{const batch=await api(['studio','escape'].includes(mode)?'readingProgressOverview':'modeProgress',{mode,source,offset},true);rows.push(...batch.attempts);offset=batch.next;}while(offset!==null&&offset!==undefined&&active());
    return rows;
  }));return groups.flat();
}
function updateProgressGames(){
  const game=$('#progressGame');if(!game)return;
  const currentGame=game.value,games=new Map(onlineAttempts.map(r=>[gameKey(r),r.title]));
  game.innerHTML='<option value="">All games</option>'+[...games].sort((a,b)=>String(a[1]).localeCompare(String(b[1]))).map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('');
  game.value=games.has(currentGame)?currentGame:'';
}
let progressFailures=[];
async function refreshOnlineProgress(){
  clearProgressRefresh();const request=++progressRequest;
  const mode=$('#progressMode')?.value||'';
  const modes=mode?[mode]:Object.keys(progressModes);
  try{
    const results=await Promise.allSettled(modes.map(m=>fetchProgressMode(m,request)));
    if(request!==progressRequest||page!=='progress'||!authSession.hasCredential()||!$('#progressRows'))return;
    progressFailures=results.flatMap((r,i)=>r.status==='rejected'?[progressModes[modes[i]]]:[]);
    onlineAttempts=results.flatMap(r=>r.status==='fulfilled'?r.value:[]).sort((a,b)=>Number(b.started||0)-Number(a.started||0));
    progressLoadedAt=new Date().toLocaleTimeString();updateProgressGames();renderOnlineProgress();
  }finally{if(request===progressRequest)scheduleProgressRefresh();}
}
function onlineProgressPage(){
  return `<section class="panel"><div class="sectionhead"><div><h2>Online attempts</h2><p>Results across learning modes. Updates automatically every 15 seconds.</p></div><button class="ghost" data-act="refreshprogress">Refresh</button></div>
  <div class="grid">
    <label class="field"><span>Student name</span><input id="progressName" type="search" placeholder="Search by name"></label>
    <label class="field"><span>Mode</span><select id="progressMode"><option value="">All modes</option>${Object.entries(progressModes).map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
    <label class="field"><span>Game</span><select id="progressGame"><option value="">All games</option></select></label>
    <label class="field"><span>Status</span><select id="progressStatus"><option value="">All statuses</option><option>In progress</option><option>Completed</option><option>Time expired</option><option>Ended</option></select></label>
  </div><p id="progressSummary" role="status">Loading online attempts…</p>
  <div class="tablewrap"><table><thead><tr><th>Student</th><th>Mode</th><th>Game</th><th>Status</th><th>Questions done</th><th>Correct</th><th>Wrong</th><th>Started</th><th>Actions</th></tr></thead><tbody id="progressRows"></tbody></table></div></section><div id="readingProgressDetails">${readingLivePanel()}</div>`;
}
function renderOnlineProgress(){
  if(!$('#progressRows'))return;
  const query=$('#progressName').value.trim().toLocaleLowerCase(),mode=$('#progressMode').value,game=$('#progressGame').value,status=$('#progressStatus').value;
  const rows=onlineAttempts.filter(r=>(!query||String(r.name||'').toLocaleLowerCase().includes(query))&&(!mode||mode===r.mode)&&(!game||gameKey(r)===game)&&(!status||r.status===status)).map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(progressModes[r.mode])}</td><td>${esc(r.title)}</td><td><span class="tag">${esc(r.status)}</span></td><td>${Number(r.done)||0} / ${Number(r.total)||0}</td><td>${Number(r.correct)||0}${r.mode==='decoder'?`<small style="display:block">${Number(r.assisted)||0} assisted · ${Number(r.selfChecked)||0} self-check</small>`:''}</td><td>${Number(r.wrong)||0}</td><td>${r.started?esc(new Date(Number(r.started)).toLocaleString()):'—'}</td><td>${r.mode==='exam'?`<button class="tiny" data-act="progressreview" data-id="${esc(r.id)}">Review</button> <button class="tiny danger" data-act="deleteattempt" data-id="${esc(r.id)}">Xóa lượt</button>`:'—'}</td></tr>`);
  $('#progressSummary').textContent=`${rows.length} of ${onlineAttempts.length} online attempts · Updated ${progressLoadedAt}`+(progressFailures.length?' · Could not load '+progressFailures.join(', ')+'; retrying…':'')+(authSession.user?.role==='teacher'?' · Your own activities and rooms only.':'');
  $('#progressRows').innerHTML=rows.join('')||'<tr><td colspan="9">No matching attempts.</td></tr>';
}
document.addEventListener('change',event=>{
  if(event.target.id==='progressMode'){
    const details=$('#readingProgressDetails');if(details)details.style.display=['','studio'].includes(event.target.value)?'':'none';onlineAttempts=[];progressFailures=[];$('#progressGame').innerHTML='<option value="">All games</option>';$('#progressRows').innerHTML='';$('#progressSummary').textContent='Loading online attempts…';void refreshOnlineProgress();
  }
});
document.addEventListener('input', event=>{
  if (event.target.id === 'studentName' && event.target.value.trim()) {
    event.target.removeAttribute('aria-invalid');
    const warning = $('#studentNameError');
    if (warning) { warning.hidden = true; warning.textContent = ''; }
  }
  if (['progressName','progressGame','progressStatus'].includes(event.target.id)) renderOnlineProgress();
});
let studentProgress = [];
let readingLiveResults=[],readingLiveError='';
async function loadReadingLiveResults(){
  try{readingLiveResults=(await api('readingLiveResults',{},true)).results;readingLiveError='';}
  catch(error){readingLiveResults=[];readingLiveError=error.message;}
}
function readingLivePanel(){
  return `<section class="panel"><div class="sectionhead"><h2>Reading Studio Live results</h2><button class="tiny ghost" data-act="refreshreadingresults">Refresh</button></div>
    ${readingLiveError?`<p>${esc(readingLiveError)}</p>`:''}<div class="tablewrap"><table><thead><tr><th>Student</th><th>Reading test</th><th>Score</th><th>Incorrect</th><th>Unanswered</th><th>Time</th><th>Completed</th><th>Details</th></tr></thead><tbody>${readingLiveResults.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.title)}</td><td>${r.score}/${r.count}</td><td>${r.wrong}</td><td>${r.count-r.answered}</td><td>${duration(r.seconds)}</td><td>${esc(new Date(r.submittedAt).toLocaleString())}</td><td><a class="tiny ghost" href="/reading-studio/room/${esc(r.roomId)}?host=1">View room</a></td></tr>`).join('')||'<tr><td colspan="8">No completed Reading Studio Live attempts.</td></tr>'}</tbody></table></div></section>`;
}
function questionActivity(review) {
  return (review||[]).map(item=>{
    const answers = item.question.options.filter(o=>item.chosen?.includes(o.id));
    return `<article class="qcard"><h3>${esc(item.question.prompt)}</h3>
      <p>${item.partial?'In progress':item.solved?'Solved':'Unsolved'}</p>
      ${answers.map(o=>`<p class="choice correct">✓ ${esc(o.text)}</p>`).join('')}
      ${(item.wrong||[]).map(o=>`<p class="choice wrong">✕ ${esc(o.text)}</p>`).join('')}</article>`;
  }).join('') || '<p>No answers recorded yet.</p>';
}
function modal(html){const d=document.createElement('div');d.className='modalback';d.innerHTML=`<div class="modal"><div class="sectionhead"><h2>${html.title}</h2><button class="tiny ghost" data-act="closemodal">✕</button></div>${html.body}</div>`;document.body.append(d);return d;}
function closemodal(){clearTimeout(roomBoardTimer);teacherRoomId='';document.querySelector('.modalback')?.remove()}
function questionEditor(scope,index){let q=(scope==='bank'?workspace.data.bank:draft)[index]||makeQ('synonym','','','',[['','',''],['','',''],['','','']],'','');const html=modal({title:index<0?'Add a question':'Edit question',body:`<div class="grid"><label class="field"><span>Type</span><select id="qtype">${['synonym','antonym','paraphrase'].map(t=>`<option ${t===q.type?'selected':''}>${t}</option>`).join('')}</select></label><label class="field"><span>Source</span><input id="qsource" value="${esc(q.source==='Original demo'&&index<0?'Teacher':q.source||'Teacher')}"></label></div><label class="field"><span>Target / original sentence</span><textarea id="qprompt" rows="2">${esc(q.prompt)}</textarea></label><label class="field"><span>Context</span><textarea id="qcontext" rows="2">${esc(q.context)}</textarea></label><div id="qoptions">${q.options.map(optionEditor).join('')}</div><button class="tiny" data-act="addoption">+ Option</button><div class="grid"><label class="field"><span>Explanation</span><textarea id="qexplain">${esc(q.explanation)}</textarea></label><label class="field"><span>Hint</span><textarea id="qhint">${esc(q.hint)}</textarea></label><label class="field"><span>Vietnamese meaning</span><input id="qvi" value="${esc(q.vi)}"></label><label class="field"><span>Bản dịch câu cho Chế độ học</span><input id="qtranslation" value="${esc(q.study?.translation||'')}"></label><label class="field"><span>Synonyms · mỗi cặp một dòng</span><textarea id="qstudySyn" rows="2">${esc(studyPairs(q.study?.synonyms).join('\n'))}</textarea></label><label class="field"><span>Antonyms · mỗi cặp một dòng</span><textarea id="qstudyAnt" rows="2">${esc(studyPairs(q.study?.antonyms).join('\n'))}</textarea></label><label class="field"><span>Additional example</span><input id="qexample" value="${esc(q.example)}"></label></div><button class="primary" id="saveQ">Save question</button>`});html.querySelector('#saveQ').onclick=()=>{const v={...q,type:$('#qtype').value,prompt:$('#qprompt').value.trim(),context:$('#qcontext').value,source:$('#qsource').value,explanation:$('#qexplain').value,hint:$('#qhint').value,vi:$('#qvi').value,study:{translation:$('#qtranslation').value.trim(),synonyms:studyPairs($('#qstudySyn').value.split('\n')),antonyms:studyPairs($('#qstudyAnt').value.split('\n'))},example:$('#qexample').value,options:[...document.querySelectorAll('.optedit')].map(e=>({id:e.dataset.oid||uid(),correct:e.querySelector('.oc').checked,text:e.querySelector('.ot').value.trim(),trap:e.querySelector('.otr').value,vi:e.querySelector('.ovi').value.trim(),explanation:e.querySelector('.oe').value})).filter(o=>o.text)};if(!validQ(v))return notify('Enter a target, unique options, at least one correct and one wrong answer.');if(!form.multiple&&v.options.filter(o=>o.correct).length!==1)return notify('Enable multiple correct answers in game settings first.');const a=scope==='bank'?workspace.data.bank:draft;if(index<0)a.push(v);else a[index]=v;if(scope==='bank')save();closemodal();teacher();};}
function optionEditor(o={}){return `<div class="qcard optedit" data-oid="${esc(o.id||'')}"><div class="row"><label class="checkline"><input class="oc" type="checkbox" ${o.correct?'checked':''}> Correct</label><span class="grow"></span><button class="tiny danger" data-act="removeoption">Remove</button></div><label class="field"><span>Answer text</span><input class="ot" value="${esc(o.text)}"></label><div class="grid"><label class="field"><span>Trap type</span><input class="otr" value="${esc(o.trap)}"></label><label class="field"><span>Nghĩa tiếng Việt của đáp án</span><input class="ovi" value="${esc(o.vi||'')}"></label><label class="field"><span>Why correct / wrong</span><input class="oe" value="${esc(o.explanation)}"></label></div></div>`;}
function syncForm(){document.querySelectorAll('[data-form]').forEach(e=>{form[e.dataset.form]=e.type==='checkbox'?e.checked:e.type==='number'?Number(e.value):e.value});if($('#readingText')){text=$('#readingText').value;title=$('#readingTitle').value}if($('#sourceSel'))selectedSource=$('#sourceSel').value;}
async function extractFile(f){if(f.size>10*1024*1024)throw Error('File must be under 10 MB.');const ext=f.name.split('.').pop().toLowerCase();if(['txt','csv'].includes(ext))return f.text();if(ext==='pdf'){const pdf=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');pdf.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';const doc=await pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;if(doc.numPages>150)throw Error('PDF must have at most 150 pages.');let out=[];for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i),t=await p.getTextContent();out.push(t.items.map(x=>x.str).join(' '))}return out.join('\n\n')}if(ext==='docx'){await script('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js','mammoth');return (await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value}if(['xls','xlsx'].includes(ext)){await script('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX');const w=window.XLSX.read(await f.arrayBuffer(),{sheetRows:10000});return w.SheetNames.map(n=>n+'\n'+window.XLSX.utils.sheet_to_csv(w.Sheets[n])).join('\n')}throw Error('Unsupported file type')}
function script(url,key){return window[key]?Promise.resolve():new Promise((res,rej)=>{const s=document.createElement('script');s.src=url;s.onload=res;s.onerror=()=>rej(Error('Could not load document parser. Check internet connection.'));document.head.append(s)})}
function addSource(name,t,topic='',level='B2'){if(!t.trim())throw Error('No extractable text.');const s={id:uid(),name:name||'Untitled source',text:t,topic,level};workspace.data.sources.push(s);save();return s;}
async function generate(extractId){syncForm();if(busy)return;const src=extractId?workspace.data.sources.find(s=>s.id===extractId):null, sources=src?[src]:selectedSource==='all'?workspace.data.sources:workspace.data.sources.filter(s=>s.id===selectedSource);const pool=shuffle(workspace.data.bank.filter(q=>(form.type==='mixed'||q.type===form.type)&&(selectedSource==='all'||q.source===selectedSource||sources.some(s=>q.source===s.name))));const n=Math.min(60,Math.max(1,form.count||10));const d=Math.min(7,Math.max(1,form.distractors||3));if(!extractId&&mode==='basic'&&pool.length>=n){draft=pool.slice(0,n).map(q=>({...clone(q),id:uid(),options:[...q.options.filter(o=>o.correct),...shuffle(q.options.filter(o=>!o.correct)).slice(0,d)]}));teacher();if(draft.some(q=>q.options.filter(o=>!o.correct).length<d))notify('Some bank items have fewer distractors than requested.');return;}if(!runtime.ai){if(!extractId&&mode==='basic'&&pool.length){draft=pool.slice(0,n).map(q=>({...clone(q),id:uid(),options:[...q.options.filter(o=>o.correct),...shuffle(q.options.filter(o=>!o.correct)).slice(0,d)]}));teacher();notify(`Only ${draft.length} matching bank questions available. Configure AI to generate more.`)}else if(mode==='custom'&&!extractId)importAI();else notify('AI is not configured. Open Online & AI setup.');return;}if(!extractId&&mode==='custom'&&!text.trim())return notify('Paste or upload a reading passage.');const passages=src?[{name:src.name,text:src.text}]:mode==='custom'?[{name:title||'Custom reading',text,marks}]:sources.map(s=>({name:s.name,text:s.text}));if(!passages.length)return notify('Add source text or choose existing bank questions.');busy=true;teacher();try{const r=await api('generate',{passages,settings:{...form,count:n,distractors:d}},true);const qs=r.questions.map(q=>normalize(q,passages.find(s=>s.name===q.source)?.name||'AI-generated (source not verified)')).filter(q=>validQ(q)&&(form.multiple||q.options.filter(o=>o.correct).length===1));if(!qs.length)throw Error('No valid questions were returned.');if(extractId){workspace.data.bank.push(...qs);await save()}else draft=qs;notify(`${qs.length} AI questions ready for review.`)}catch(e){notify(e.message)}finally{busy=false;teacher()}}
function currentGame(published=false){syncForm();const qs=draft.filter(q=>q.include!==false&&(form.type==='mixed'||q.type===form.type));if(!qs.length)throw Error('Select at least one question matching the chosen game type.');if(qs.some(q=>!validQ(q)||(!form.multiple&&q.options.filter(o=>o.correct).length!==1)))throw Error('Review invalid or multiple-correct questions.');return {...form,title:form.title.trim()||title||'Untitled hunt',id:editing||uid(),count:qs.length,questions:clone(qs),published,pinned:workspace.data.games.find(g=>g.id===editing)?.pinned||false,studentLibrary:workspace.data.games.find(g=>g.id===editing)?.studentLibrary===true,updated:new Date().toISOString()};}
function resetDraft(){mode='basic';form={...defaults};draft=[];editing=null;text='';title='';marks=[];selectedSource='all';page='studio';teacher()}
function loadGame(g){editing=g.id;form={...defaults,...g};delete form.questions;draft=clone(g.questions);page='studio';teacher()}
function stop(){cancelAnimationFrame(anim);clearInterval(timer);anim=0;timer=0;}
let teacherRoomId='';
let roomBoardTimer;
let roomBoardCache;
let roomBoardLoading=false;
let podiumBoard=[];
let studentPlacementTimer;
let studentPlacementSession;
let studentPlacement;
let roomWaitTimer;
let studentRoom;
let roomJoinSession,roomGuestToken;
function roomLink(id) {
  const url=new URL(location.href);
  url.search=''; url.hash=''; url.searchParams.set('room',id);
  return url.href;
}
function liveRoomDesign(g) {
  const modes=allowedModes(g);
  modal({title:'Thiết lập Live Room',body:`<p>${esc(g.title)} · ${g.questions.length} câu trong bài gốc</p>
    <div class="grid">
      <label class="field"><span>Dạng câu hỏi</span><select id="roomPractice">${modes.map(t=>`<option value="${esc(t)}">${esc(practiceLabels[t])}</option>`).join('')}</select></label>
      <label class="field"><span>Hiển thị đáp án</span><select id="roomMotion"><option value="static">Static · cố định</option><option value="floating">Floating · di chuyển</option></select></label>
      <label class="field"><span>Tốc độ di chuyển</span><select id="roomSpeed"><option>Slow</option><option selected>Normal</option><option>Fast</option></select></label>
      <label class="checkline"><input id="roomSound" type="checkbox" checked> Âm thanh</label>
      <label class="checkline"><input id="roomMascot" type="checkbox" ${g.mascot!==false?'checked':''}> Linh vật</label>
    </div>
    <p>Phòng dùng giới hạn thời gian, số lần thử, điểm trừ và trợ giúp của bài đã lưu. Câu đúng ngay lần đầu có thể nhận thêm tối đa bằng điểm gốc, giảm dần trong 10 giây.</p>
    <button class="primary" data-act="createroom" data-id="${esc(g.id)}">Tạo phòng</button>`});
}
function openRoomBoard(room) {
  closemodal();
  teacherRoomId=room.id;
  roomBoardCache=new window.ReasyBoard((a,b)=>Number(a.status==='waiting')-Number(b.status==='waiting')||b.score-a.score||b.first-a.first||b.accuracy-a.accuracy||(a.seconds??Infinity)-(b.seconds??Infinity)||a.id.localeCompare(b.id));
  const boardView=modal({title:'Live Room · '+esc(room.title),body:`<div class="race-controls"><label class="field"><span>Link gửi cho học sinh</span><input id="roomShareLink" readonly value="${esc(roomLink(room.id))}"></label>
    <div class="row"><button class="ghost" data-act="fullscreenroom" ${document.fullscreenEnabled?'':'hidden'}>⛶ Toàn màn hình</button><button class="ghost" data-act="copyroom">Sao chép link</button><button class="primary" data-act="launchroom" ${room.started?'hidden':''}>Bắt đầu cuộc đua</button><button class="primary race-reveal" data-act="revealroom" hidden>Công bố kết quả</button></div></div>
    ${room.revealed?'':`<reasy-music phase="${room.started?'play':'lobby'}"></reasy-music>`}
    <div id="roomRevealConfirm" class="notice" hidden><p>Chốt thứ hạng theo điểm hiện tại và đóng phòng với lượt mới.</p><div class="row"><button class="primary" data-act="confirmreveal">Chốt và công bố</button><button class="ghost" data-act="cancelreveal">Hủy</button></div></div><section id="roomPodium" class="race-podium" hidden aria-labelledby="podiumTitle"></section><p id="roomStatus" role="status">${room.started?'Đang diễn ra':'Đang chờ giáo viên bắt đầu'}</p>
    <div class="tablewrap race-table"><table><thead><tr><th>Hạng</th><th>Học sinh</th><th>Điểm</th><th>Chính xác</th><th>Tiến độ</th><th>Đúng lần đầu</th><th>Thời gian</th></tr></thead><tbody id="roomBoardRows"></tbody></table></div>`});
  boardView.classList.add('race-overlay');
  const panel=boardView.querySelector('.modal');
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  const heading=panel.querySelector('h2');
  heading.id='raceTitle';
  panel.setAttribute('aria-labelledby',heading.id);
  boardView.querySelector('[data-act=closemodal]').setAttribute('aria-label','Đóng bảng đua');
  void refreshRoomBoard(room.id);
}
async function refreshRoomBoard(id) {
  if(teacherRoomId!==id||!$('#roomBoardRows'))return;
  if(document.hidden||roomBoardLoading){roomBoardTimer=setTimeout(()=>void refreshRoomBoard(id),2000);return;}
  roomBoardLoading=true;
  try {
    const result=await api('roomBoard',{id,versions:roomBoardCache.versions},true);
    const rows=$('#roomBoardRows');
    if(!rows||teacherRoomId!==id)return;
    const room=result.room,board=roomBoardCache.apply(result);
    const music=rows.closest('.modal')?.querySelector('reasy-music');
    if(room.revealed)music?.remove();
    else music?.setAttribute('phase',room.started?'play':'lobby');
    rows.innerHTML=board.map((r,i)=>`<tr class="race-place-${r.status!=='waiting'&&i<3?i+1:'other'}"><td><span class="race-rank">${r.status==='waiting'?'—':i+1}</span></td><td class="race-name">${esc(r.name)}</td><td class="race-score">${esc(r.score)}</td><td><span class="race-accuracy">${r.accuracy}%</span></td><td><span class="race-progress ${r.status==='finished'?'finished':''}">${r.status==='waiting'?'Đang chờ':r.done+'/'+r.total+(r.status==='finished'?' · Hoàn thành':'')}</span></td><td>${r.first}</td><td>${r.seconds==null?'—':duration(r.seconds)}</td></tr>`).join('')||'<tr><td colspan="7">Chưa có lượt chơi.</td></tr>';
    podiumBoard=board;
    const waiting=board.filter(r=>r.status==='waiting').length;
    $('#roomStatus').textContent=room.revealed?'Đã công bố · '+board.length+' lượt xếp hạng':room.started?'Đang diễn ra · '+board.length+' học sinh':'Đang chờ giáo viên bắt đầu · '+waiting+' học sinh đã vào phòng';
    const reveal=$('[data-act=revealroom]');
    reveal.hidden=!room.started||!board.some(r=>r.status!=='waiting');
    reveal.textContent=room.revealed?'Chiếu lại bục vinh danh':'Công bố kết quả';
    reveal.dataset.revealed=String(room.revealed);
    $('[data-act=launchroom]').hidden=!!room.started;
  }catch(error){if(teacherRoomId===id&&$('#roomStatus'))$('#roomStatus').textContent='Chưa tải được bảng xếp hạng. Đang thử lại…';}
  finally{roomBoardLoading=false;}
  if(teacherRoomId===id&&$('#roomBoardRows')&&$('[data-act=revealroom]').dataset.revealed!=='true')roomBoardTimer=setTimeout(()=>void refreshRoomBoard(id),2000);
}
function showRacePodium(board){
  const podium=$('#roomPodium');
  if(!podium||!board.length)return;
  const top=board.slice(0,3);
  podium.hidden=false;
  podium.innerHTML=`<div class="race-sparks" aria-hidden="true"></div><h2 id="podiumTitle">Bục vinh danh</h2>
    <div class="podium-grid" data-count="${top.length}">${[1,0,2].filter(i=>top[i]).map(i=>`<article class="podium-place podium-place-${i+1}"><span class="podium-medal" aria-label="Hạng ${i+1}">${['🥇','🥈','🥉'][i]}</span><strong>${esc(top[i].name)}</strong><span>${top[i].score} điểm</span></article>`).join('')}</div>
    <button class="ghost" data-act="hidepodium">Xem bảng xếp hạng</button>`;
  podium.scrollIntoView({block:'start'});
  podium.querySelector('button').focus({preventScroll:true});
}
function placementText(result){
  if(!result||result.waiting)return '<h2>Chờ công bố thứ hạng</h2><p>Thứ hạng của bạn sẽ tự hiện khi giáo viên công bố.</p>';
  if(result.rank==null)return '<h2>Đã công bố kết quả</h2><p>Lượt này nằm ngoài bảng xếp hạng đã chốt.</p>';
  return `<h2>Hạng ${esc(result.rank)} <span>/ ${esc(result.total)}</span></h2><p>${esc(result.score)} điểm · ${result.accuracy}% chính xác tại lúc công bố</p>`;
}
async function refreshPlacement(){
  clearTimeout(studentPlacementTimer);
  const panel=$('#studentPlacement');
  const session=studentPlacementSession;
  if(!panel||!session)return;
  try {
    const placement=await api('roomPlacement',{id:roomRoute(),session,guestToken:roomGuestToken},authSession.hasCredential());
    if(session!==studentPlacementSession||!$('#studentPlacement'))return;
    if(!placement.waiting){studentPlacement=placement;$('#studentPlacement').innerHTML=placementText(placement);return;}
  }catch(error){if(session!==studentPlacementSession||!$('#studentPlacement'))return;}
  studentPlacementTimer=setTimeout(()=>void refreshPlacement(),5500+Math.random()*1500);
}
document.addEventListener('fullscreenchange',()=>{
  const button=$('[data-act=fullscreenroom]');
  if(button)button.textContent=document.fullscreenElement?'Thoát toàn màn hình':'⛶ Toàn màn hình';
});
function roomLobby(room) {
  clearTimeout(roomWaitTimer);studentRoom=room;roomJoinSession=null;roomGuestToken=null;stop();playing=null;preview=false;
  window.WhAnswerSound?.resetDefault();
  const signedStudent=authSession.user?.role==='student';
  if(signedStudent)studentConfig.name=accountDisplayName();
  gameShell(`<div class="lobby"><div class="panel hero"><div><div class="eyebrow">Live Room</div><h2>${esc(room.title)}</h2></div></div><div class="panel"><form id="roomJoinForm">
    ${signedStudent?`<p>Bạn đang tham gia với tên <strong>${esc(studentConfig.name)}</strong>.</p>`:`<label class="field"><span>Tên của bạn</span><input id="roomStudentName" name="studentName" autocomplete="name" maxlength="80" required value="${esc(studentConfig.name)}"></label>`}
    <button class="primary" type="submit">Vào phòng</button><p id="roomWaitStatus" role="status"></p>
  </form></div></div>`,false,room.revealed?'':'lobby');
  $('#roomJoinForm').onsubmit=event=>{event.preventDefault();const input=$('#roomStudentName');studentConfig.name=signedStudent?accountDisplayName():(input?.value||'').trim();if(!studentConfig.name){$('#roomWaitStatus').textContent='Bạn vui lòng nhập tên.';input?.focus();return;}if(input)input.readOnly=true;$('#roomJoinForm button').disabled=true;void registerLivePlayer(room.id);};
}
function showRoomJoinError(status,error){
  status.textContent=error.message;
  const input=$('#roomStudentName');
  if(input)input.readOnly=false;
  const button=$('#roomJoinForm button');
  if(button)button.disabled=false;
}
async function registerLivePlayer(id){
  const status=$('#roomWaitStatus');
  if(!status)return;
  status.textContent='Đang đăng ký vào phòng…';
  try{
    let room;
    if(!roomJoinSession){
      const joined=await api('joinRoom',{roomId:id,name:studentConfig.name},authSession.hasCredential());
      roomJoinSession=joined.session;roomGuestToken=joined.guestToken||null;
      room=joined.room;
    }
    await joinLiveRoom(id,room);
  }catch(error){showRoomJoinError(status,error);}
}
async function joinLiveRoom(id,knownRoom,retries=0){
  const status=$('#roomWaitStatus');
  if(!status)return;
  try{
    const room=knownRoom||(await api('roomInfo',{id})).room;
    if(room.revealed){status.textContent='Phòng đã công bố kết quả và đã đóng lượt mới.';app.querySelector('reasy-music')?.remove();return;}
    if(!room.started){
      status.textContent='Đã sẵn sàng. Đang chờ giáo viên bắt đầu…';
      roomWaitTimer=setTimeout(()=>void joinLiveRoom(id),4500+Math.random()*2000);
      return;
    }
    status.textContent='Đang vào cuộc đua…';
    const result=await api('start',{roomId:id,session:roomJoinSession,guestToken:roomGuestToken},authSession.hasCredential());
    game=result.game;
    Object.assign(studentConfig,result.settings,{studyMode:false});window.WhAnswerSound?.resetDefault(result.settings.sound!==false);
    playing={...result.state,cloud:true,session:result.session,question:result.question,feedback:'',badIds:[],freezeUntil:0,liveRoom:true};
    renderArena();
  }catch(error){
    const temporary=error instanceof TypeError||error.status===429||error.status>=500;
    if(temporary&&retries<3){
      status.textContent='Kết nối đang bận. Reasy sẽ tự thử lại…';
      roomWaitTimer=setTimeout(()=>void joinLiveRoom(id,null,retries+1),2000*2**retries+Math.random()*1200);
      return;
    }
    showRoomJoinError(status,error);
  }
}

function gameShell(inner,inLobby=false,musicPhase=''){
  let back='';
  if(!roomRoute()){
    if(studentResultView&&new URLSearchParams(location.search).has('attempt')){
      back='<button class="ghost tiny" data-act="studenthistory">← History</button>';
    }else if(studentResultView||authSession.user?.role==='student'&&(inLobby||!game)){
      back='<button class="ghost tiny" data-act="studentlibrary">← Word Hunter</button>';
    }else if(preview||!route()){
      back='<button class="ghost tiny" data-act="backteacher">← Teacher studio</button>';
    }else if(!inLobby){
      back='<button class="ghost tiny" data-act="lobby">← Lobby</button>';
    }
  }
  app.innerHTML=`<main class="gamewrap"><div class="gamehead"><div class="brand"><small>Minh Tran Learning</small><img class="reasy-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291"></div>${back}</div>${musicPhase?`<reasy-music phase="${musicPhase}"></reasy-music>`:''}${inner}</main>`;
}
function lobby(g,isPreview=false){stop();if(game?.id!==g.id){studentConfig.mascot=g.mascot!==false;studentConfig.sound=g.sound===true;studentConfig.practice=isPreview? 'mixed':(new URLSearchParams(location.search).get('practice')||'mixed');}const signedStudent=authSession.user?.role==='student';if(signedStudent)studentConfig.name=accountDisplayName();const classAssignment=new URLSearchParams(location.search).get('classAssignment');const modes=classAssignment?['mixed']:allowedModes(g);if(!modes.includes(studentConfig.practice))studentConfig.practice=modes[0]||'mixed';game=g;preview=isPreview;playing=null;window.WhAnswerSound?.resetDefault();const best=load('best_'+g.id,0);gameShell(`<div class="lobby"><div class="panel hero">${cat}<div class="eyebrow">Ready to hunt?</div><h2>${esc(g.title)}</h2><p>${esc(g.topic)} · ${esc(g.level)} · ${g.count||g.questions?.length} questions</p><p>Find equivalent or opposite meanings. Watch out for misleading options!</p>${best?`<span class="tag">Personal best: ${best}</span>`:''}</div><div class="panel">${signedStudent?`<p class="account-name">Playing as <strong>${esc(studentConfig.name)}</strong></p>`:`<label class="field"><span>Your name</span><input id="studentName" placeholder="Enter your name" maxlength="80" autocomplete="name" aria-describedby="studentNameError" ${preview?'':'required'} value="${esc(studentConfig.name)}"></label><p id="studentNameError" role="alert" hidden style="margin-bottom:12px;color:#9b3832;font-weight:600"></p>`}<h3 style="margin:15px 0 8px">What do you want to practise?</h3><div class="practice-grid">${modes.map(t=>`<button data-act="practice" data-id="${t}" class="mode practice-${t} ${studentConfig.practice===t?'active':''}">${practiceLabels[t]}<p>${modeCount(g,t)} questions</p></button>`).join('')}</div><label class="study-toggle"><input type="checkbox" id="studyMode" ${studentConfig.studyMode?'checked':''}><span><strong>Chế độ học</strong><small>Xem nghĩa, từ vựng và ví dụ sau mỗi câu, rồi tự bấm tiếp tục.</small></span></label><h3 style="margin:15px 0 8px">Choose your arena</h3><div class="grid"><button data-act="motion" data-id="floating" class="mode ${studentConfig.motion==='floating'?'active':''}">☄ Floating mode<p>Moving answer cards</p></button><button data-act="motion" data-id="static" class="mode ${studentConfig.motion==='static'?'active':''}">▦ Static mode<p>Focus on meaning</p></button></div><div class="grid"><label class="field"><span>Movement speed</span><select id="speed">${['Slow','Normal','Fast'].map(s=>`<option ${s===studentConfig.speed?'selected':''}>${s}</option>`).join('')}</select></label><label class="field"><span>Mascot</span><input type="checkbox" id="mascot" ${studentConfig.mascot?'checked':''}></label></div><button class="primary" style="width:100%;margin-top:12px;padding:14px" data-act="start">Start hunting →</button>${preview?'<p style="font-size:12px;margin-top:8px">Teacher preview: results will not be recorded.</p>':''}</div></div>`,true,'lobby');}
function readStudent(){if($('#studyMode'))studentConfig.studyMode=$('#studyMode').checked;if($('#studentName'))studentConfig.name=$('#studentName').value.trim();if($('#speed'))studentConfig.speed=$('#speed').value;if($('#sound'))studentConfig.sound=$('#sound').checked;if($('#mascot'))studentConfig.mascot=$('#mascot').checked;}
async function startGame(only=null){readStudent();if(authSession.user?.role==='student')studentConfig.name=accountDisplayName();if(!studentConfig.name&&!preview){
  const field=$('#studentName'), warning=$('#studentNameError');
  if(!field || !warning) return notify('Please enter your name.');
  field.setAttribute('aria-invalid','true');
  warning.hidden=false;
  warning.textContent='Bạn vui lòng nhập tên để bắt đầu chơi.';
  field.focus();
  return;
}if(!studentConfig.name)studentConfig.name='Teacher preview';stop();const isCloud=runtime.online&&!preview&&!!route();if(isCloud){try{const r=await api('start',{id:game.id,name:studentConfig.name,only,...(only?.length?{retryResultId:lastResult?.id}:{}),practice:studentConfig.practice,studyMode:studentConfig.studyMode,invite:inviteCode(),...(!only?.length&&new URLSearchParams(location.search).get('classAssignment')?{classAssignmentId:new URLSearchParams(location.search).get('classAssignment')}:{})},true);playing={...r.state,cloud:true,session:r.session,question:r.question};}catch(e){return notify(e.message)}}else{const qs=game.questions.filter(q=>(!only||only.includes(q.id))&&(studentConfig.practice==='mixed'||q.type===studentConfig.practice));if(!qs.length)return notify('No questions available for this mode.');playing={cloud:false,questions:shuffle(qs),question:null,index:0,total:qs.length,score:0,combo:0,longest:0,lives:game.lives||0,wrongCount:0,first:0,solved:0,attempts:0,review:[],wrong:[],correctIds:[],eliminated:[],rewards:{hint:0,freeze:0,eliminate:0,life:0,shield:0},shield:false,started:Date.now(),status:'active'};playing.question=publicQ(playing.questions[0]);}playing.studyMode=studentConfig.studyMode;playing.feedback='';playing.badIds=[];playing.freezeUntil=0;renderArena();}
let studentStars=[],studentStarsLoaded=false,starredExpanded=new Set(),starMode='exam',studentStarsOwner=null;
function resetStudentStarAccount(){const key=authSession.user?.role==='student'?authSession.user.email:null;if(key!==studentStarsOwner){studentStarsOwner=key;studentStars=[];studentStarsLoaded=false;starredExpanded.clear();starMode='exam';}}
const studentStarPending=new Set();
function isStarred(result,q){
  resetStudentStarAccount();
  if(authSession.user?.role!=='student'||!result.userId||result.preview)return Boolean(stars[q.id]);
  return studentStars.some(item=>item.gameId===result.gameId&&item.question.id===q.id);
}
async function loadStudentStars(){
  resetStudentStarAccount();
  const user=authSession.user;
  try{
    const [response]=await Promise.all([api('studentStars',{},true),studentPage==='starred'?window.WhVocabulary.load().catch(error=>notify(error.message)):Promise.resolve()]);
    if(authSession.user===user){
      studentStars=response.items||[];
      studentStarsLoaded=true;
    }
  }catch(error){if(authSession.user===user)notify(error.message);}
}
async function changeStudentStar(result,q,remove){
  const key=JSON.stringify([result.gameId,q.id]);
  if(studentStarPending.has(key))return;
  const user=authSession.user;
  studentStarPending.add(key);
  try{
    const response=await api(remove?'removeStudentStar':'setStudentStar',{gameId:result.gameId,question:q.id,resultId:result.id},true);
    if(authSession.user!==user)return;
    studentStars=studentStars.filter(item=>item.gameId!==result.gameId||item.question.id!==q.id);
    if(response.item)studentStars.push(response.item);
    window.WhStarredReview.changed();
    if(Object.hasOwn(stars,q.id)){delete stars[q.id];store('stars',stars);}
  }finally{studentStarPending.delete(key);}
}
async function prepareStudentReview(result){
  if(authSession.user?.role!=='student'||!result.userId)return;
  if(!studentStarsLoaded)await loadStudentStars();
  if(!studentStarsLoaded)return;
  // Move older browser-only marks into the account when that result is reopened.
  for(const entry of result.review||[]){
    const q=entry.question;
    if(stars[q.id]&&!isStarred(result,q)){
      try{await changeStudentStar(result,q,false);}catch{}
    }
  }
}
function starredPage(){
  const words=window.WhVocabulary.items(),modes=window.WhVocabulary.modes;
  const tabs='<div class="star-mode-tabs" role="group" aria-label="Saved by mode">'+Object.entries(modes).map(([id,label])=>{
    const count=words.filter(w=>w.mode===id).length+(id==='exam'?studentStars.length:0);
    return `<button class="${starMode===id?'primary':'ghost'}" data-act="starmode" data-id="${id}" aria-pressed="${starMode===id}">${esc(label)} (${count})</button>`;
  }).join('')+'</div>';
  const vocab=window.WhVocabulary.cards(starMode);
  const content=starMode==='exam'?wordHunterStars()+vocab:vocab||(!window.WhVocabulary.loaded()?'<p>Chưa tải được từ đã lưu. <button class="ghost" data-act="studentstars">Thử lại</button></p>':'<div class="empty">Chưa có từ đã lưu ở chế độ này.</div>');
  return '<section class="panel srs-panel" data-starred-review></section>'+tabs+content;
}
function wordHunterStars(){
  if(!studentStarsLoaded)return '<section class="panel"><p>Chưa tải được câu đã đánh dấu.</p><button class="ghost" data-act="studentstars">Thử lại</button></section>';
  if(!studentStars.length)return '<div class="empty">Bấm ngôi sao ở phần kết quả để lưu câu hỏi vào đây.</div>';
  return [...studentStars].sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(item=>{
    const q=item.question;
    const detail=window.WhStudyContent.details(q);
    return `<article class="study-card" lang="vi"><div class="row"><span class="tag">${esc(item.title)}</span><span class="grow"></span><button class="tiny ghost" data-act="unstarstudent" data-id="${esc(item.key)}">Bỏ đánh dấu</button></div>
      <details data-star-key="${esc(item.key)}" ${starredExpanded.has(item.key)?'open':''}>
        <summary><strong lang="en">${esc(detail.term||q.prompt)}</strong></summary>
        <p>${esc(q.vi||q.study?.translation||'')}</p>
        ${q.type==='paraphrase'?paraphraseAnswerMeanings(q):`<p lang="en"><strong>${esc(q.options.filter(option=>option.correct).map(option=>option.text).join(' · '))}</strong></p>`}
        ${studyExampleList(detail.examples,q)}
      </details></article>`;
  }).join('');
}
async function loadStudyExamples(p) {
  const question=p.studyQuestion;
  if(!runtime.ai||question.type==='paraphrase')return;
  let examples=window.WhStudyContent.details(question).examples;
  if(examples.every(item=>item.sentence))return;
  const active=()=>playing===p&&p.studyQuestion===question;
  try {
    for (let attempt=0; attempt<6&&active()&&!p.nextPending; attempt++) {
      const result=await api('studyExamples',{...(p.cloud?{session:p.session,guestToken:p.liveRoom?roomGuestToken:undefined,version:p.version}:{gameId:game.id}),question:question.id},true);
      if(Array.isArray(result.examples))examples=result.examples;
      if(!result.pending) {
        break;
      }
      await new Promise(resolve=>setTimeout(resolve,4000));
    }
  } catch {}
  const panel=$('#studyExamples');
  if(active()&&panel) panel.innerHTML=studyExampleList(examples,question)+
    (examples.some(item=>!item.sentence)?'<p>Chưa lấy được đủ ví dụ lúc này.</p>':'');
}

function currentTime(){return Math.max(0,Math.floor(((playing.studyStarted||Date.now())-playing.started-(playing.pausedMs||0))/1000))}
function renderArena(){stop();const p=playing,q=p.question;if(!q)return finish();const motion=studentConfig.motion==='floating'&&!p.studyQuestion?'':' static';gameShell(`<div class="panel"><div class="game-stats"><div class="stat"><small>Score</small><strong id="score">${esc(p.score)}</strong></div><div class="stat"><small>Lives</small><strong id="lives">${game.lives?p.lives:'∞'}</strong></div><div class="stat"><small>Combo</small><strong id="combo">${p.combo}×</strong></div><div class="stat"><small>${game.minutes?'Time left':'Time'}</small><strong id="clock">00:00</strong></div></div><div class="progress"><div style="width:${p.index/p.total*100}%"></div></div><div class="row" style="margin-bottom:10px"><span class="tag">${esc(kinds[q.type])}</span><span class="grow"></span><span class="muted">${p.index+1} / ${esc(p.total)}</span></div><div class="prompt ${esc(q.type)}"><div class="eyebrow">${q.type==='synonym'?'Find the closest <mark class="question-type synonym-type">SYNONYM</mark>':q.type==='antonym'?'Find the <mark class="question-type antonym-type">ANTONYM</mark>':'Find the equivalent meaning'}</div><h1>${esc(q.prompt)}</h1>${q.context?`<p>${esc(q.context)}</p>`:''}</div><div id="arena" class="arena${motion}${q.type==='paraphrase'?' sentence':''}">${q.options.map(o=>`<button class="bubble ${(p.badIds||[]).includes(o.id)?'bad':''} ${(p.correctIds||[]).includes(o.id)?'good':''} ${(p.eliminated||[]).includes(o.id)?'eliminated':''}" data-act="answer" data-id="${esc(o.id)}" ${p.studyQuestion||(p.badIds||[]).includes(o.id)||(p.correctIds||[]).includes(o.id)||(p.eliminated||[]).includes(o.id)?'disabled':''}><span>${esc(o.text)}</span></button>`).join('')}</div><div id="feedback" role="status" class="feedback ${p.feedbackClass||''}">${esc(p.feedback||'Read for meaning, not just keywords.')}</div>${p.studyQuestion?studyCard(p.studyQuestion, runtime.ai&&(p.cloud||preview&&runtime.online)):''}${game.rewards&&!p.studyQuestion?`<div class="row rewards">${[['hint','⌕ Hint'],['freeze','❄ Freeze'],['eliminate','✂ Eliminate'],['life','♥ Life'],['shield','⬡ Shield']].map(([id,label])=>`<button class="tiny" data-act="reward" data-id="${id}" ${!p.rewards?.[id]?'disabled':''}>${label} (${p.rewards?.[id]||0})</button>`).join('')}</div>`:''}<div class="row" style="margin-top:10px">${studentConfig.mascot?`<div style="width:45px">${cat.replace('class="cat"','style="width:45px"')}</div><small class="muted grow">Context is your best clue.</small>`:'<span class="grow"></span>'}<button class="tiny ghost" data-act="togglemotion" ${p.studyQuestion||p.liveRoom?'hidden':''}>${studentConfig.motion==='floating'?'Switch to static':'Switch to floating'}</button></div></div>`,false,'play');bindAnswerTaps($('#arena'));if(!motion)motionArena();const tick=()=>{const sec=game.minutes?Math.max(0,game.minutes*60-currentTime()):currentTime();if($('#clock'))$('#clock').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');if(game.minutes&&sec<=0&&!p.lock&&!p.finishing){p.lock=true;finish(true)}};tick();timer=setInterval(tick,300);}
function bindAnswerTaps(arena) {
  let tap;
  arena.addEventListener('pointerdown', event => {
    const button = event.target.closest('.bubble');
    if (!event.isPrimary || event.button !== 0 || !button || button.disabled || playing.lock) return;
    tap = {button, pointer:event.pointerId, x:event.clientX, y:event.clientY};
    button.setPointerCapture(event.pointerId);
  });
  arena.addEventListener('pointercancel', () => { tap = null; });
  arena.addEventListener('pointerup', event => {
    if (tap?.pointer !== event.pointerId) return;
    const {button,x,y} = tap;
    tap = null;
    if (Math.hypot(x-event.clientX,y-event.clientY) <= 14) void answer(button.dataset.id);
  });
}
function motionArena(){const arena=$('#arena');if(!arena)return;const nodes=[...arena.children];const sentence=arena.classList.contains('sentence');const cols=sentence?2:arena.clientWidth<480?2:3, rows=Math.ceil(nodes.length/cols);nodes.forEach(el=>el.style.maxWidth=Math.max(70,arena.clientWidth/cols-14)+'px');const maxH=Math.max(...nodes.map(el=>el.offsetHeight),40);arena.style.height=Math.max(arena.clientHeight,rows*(maxH+20)+12)+'px';let cells=nodes.map((el,i)=>{const w=el.offsetWidth,h=el.offsetHeight,x=Math.max(4,Math.min(arena.clientWidth-w-4,(i%cols+.5)*arena.clientWidth/cols-w/2)),y=Math.max(4,Math.min(arena.clientHeight-h-4,(Math.floor(i/cols)+.5)*arena.clientHeight/rows-h/2));const c={el,x,y,w,h,vx:Math.cos(i*2.4+.7),vy:Math.sin(i*2.4+.7),pause:false};el.onpointerenter=()=>c.pause=true;el.onpointerleave=()=>c.pause=false;el.onfocus=()=>c.pause=true;el.onblur=()=>c.pause=false;el.onpointerdown=()=>c.pause=true;el.onpointerup=()=>c.pause=false;return c});const speed=({Slow:.35,Normal:.65,Fast:1.1})[studentConfig.speed]*(sentence?.45:1);let last=0,geometryAt=0,W=arena.clientWidth,H=arena.clientHeight;function frame(t){if(!arena.isConnected)return;const dt=last?Math.min(2,(t-last)/16.67):1;last=t;if(playing.lock||document.hidden){anim=requestAnimationFrame(frame);return;}if(t-geometryAt>500){W=arena.clientWidth;H=arena.clientHeight;geometryAt=t;}for(const c of cells){const {w,h}=c;if(c.pause||Date.now()<playing.freezeUntil)continue;{let x=c.x+c.vx*speed*dt,y=c.y+c.vy*speed*dt;if(x<4||x+w>W-4){c.vx*=-1;x=Math.max(4,Math.min(W-w-4,x))}if(y<4||y+h>H-4){c.vy*=-1;y=Math.max(4,Math.min(H-h-4,y))}if(cells.some(o=>o!==c&&!o.el.classList.contains('eliminated')&&x<o.x+o.w+3&&x+w+3>o.x&&y<o.y+o.h+3&&y+h+3>o.y)){c.vx*=-1;c.vy*=-1}else{c.x=x;c.y=y}}c.el.style.transform=`translate(${c.x}px,${c.y}px)`}anim=requestAnimationFrame(frame)}anim=requestAnimationFrame(frame);}
function rewardMilestone(p){if(!game.rewards)return;if(p.solved===3)p.rewards.hint++;if(p.solved===6){p.rewards.eliminate++;p.rewards.freeze++}if(p.solved===9){p.rewards.life++;p.rewards.shield++}}
function beep(good){window.WhAnswerSound?.play(good)}
async function submitAnswer(p,option){
  const payload={session:p.session,guestToken:p.liveRoom?roomGuestToken:undefined,option,question:p.question.id,advance:true,version:p.version};
  const authenticated=p.liveRoom?authSession.hasCredential():true;
  try{return await api('answer',payload,authenticated);}
  catch(error){
    if(playing!==p||error.status&&error.status!==409&&error.status<500)throw error;
    return api('answer',payload,authenticated);
  }
}
function paintAnswerFeedback(p){
  for(const button of document.querySelectorAll('#arena .bubble')){
    const option=button.dataset.id;
    const bad=p.badIds.includes(option),good=p.correctIds.includes(option),eliminated=p.eliminated.includes(option);
    button.classList.remove('pending');
    button.removeAttribute('aria-busy');
    button.classList.toggle('bad',bad);
    button.classList.toggle('good',good);
    button.classList.toggle('eliminated',eliminated);
    button.disabled=bad||good||eliminated;
  }
  $('#score').textContent=p.score;
  $('#lives').textContent=game.lives?p.lives:'∞';
  $('#combo').textContent=p.combo+'×';
  const feedback=$('#feedback');
  feedback.className='feedback '+p.feedbackClass;
  feedback.textContent=p.feedback;
}
async function answer(id){const p=playing;if(!p||p.lock||p.badIds.includes(id)||p.correctIds.includes(id)||p.eliminated.includes(id))return;window.WhAnswerSound?.unlock();p.lock=true;let done=false,good=false,feedback='',reveal=[],advanced; const selected=[...document.querySelectorAll('#arena .bubble')].find(button=>button.dataset.id===id); selected?.classList.add('pending'); const status=$('#feedback'); if(p.cloud&&status){status.textContent='Checking answer…'; selected?.setAttribute('aria-busy','true');}try{if(p.cloud){const r=await submitAnswer(p,id);if(playing!==p)return;advanced=r.next;p.studyQuestion=r.studyQuestion;Object.assign(p,r.state);good=r.good;done=r.done;feedback=r.feedback;reveal=r.reveal||[];p.badIds=r.badIds||[];}else{const q=p.questions[p.index],o=q.options.find(o=>o.id===id);if(!o)throw Error('Unknown answer');p.attempts++;good=o.correct;if(good){p.correctIds.push(id);done=q.options.filter(x=>x.correct).every(x=>p.correctIds.includes(x.id));if(done){p.solved++;p.combo++;p.longest=Math.max(p.longest,p.combo);if(!p.wrong.length)p.first++;if(game.scoring)p.score+=((game.points||0)+(!p.wrong.length?game.bonus||0:0))*(p.combo>=5?3:p.combo>=3?2:1);rewardMilestone(p);feedback='Excellent! Word captured.'}else feedback='Correct! Find the remaining equivalent answer.';}else{p.wrong.push(o);p.badIds.push(id);p.wrongCount++;p.combo=0;if(!p.shield){if(game.scoring)p.score=Math.max(0,p.score-(game.penalty||0));if(game.lives)p.lives--}p.shield=false;done=p.wrong.length>=Math.max(1,game.attempts||4)||q.options.filter(o=>!o.correct).every(o=>p.badIds.includes(o.id)||p.eliminated.includes(o.id))||(game.lives&&p.lives<=0);feedback='Not quite. Try again.';if(done){feedback=q.explanation||'The correct answer is revealed.';reveal=q.options.filter(o=>o.correct).map(o=>o.id)}else if(game.hints&&p.wrong.length>=2){feedback=q.hint||'Check the meaning in context.';if(p.wrong.length>=3){const eliminate=q.options.find(o=>!o.correct&&!p.badIds.includes(o.id)&&!p.eliminated.includes(o.id));if(eliminate)p.eliminated.push(eliminate.id)}}}if(done)p.review.push({question:q,wrong:clone(p.wrong),solved:good,first:good&&!p.wrong.length,chosen:clone(p.correctIds)});if(done&&p.studyMode){p.studyQuestion=q;p.studyStarted=Date.now();}}beep(good);p.feedback=feedback;p.feedbackClass=good?'good':'bad';if(reveal.length)p.correctIds=[...new Set([...p.correctIds,...reveal])];if(done&&p.studyQuestion)renderArena();else paintAnswerFeedback(p);p.lock=true;if(done&&p.studyQuestion){
  $('#studyTitle').focus();
  if(p.cloud||preview&&runtime.online)void loadStudyExamples(p);
}else if(done){setTimeout(()=>nextQuestion(p,advanced),p.liveRoom?80:good?180:650)}else p.lock=false;}catch(e){p.lock=false;selected?.classList.remove('pending');selected?.removeAttribute('aria-busy');if(status)status.textContent=p.feedback||'Try selecting an answer again.';if(playing===p)notify(e.message)}}
async function nextQuestion(p,advanced){if(playing!==p)return;if(p.cloud){try{const r=advanced||await api('next',{session:p.session,guestToken:p.liveRoom?roomGuestToken:undefined,version:p.version},p.liveRoom?authSession.hasCredential():true);if(playing!==p)return;Object.assign(p,r.state);if(r.finished)return finish();p.question=r.question;}catch(e){p.nextPending=false;if(p.studyQuestion){const button=$('[data-act=studycontinue]');if(button)button.disabled=false;}else p.lock=false;if(game.minutes&&currentTime()>=game.minutes*60)return finish(true);return notify(e.message)}}else{if(p.studyStarted){p.pausedMs=(p.pausedMs||0)+Date.now()-p.studyStarted;p.studyStarted=0;}p.index++;if(p.index>=p.total||(game.lives&&p.lives<=0))return finish();p.question=publicQ(p.questions[p.index]);p.wrong=[];p.correctIds=[];p.eliminated=[];}p.studyQuestion=null;p.nextPending=false;p.badIds=[];p.feedback='';p.feedbackClass='';p.lock=false;renderArena();}
async function useReward(id){const p=playing;if(!p||p.lock||!p.rewards[id])return;try{if(p.cloud){const r=await api('reward',{session:p.session,guestToken:p.liveRoom?roomGuestToken:undefined,reward:id,version:p.version},p.liveRoom?authSession.hasCredential():true);if(playing!==p)return;Object.assign(p,r.state);p.feedback=r.feedback||'';}else{const q=p.questions[p.index];p.rewards[id]--;if(id==='hint')p.feedback=q.hint||'Check context and meaning.';if(id==='eliminate'){const o=q.options.find(o=>!o.correct&&!p.badIds.includes(o.id)&&!p.eliminated.includes(o.id));if(o)p.eliminated.push(o.id);else p.rewards[id]++}if(id==='life')p.lives++;if(id==='shield')p.shield=true;}if(id==='freeze')p.freezeUntil=Date.now()+10000;renderArena()}catch(e){notify(e.message)}}
let lastResult=null;
async function finish(timeout=false){stop();const p=playing;if(!p||p.finishing)return;p.finishing=true;let r;try{if(p.cloud){r=(await api('finish',{session:p.session,guestToken:p.liveRoom?roomGuestToken:undefined,timeout,version:p.version},p.liveRoom?authSession.hasCredential():true)).result}else{r={id:uid(),gameId:game.id,title:game.title,name:studentConfig.name,date:new Date().toISOString(),score:p.score,accuracy:p.solved/p.total*100,first:p.first/p.total*100,attempts:p.attempts,seconds:currentTime(),longest:p.longest,review:p.review,total:p.total,solved:p.solved};if(!preview){results.push(r);store('results',results)}}if(!preview)store('best_'+game.id,Math.max(load('best_'+game.id,0),r.score));lastResult=r;if(p.liveRoom){studentPlacementSession=p.session;studentPlacement=null;}playing=null;if(!p.liveRoom&&authSession.user?.role==='student')history.replaceState({},'','/exams/'+encodeURIComponent(game.id)+'/result');studentResultView=false;await prepareStudentReview(r);reviewPage(r)}catch(e){p.finishing=false;notify('Could not save result: '+e.message);renderArena()}}
function reviewPage(r,starOnly=false){stop();lastResult=r;const wrong=r.review.filter(q=>q.wrong?.length||!q.solved);const badges=[r.first===100?'Perfect Accuracy':'Word Detective',r.longest>=10?'IELTS Reading Champion':r.longest>=5?'Trap Breaker':'Vocabulary Hunter'];gameShell(`${roomRoute()&&studentPlacementSession?`<section id="studentPlacement" class="race-placement panel" aria-live="polite">${placementText(studentPlacement)}</section>`:''}<div class="panel hero"><div><div class="eyebrow">Hunt complete</div><h2>${esc(r.name)}, great work!</h2><p>${esc(r.title)} · ${r.solved} / ${esc(r.total)} questions solved · ${duration(r.seconds)}</p><p>${badges.map(b=>`<span class="tag">${b}</span>`).join(' ')}</p></div>${cat}</div><div class="grid" style="margin-bottom:14px"><div class="stat"><small>Total score</small><strong>${esc(r.score)}</strong></div><div class="stat"><small>Accuracy</small><strong>${fmt(r.accuracy)}</strong></div><div class="stat"><small>First-attempt accuracy</small><strong>${fmt(r.first)}</strong></div><div class="stat"><small>Longest combo</small><strong>${r.longest}</strong></div></div><div class="panel"><div class="sectionhead"><h2>Review your hunt</h2><div class="row">${authSession.user?.role==='student'?'<button class="tiny ghost" data-act="studenthistory">History</button>':''}${authSession.user?.role==='student'?'<button class="tiny ghost" data-act="studentstars">★ Starred Zone</button>':''}<button class="tiny" data-act="starfilter">${starOnly?'All questions':'★ Starred only'}</button><button class="tiny" data-act="vocabexport">Vocabulary CSV</button><button class="tiny" data-act="mistakeexport">Mistakes CSV</button></div></div><div class="row" style="margin-bottom:12px">${roomRoute()||studentResultView?'':`<button class="primary" data-act="replaywrong" ${!wrong.length?'disabled':''}>Replay mistakes (${wrong.length})</button>`}${roomRoute()||studentResultView?'':'<button class="ghost" data-act="lobby">Play again</button>'}</div>${r.review.filter(x=>!starOnly||isStarred(r,x.question)).map(x=>{const q=x.question;return `<article class="qcard"><div class="row"><span class="tag">${esc(kinds[q.type])}</span><span class="grow"></span><button class="tiny" data-act="star" data-id="${esc(q.id)}">${isStarred(r,q)?'★':'☆'}</button></div><h3>${esc(q.prompt)}</h3><p>${esc(q.context)}</p>${q.options.map(o=>`<div class="choice ${o.correct?'correct':x.wrong.some(w=>w.id===o.id)?'wrong':''}">${o.correct?'✓ ':x.wrong.some(w=>w.id===o.id)?'✕ ':''}${esc(o.text)}<p class="review-meaning" lang="vi">${esc(optionMeaning(q,o)||'Chưa có nghĩa tiếng Việt.')}</p></div>`).join('')}${q.vi?`<p class="review-meaning" lang="vi"><strong>Nghĩa của từ/cụm từ:</strong> ${esc(q.vi)}</p>`:''}${q.example?`<p class="review-example"><strong>Ví dụ:</strong> ${esc(q.example)}</p>`:''}</article>`}).join('')||'<div class="empty">No items to review.</div>'}</div>`);if(roomRoute()&&studentPlacementSession&&!studentPlacement)void refreshPlacement();}
async function copy(t){try{await navigator.clipboard.writeText(t);notify('Link copied.')}catch{prompt('Copy this link:',t)}}
app.addEventListener('input',e=>{if(e.target.id==='searchGames'){search=e.target.value;const pos=e.target.selectionStart;$('#content').innerHTML=library();$('#searchGames').focus();$('#searchGames').setSelectionRange(pos,pos)}else syncForm()});
app.addEventListener('change',async e=>{const el=e.target;if(el.dataset.include!==undefined){draft[+el.dataset.include].include=el.checked;teacher()}if(el.dataset.form==='difficulty'){form.difficulty=el.value;form.distractors=el.value==='Easy'?3:el.value==='Medium'?5:7;teacher()}if(el.id==='bankFiles'||el.id==='customFile'){const fs=[...el.files];for(const f of fs){try{notify('Extracting '+f.name);const t=await extractFile(f);if(el.id==='bankFiles')addSource(f.name,t,$('#sourceTopic')?.value,$('#sourceLevel')?.value);else{text=t;title=f.name}}catch(err){notify(f.name+': '+err.message)}}teacher()} });
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id,scope=b.dataset.scope||'draft',g=workspace.data.games.find(x=>x.id===id);try{if($('.layout'))syncForm();switch(a){case'onlinetimesummary':await showOnlineTime(b);break;case'adventuregrant':await toggleAdventureGrant(b);break;case'adventure':await openAdventure(b);break;case'studentexperience':showStudentWelcome(true);break;case'nav':if(authSession.user?.role==='student'){runtime.notice='Students can only access the Word Hunter and Knowledge Library and take activities.';student();break}if(id==='settings'){page='settings';history.replaceState({},'','/settings');teacher();break;}if(id==='classroom'){page='classroom';history.replaceState({},'','/classroom');teacher();break;}if(id==='decoder'){showDecoder();break;}if(id==='battlefield'){showBattlefield();break;}if(id==='decision'){showDecision();break;}if(id==='readingStudio'||id==='readingEscape'){showReading(id==='readingStudio'?'studio':'escape');break;}if(id==='scanning'){
  showScanningZone();
  break;
}if(id==='feedback'){
  if(authSession.user?.role!=='admin')throw Error('Admin access required.');
  page=id;
  history.replaceState({},'','/admin/feedback');
  await showFeedbackInbox();
  break;
}page=id;if(id==='knowledge'){history.replaceState({},'','/knowledge-library');await window.WhKnowledgeLibrary.load()}else history.replaceState({},'','/');if(id==='admin'){if(authSession.user?.role!=='admin')throw Error('Admin access required.');await refreshAdminDashboard()}teacher();if(id==='progress'&&runtime.online){await loadReadingLiveResults();teacher();await refreshOnlineProgress();}break;case'librarycategory':
  if(id!=='vocabulary'&&id!=='paraphrase')break;
  if(authSession.user?.role==='student'){
    examLibraryCategory=id;
    store('examLibraryCategory',id);
    student();
  }else{
    libraryCategory=id;
    store('libraryCategory',id);
    teacher();
  }
  break;case'studentdecoder':{showDecoder();break;}case'studentbattlefield':{showBattlefield();break;}case'studentdecision':{showDecision();break;}case'studentreadingstudio':case'studentreadingescape':{showReading(a==='studentreadingstudio'?'studio':'escape');break;}case'studentscanning':{
  if(authSession.user?.role==='student')showScanningZone();
  break;
}case'studentprofile':{const r=await api('studentProfileView',{studentId:id},true);modal({title:'Student profile',body:window.WhStudentSettings.profileHtml(r.profile)});break;}case'studentmilestones':case'studentsettings':{
  if(authSession.user?.role!=='student')break;
  studentPage='settings';
  history.replaceState({},'','/settings');
  student();
  break;
}case'studentfeedback':{
  if(authSession.user?.role!=='student')break;
  studentPage='feedback';
  history.replaceState({},'','/feedback');
  student();
  break;
}case'refreshfeedback':await showFeedbackInbox();break;
case'morefeedback':await showFeedbackInbox(true);break;
case'feedbackimage':{
  if(authSession.user?.role!=='admin')break;
  const actor=authSession.user;
  b.disabled=true;
  try{
    const {image}=await api('adminFeedbackImage',{id},true);
    if(authSession.user===actor&&page==='feedback'){
      const panel=modal({title:'Ảnh đính kèm',body:'<img class="feedback-full-image" alt="Ảnh lỗi do học sinh gửi">'});
      panel.querySelector('img').src=image;
    }
  }finally{b.disabled=false;}
  break;
}case'studenthistory':{studentPage='history';history.replaceState({},'','/history');await showStudentHistory();break;}case'morehistory':await showStudentHistory(true);break;case'studentstars':{studentPage='starred';history.replaceState({},'','/starred-questions');student();await loadStudentStars();if(studentPage==='starred'&&authSession.user?.role==='student')student();break;}case'starmode':if(Object.hasOwn(window.WhVocabulary.modes,id)){starMode=id;student();}break;case'unstarvocab':{b.disabled=true;try{await window.WhVocabulary.remove(id);}finally{if(studentPage==='starred'&&authSession.user?.role==='student')student();}break;}case'unstarstudent':{const item=studentStars.find(item=>item.key===id);if(item){for(const el of document.querySelectorAll('[data-star-key]')){if(el.open)starredExpanded.add(el.dataset.starKey);else starredExpanded.delete(el.dataset.starKey);}b.disabled=true;try{await changeStudentStar(item,item.question,true);}finally{if(studentPage==='starred'&&authSession.user?.role==='student')student();}}break;}case'studentclassroom':studentPage='classroom';history.replaceState({},'','/classroom');student();break;case'studentknowledge':studentPage='knowledge';history.replaceState({},'','/knowledge-library');await window.WhKnowledgeLibrary.load();student();break;case'knowledge-book':await window.WhKnowledgeLibrary.openBook(id);if(authSession.user?.role==='student')student();else teacher();break;case'knowledge-books':window.WhKnowledgeLibrary.closeBook();if(authSession.user?.role==='student')student();else teacher();break;case'knowledge-chapter':window.WhKnowledgeLibrary.setChapter(id);if(authSession.user?.role==='student')student();else teacher();break;case'knowledge-lesson':window.WhKnowledgeLibrary.setLesson(id);if(authSession.user?.role==='student')student();else teacher();break;case'knowledge-search':window.WhKnowledgeLibrary.setQuery($('#knowledgeSearch')?.value||'');if(authSession.user?.role==='student')student();else teacher();break;case'knowledge-clear-search':window.WhKnowledgeLibrary.setQuery('');if(authSession.user?.role==='student')student();else teacher();break;case'refreshprogress':await refreshOnlineProgress();break;case'staffinvite':{const email=prompt('Staff email');if(!email)break;const role=prompt('Role: teacher (new account) or admin (upgrade in Teacher Settings)','teacher');if(!role)break;const result=await api('createStaffInvite',{email,role},true);modal({title:'One-time invitation',body:'<p>Expires in 24 hours. Send privately to the intended staff member.</p>'+(role==='admin'?'<p>The teacher enters this code in Settings → Upgrade to Admin.</p>':'')+'<input readonly value="'+esc(result.code)+'">'});break;}case'refreshadmin':await refreshAdminDashboard();teacher();break;case'toggleadminowned':{
  if(authSession.user?.role!=='admin')throw Error('Admin access required.');
  if(!g||pendingGameProtection.has(id))break;
  const previous=g.adminOwned===true;
  const next=!previous;
  pendingGameProtection.add(id);
  g.adminOwned=next;
  teacher();
  const owner=authSession.snapshot();
  const request=workspace.enqueue(scope=>scope.request('setGameProtection',{id,protected:next}),owner);
  try{await request;if(authSession.isCurrent(owner))await loadCloud(owner)}
  catch(error){
    if(authSession.isCurrent(owner)){
      const current=workspace.data.games.find(game=>game.id===id);
      if(current)current.adminOwned=previous;
      if(authSession.user?.role==='admin')notify(error.message);
    }
  }finally{
    if(authSession.isCurrent(owner)){
      pendingGameProtection.delete(id);
      if(page==='library'&&$('.layout')&&authSession.user?.role==='admin')teacher();
    }
  }
  break;
}case'deleteattempt':{
  const attempt = onlineAttempts.find(r=>r.id===id);
  if (!attempt || !confirm('Xóa lượt làm bài của '+attempt.name+' trong bài '+attempt.title+' khỏi bảng tiến độ?')) break;
  b.disabled = true;
  try {
    await api('deleteAttempt',{id},true);
    if (page==='progress' && $('#progressRows')) {
      onlineAttempts = onlineAttempts.filter(r=>r.id!==id);
      renderOnlineProgress();
      await refreshOnlineProgress();
    }
    notify('Đã xóa lượt làm bài.');
  } finally { b.disabled = false; }
  break;
}case'progressreview':{const r=await api('progressReview',{id},true);modal({title:esc(r.name+' · '+r.title),body:questionActivity(r.review)});break}case'mode':mode=id;teacher();break;case'setup':setupDialog();break;case'importai':importAI();break;case'practice':readStudent();studentConfig.practice=id;lobby(game,preview);break;case'new':resetDraft();break;case'generate':await generate();break;case'extract':await generate(id);break;case'mark':{const el=$('#readingText'),s=el.value.slice(el.selectionStart,el.selectionEnd).trim();if(!s)return notify('Select words in the passage first.');if(!marks.includes(s))marks.push(s);teacher();break}case'unmark':marks=marks.filter(m=>m!==id);teacher();break;case'manual':questionEditor(scope,-1);break;case'editq':questionEditor(scope,+id);break;case'delq':{const arr=scope==='bank'?workspace.data.bank:draft;arr.splice(+id,1);if(scope==='bank')save();teacher();break}case'addoption':$('#qoptions').insertAdjacentHTML('beforeend',optionEditor());break;case'removeoption':b.closest('.optedit').remove();break;case'closemodal':closemodal();break;case'selectall':case'deselect':draft.forEach(q=>q.include=a==='selectall');teacher();break;case'addsource':addSource($('#sourceName').value,$('#sourceText').value,$('#sourceTopic').value,$('#sourceLevel').value);teacher();break;case'editsource':{const s=workspace.data.sources.find(x=>x.id===id);modal({title:'Edit source',body:`<label class="field"><span>Title</span><input id="editSourceName" value="${esc(s.name)}"></label><label class="field"><span>Topic</span><input id="editSourceTopic" value="${esc(s.topic)}"></label><label class="field"><span>Level</span><input id="editSourceLevel" value="${esc(s.level)}"></label><textarea id="editSourceText" rows="12">${esc(s.text)}</textarea><button class="primary" id="saveSource">Save</button>`});$('#saveSource').onclick=()=>{s.name=$('#editSourceName').value;s.topic=$('#editSourceTopic').value;s.level=$('#editSourceLevel').value;s.text=$('#editSourceText').value;save();closemodal();teacher()};break}case'delsource':if(confirm('Delete this source? Existing questions remain.')){workspace.data.sources=workspace.data.sources.filter(x=>x.id!==id);save();teacher()}break;case'savegame':case'publish':case'publishshare':{const x=currentGame(a!=='savegame');workspace.data.games=workspace.data.games.filter(y=>y.id!==x.id);workspace.data.games.unshift(x);await save();editing=x.id;page='library';teacher();notify(a==='savegame'?'Draft saved.':'Game published.');if(a==='publishshare')await shareGame(x);break}case'preview':lobby(currentGame(),true);break;case'demo':lobby(seed().games[0],true);break;case'playgame':lobby(g,true);break;case'editgame':loadGame(g);break;case'duplicate':workspace.data.games.unshift({...clone(g),id:uid(),title:g.title+' (copy)',adminOwned:false,published:false,pinned:false,studentLibrary:false});await save();teacher();break;case'pin':if(g.adminOwned&&authSession.user?.role!=='admin')throw Error('Duplicate this admin-managed game before changing it.');g.pinned=!g.pinned;await save();teacher();break;case'rename':{const n=prompt('Game name',g.title);if(n===null)break;const f=prompt('Folder',g.folder||'');g.title=n.trim()||g.title;if(f!==null)g.folder=f;await save();teacher();break}case'togglepub':g.published=!g.published;if(!g.published)g.studentLibrary=false;await save();teacher();break;case'assignlibrary':{
  if(!g||pendingAssignments.has(id)||g.adminOwned&&authSession.user?.role!=='admin')break;
  const assigned=!g.studentLibrary;
  const previous={studentLibrary:g.studentLibrary,published:g.published};
  pendingAssignments.add(id);
  g.studentLibrary=assigned;
  if(assigned)g.published=true;
  teacher();
  const owner=authSession.snapshot();
  try{
    if(runtime.online){
      await workspace.enqueue(scope=>scope.request('setStudentAssignment',{id,assigned}),owner);
      if(authSession.isCurrent(owner))await loadCloud(owner);
    }else await save();
    if(authSession.isCurrent(owner))notify(assigned?'Assigned to the student library.':'Removed from the student library.');
  }catch(error){
    if(authSession.isCurrent(owner)){
      Object.assign(g,previous);
      if(authSession.user)notify(error.message);
    }
  }finally{
    if(authSession.isCurrent(owner)){
      pendingAssignments.delete(id);
      if(page==='library'&&$('.layout')&&(!runtime.online||authSession.user))teacher();
    }
  }
  break;
}case'deletegame':{
  if(!g||g.adminOwned&&authSession.user?.role!=='admin')break;
  workspace.data.games=workspace.data.games.filter(game=>game.id!==id);
  teacher();
  if(!runtime.online){await save();break;}
  pendingGameDeletes.set(id,g);
  if(!gameDeleteBatch){
    // Group rapid clicks into one small request, ordered with existing workspace writes.
    const owner=authSession.snapshot();
    gameDeleteBatch=setTimeout(()=>{
      gameDeleteBatch=null;
      if(!authSession.isCurrent(owner))return;
      const batch=new Map(pendingGameDeletes);
      pendingGameDeletes.clear();
      if(!batch.size)return;
      void workspace.enqueue(async scope=>{
        try{
          const ids=[...batch.keys()];
          for(let i=0;i<ids.length;i+=200){
            const {deleted}=await scope.request('deleteGames',{ids:ids.slice(i,i+200)});
            for(const id of deleted)batch.delete(id);
          }
          if(batch.size)notify('Some games are protected and were kept.');await loadCloud(owner);
        }catch(error){if(scope.active())notify('Could not confirm game deletion: '+error.message);}
        finally{
          if(scope.active()){
            for(const [id,game] of batch)if(!workspace.data.games.some(item=>item.id===id))workspace.data.games.push(game);
            if(page==='library'&&$('.layout')&&authSession.user)teacher();
          }
        }
      },owner).catch(error=>{if(authSession.isCurrent(owner))notify(error.message);});
    },220);
  }
  break;
}case'designroom':liveRoomDesign(g);break;
case'createroom':{
  b.disabled=true;
  try{const {room}=await api('createRoom',{gameId:id,practice:$('#roomPractice').value,motion:$('#roomMotion').value,speed:$('#roomSpeed').value,sound:$('#roomSound').checked,mascot:$('#roomMascot').checked},true);store('lastLiveRoom',room);teacher();openRoomBoard(room);}finally{b.disabled=false;}
  break;
}case'openlastroom':{const room=load('lastLiveRoom',null);if(room)openRoomBoard(room);break}
case'launchroom':{
  const roomId=teacherRoomId;b.disabled=true;
  try{const {room}=await api('startRoom',{id:roomId},true);store('lastLiveRoom',room);clearTimeout(roomBoardTimer);await refreshRoomBoard(roomId);}finally{b.disabled=false;}
  break;
}case'fullscreenroom':{
  const overlay=$('.race-overlay');
  if(!overlay)break;
  if(document.fullscreenElement===overlay)await document.exitFullscreen();
  else if(overlay.requestFullscreen)await overlay.requestFullscreen();
  break;
}case'revealroom':{
  if(b.dataset.revealed==='true'){showRacePodium(podiumBoard);break;}
  $('#roomRevealConfirm').hidden=false;
  $('[data-act=confirmreveal]').focus();
  break;
}case'cancelreveal':$('#roomRevealConfirm').hidden=true;$('[data-act=revealroom]').focus();break;
case'confirmreveal':{
  const idRoom=teacherRoomId;
  if(!idRoom)break;
  b.disabled=true;
  try{
    const {board}=await api('revealRoom',{id:idRoom},true);
    if(teacherRoomId!==idRoom)break;
    clearTimeout(roomBoardTimer);
    await refreshRoomBoard(idRoom);
    const confirmation=$('#roomRevealConfirm');
    if(confirmation)confirmation.hidden=true;
    showRacePodium(board);
  }finally{b.disabled=false;}
  break;
}case'hidepodium':$('#roomPodium').hidden=true;$('[data-act=revealroom]').focus();break;
case'copyroom':await copy(roomLink(teacherRoomId));break;
case'sharegame':if(!g.published){g.published=true;await save();teacher()}await shareGame(g);break;case'copylink':await shareGame(g);break;case'invite':{const name=prompt('Student display name');if(!name?.trim())break;const r=await api('invite',{id:g.id,name:name.trim()},true);await copy(linkFor(g,r.invite));break}case'qr':{const url=linkFor(g);await script('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js','QRCode');modal({title:'Student QR code',body:`<div id="qrcode" style="display:grid;place-items:center;margin:15px"></div><p style="overflow-wrap:anywhere">${esc(url)}</p><button class="primary" id="qrCopy">Copy link</button>`});new QRCode($('#qrcode'),{text:url,width:220,height:220});$('#qrCopy').onclick=()=>copy(url);break}case'backup':downloadJSON();break;case'studentlibrary':studentPage='exams';history.replaceState({},'','/exams');await loadStudentLibrary();break;case'takeactivity':location.href='/exams/'+encodeURIComponent(id)+'/take';break;case'logout':{
  clearTimeout(onlineTimeTimer);
  authSession.clearWelcome();
  closeAdventure();
  const owner=authSession.snapshot();
  try{if(authSession.hasCredential())await api('logout',{},true)}catch{}
  if(!authSession.isCurrent(owner))break;
  authSession.clear();
  resetAccountView();
  history.replaceState({},'','/login');
  login();
  break;
}case'backteacher':if(['teacher','admin'].includes(authSession.user?.role))teacher();else{runtime.notice='Students can only access the Word Hunter and Knowledge Library and take activities.';student()}break;case'motion':readStudent();studentConfig.motion=id;lobby(game,preview);break;case'start':await startGame();break;case'answer':await answer(id);break;case'studycontinue':{const p=playing;if(!p?.studyQuestion||p.nextPending)break;p.nextPending=true;b.disabled=true;await nextQuestion(p);break}case'reward':await useReward(id);break;case'togglemotion':studentConfig.motion=studentConfig.motion==='floating'?'static':'floating';renderArena();break;case'lobby':lobby(game,preview);break;case'star':{
   const result=lastResult,q=result?.review?.find(entry=>entry.question.id===id)?.question;
   if(!q)break;
   if(authSession.user?.role==='student'&&result.userId){
     b.disabled=true;
     try{await changeStudentStar(result,q,isStarred(result,q));}
     finally{if(lastResult===result&&b.isConnected)reviewPage(result,starView);}
   }else{stars[id]=!stars[id];store('stars',stars);reviewPage(result,starView);}
   break;
 } case'starfilter':starView=!starView;reviewPage(lastResult,starView);break;case'replaywrong':await startGame(lastResult.review.filter(x=>x.wrong.length||!x.solved).map(x=>x.question.id));break;case'vocabexport':csv([['Target','Context','Correct','Vietnamese','Explanation'],...lastResult.review.map(x=>[x.question.prompt,x.question.context,x.question.options.filter(o=>o.correct).map(o=>o.text).join('; '),x.question.vi,x.question.explanation])],'word-hunter-vocabulary.csv');break;case'mistakeexport':csv([['Target','Wrong answer','Trap','Explanation'],...lastResult.review.flatMap(x=>x.wrong.map(o=>[x.question.prompt,o.text,o.trap,o.explanation]))],'word-hunter-mistakes.csv');break;case'refreshreadingresults':await loadReadingLiveResults();if(page==='progress'&&$('#readingProgressDetails')){$('#readingProgressDetails').innerHTML=readingLivePanel();await refreshOnlineProgress();}else teacher();break;}}catch(err){notify(err.message)}});
let starView=false;
const inviteCode=()=>new URLSearchParams(location.search).get('invite');
function resetAccountView(){
  celebrations?.reset();
  expAccount=expRequest=seenBattleExp=null;
  stop();clearProgressRefresh();closemodal();
  clearTimeout(roomWaitTimer);clearTimeout(studentPlacementTimer);
  roomJoinSession=null;roomGuestToken=null;studentPlacementSession=null;studentRoom=null;
  game=null;playing=null;preview=false;lastResult=null;studentResultView=false;
  adminDashboardData=null;
  feedbackInbox={items:[],hasMore:false,loading:false,error:''};
  feedbackUnread=false;feedbackLastCheck=0;feedbackOwner='';
  milestonesData=null;milestonesError='';
  historyAttempts=[];readingHistoryAttempts=[];historyHasMore=false;historyError='';historyLoading=false;
  studentStars=[];studentStarsLoaded=false;studentStarsOwner=null;starredExpanded.clear();starMode='exam';
  progressRequest++;onlineAttempts=[];readingLiveResults=[];readingLiveError='';
  clearTimeout(gameDeleteBatch);gameDeleteBatch=null;pendingGameDeletes.clear();
  pendingGameProtection.clear();pendingAssignments.clear();
  workspace.reset();runtime.clearAccountView();results=[];
}
function login(){clearTimeout(onlineTimeTimer);restoreAdventure=false;closeAdventure();window.WhDecoder?.unmount();window.WhBattlefield?.unmount();window.WhDecision?.unmount();window.WhScanningZone.unmount();window.WhReading?.unmount();window.WhRoleUI.login({app,cat,api,notify,notice:esc(runtime.notice),onAuthenticated:async (result,remember)=>{
  authSession.acceptAuthentication(result,remember);
  runtime.notice='';
  await init();
}})}

let historyAttempts=[],readingHistoryAttempts=[],historyHasMore=false,historyError='',historyLoading=false;
let milestonesData=null,milestonesError='';
async function showStudentMilestones(){
  const user=authSession.user;
  milestonesData=null;
  milestonesError='';
  student();
  try{
    const progress=await api('studentMilestones',{},true);
    if(authSession.user===user)milestonesData=progress;
  }catch(error){if(authSession.user===user)milestonesError=error.message;}
  if(authSession.user===user&&studentPage==='milestones')student();
}
async function showStudentHistory(append=false){
  if(historyLoading)return;
  const user=authSession.user;
  historyLoading=true;historyError='';
  if(!append){historyAttempts=[];readingHistoryAttempts=[];historyHasMore=false;}
  student();
  try{
    const [result,readingResult]=await Promise.all([api('studentHistory',{offset:historyAttempts.length},true),
      append?Promise.resolve(null):api('readingHistory',{},true).catch(()=>null)]);
    if(authSession.user!==user)return;
    historyAttempts=[...historyAttempts,...result.attempts];
    if(readingResult)readingHistoryAttempts=readingResult.attempts||[];
    historyHasMore=result.hasMore;
  }catch(error){if(authSession.user===user)historyError=error.message;}
  finally{historyLoading=false;if(authSession.user===user&&studentPage==='history')student();}
}
function historyPage(){
  const rows=historyAttempts.map(item=>`<tr>
    <td>${esc(item.title||'Activity')}</td>
    <td>${esc(new Date(item.date).toLocaleString('vi-VN'))}</td>
    <td>${esc(item.score??'—')}</td>
    <td>${Number.isFinite(item.accuracy)?Math.round(item.accuracy)+'%':'—'}</td>
    <td>${esc(item.solved??'—')} / ${esc(item.total??'—')}</td>
    <td><a href="/exams/${encodeURIComponent(item.gameId)}/result?attempt=${encodeURIComponent(item.id)}">View Results</a></td>
  </tr>`).join('');
  return `<section class="panel"><div class="sectionhead"><h2>Lượt đã làm · Word Hunter</h2><button class="tiny ghost" data-act="studenthistory" ${historyLoading?'disabled':''}>Làm mới</button></div>
    ${rows?`<div class="tablewrap"><table><thead><tr><th>Bài</th><th>Ngày làm</th><th>Điểm</th><th>Chính xác</th><th>Đã giải</th><th>Kết quả</th></tr></thead><tbody>${rows}</tbody></table></div>`:historyLoading?'':'<p>Chưa có lượt làm bài đã lưu.</p>'}
    ${historyError?`<p role="alert">${esc(historyError)}</p>`:''}${historyLoading?'<p role="status">Đang tải…</p>':''}
    ${historyHasMore?`<button class="ghost" data-act="morehistory" ${historyLoading?'disabled':''}>Xem thêm</button>`:''}
  </section><section class="panel"><div class="sectionhead"><h2>Reading History</h2></div>
    <div class="tablewrap"><table><thead><tr><th>Test</th><th>Mode</th><th>Date</th><th>Result</th><th></th></tr></thead><tbody>${readingHistoryAttempts.map(item=>`<tr>
      <td>${esc(item.title)}</td><td>${item.mode==='studio'?'Reading Studio':'Escape Room'}</td><td>${esc(new Date(item.createdAt).toLocaleString('vi-VN'))}</td>
      <td>${item.submittedAt?esc(item.score+'/'+item.count):'In progress'}</td><td><a href="/${item.mode==='studio'?'reading-studio':'reading-escape-room'}/attempt/${encodeURIComponent(item.id)}">${item.submittedAt?'View Results':'Continue'}</a></td>
    </tr>`).join('')||'<tr><td colspan="5">No Reading attempts yet.</td></tr>'}</tbody></table></div></section>`;
}
function student(){
  if(studentPage!=='settings')void syncStudentExp().catch(()=>{});
  window.WhDecoder?.unmount();
  resetStudentStarAccount();
  window.WhBattlefield?.unmount();window.WhDecision?.unmount();
  window.WhScanningZone.unmount();window.WhReading?.unmount();
  clearProgressRefresh();
  stop();
  preview=false;
  playing=null;
  window.WhRoleUI.student({
    app,
    email:esc(authSession.user?.email||''),
    language:studentLanguage(),
    decoderEnabled:runtime.decoderEnabled,
    demoStudent:authSession.user?.demoStudent===true,
    games:runtime.studentGames.filter(game=>gameMatchesCategory(game,examLibraryCategory)).map(game=>({
      ...game, type:kinds[game.type]||'Learning activity'
    })),
    categoryHtml:libraryCategoryButtons(examLibraryCategory),
    emptyMessage:studentLanguage()==='vi'?(runtime.studentGames.length?'Chưa có hoạt động được giao trong danh mục này.':'Giáo viên chưa giao hoạt động nào.'):(runtime.studentGames.length?'No assigned activities in this category.':'No activities have been assigned by your teacher yet.'),
    notice:esc(runtime.notice),
    page:studentPage,
    knowledgeHtml:studentPage==='knowledge'?knowledgePage():'',
    starredHtml:studentPage==='starred'?starredPage():'',
    historyHtml:studentPage==='history'?historyPage():'',
    milestonesHtml:studentPage==='milestones'?window.WhEngagement.progress(milestonesData,milestonesError,esc):'',
    feedbackHtml:studentPage==='feedback'?window.WhEngagement.feedbackForm():''
  });
  window.WhStarredReview.mount();
  paintAdventure();
  if(studentPage==='classroom')window.WhClassroom.mount($('#classroomApp'),{api,user:authSession.user,copy});
  if(studentPage==='settings')window.WhStudentSettings.mount($('#studentSettingsApp'),{api,celebrations,user:authSession.user,decoderEnabled:runtime.decoderEnabled,language:studentLanguage(),loadExp:()=>syncStudentExp(true),onName:name=>{authSession.user.displayName=name;},onPasswordChanged:()=>{notify('Password changed. Sign in again.');document.querySelector('[data-act="logout"]')?.click();}});
  celebrations?.decorate();
  if(studentPage==='feedback')window.WhEngagement.bindFeedback($('#studentFeedbackForm'),api);
}
async function loadStudentLibrary(){const result=await api('studentLibrary',{},true);runtime.studentGames=result.games||[];student()}
const readingRoute=()=>location.pathname.match(/^\/(reading-studio|reading-escape-room)(?:\/(room|attempt)\/([a-zA-Z0-9_-]{1,100}))?\/?$/);
const scanningRoute=()=>location.pathname.match(/^\/scanning-zone(?:\/([0-9a-f-]{36}))?\/?$/);
const scanningRoomRoute=()=>location.pathname.match(/^\/scanning-zone\/room\/([0-9a-f-]{36})\/?$/)?.[1];
function showScanningRoom(roomId){
  window.WhScanningZone.unmount();window.WhReading?.unmount();
  clearProgressRefresh();
  stop();
  const host=new URLSearchParams(location.search).get('host')==='1';
  app.innerHTML='<main class="scan-room-shell"><header class="scan-room-brand"><img class="reasy-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291"></header><div id="scanningRoom"></div></main>';
  window.WhScanningZone.mount($('#scanningRoom'),{api,user:authSession.user,roomId,host,copy});
}
function showScanningZone(levelId){
  if(!['teacher','admin','student'].includes(authSession.user?.role))return;
  const isTeacher=authSession.user.role!=='student';
  if(isTeacher){page='scanning';teacher();}
  else{studentPage='scanning';student();}
  window.WhScanningZone.mount($('#scanningZone'),{
    api,user:authSession.user,teacher:isTeacher,isAdmin:authSession.user.role==='admin',levelId,copy,modal,script,
  });
}
function showBattlefield(roomId){if(!authSession.user)return;history.replaceState({},'','/battlefield'+(roomId?'/'+roomId:''));if(authSession.user.role==='student'){studentPage='battlefield';student();}else{page='battlefield';teacher();}window.WhBattlefield.mount(document.querySelector("#battlefieldApp"),{api,user:authSession.user,roomId});}
const decisionRoomRoute=()=>location.pathname.match(/^\/decision-making\/room\/([0-9a-f-]{36})\/?$/)?.[1];
function showDecisionRoom(roomId){
  window.WhScanningZone.unmount();window.WhReading?.unmount();clearProgressRefresh();stop();
  const host=new URLSearchParams(location.search).get('host')==='1';
  app.innerHTML='<main class="scan-room-shell"><header class="scan-room-brand"><img class="reasy-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291"></header><div id="decisionRoom"></div></main>';
  window.WhDecision.mount($('#decisionRoom'),{api,user:authSession.user,roomId,host,copy});
}
function showDecision(){
  if(!authSession.user)return;
  const assignment=new URLSearchParams(location.search).get('classAssignment'),content=new URLSearchParams(location.search).get('content');
  history.replaceState({},'','/decision-making'+(assignment&&content?'?classAssignment='+encodeURIComponent(assignment)+'&content='+encodeURIComponent(content):''));
  if(authSession.user.role==='student'){studentPage='decision';student();}
  else{page='decision';teacher();}
  window.WhDecision.mount($('#decisionApp'),{api,user:authSession.user,assignment,content});
}
function showDecoder(direct=false){
  if(!authSession.user||!runtime.decoderEnabled)return;
  const params=direct?new URLSearchParams(location.search):new URLSearchParams();
  if(!direct)history.replaceState({},'','/decoding-lab');
  if(authSession.user.role==='student'){studentPage='decoder';student();}
  else{page='decoder';teacher();}
  window.WhDecoder.mount($('#decoderApp'),{api,user:authSession.user,passage:params.get('passage'),attempt:params.get('attempt'),assignment:params.get('classAssignment'),content:params.get('content')});
}
function showReading(mode,options={}){
  const role=authSession.user?.role, teacherAccess=role==='teacher'||role==='admin';
  window.WhScanningZone.unmount();window.WhReading?.unmount();
  clearProgressRefresh();stop();
  if(teacherAccess){page=mode==='studio'?'readingStudio':'readingEscape';teacher();}
  else if(role==='student'){studentPage=mode==='studio'?'readingStudio':'readingEscape';student();}
  else{app.innerHTML='<main class="scan-room-shell"><header class="scan-room-brand"><img class="reasy-logo" src="/reasy-logo.webp" alt="Reasy" width="720" height="291"></header><div id="readingApp"></div></main>';}
  window.WhReading.mount($('#readingApp'),{api,user:authSession.user,mode,copy,...options});
}
let studentResultView=false;
const loadCloud = captured=>workspace.loadCloud(captured);
function workspaceUnavailable(error){
  if(error.code==='SESSION_CHANGED'||error.status===401&&!authSession.user)return;
  gameShell(`<section class="panel"><h2>Không tải được dữ liệu Reasy</h2><p>${esc(error.message)}</p><button id="retryWorkspace" class="primary">Thử lại</button></section>`);
  $('#retryWorkspace').onclick=()=>void init();
}
async function init(){
  if(location.protocol!=='file:'){try{runtime.applyConfig(await api('config'))}catch{}}
  if(runtime.online){
    if(authSession.hasCredential()){
      try{
        const restored=await authSession.restore(api);
        if(restored==='superseded')return;
        if(restored==='restored'||restored==='changed'){
          if(restored==='changed')resetAccountView();
          scheduleOnlineTime();
          restoreAdventure=!!authSession.user.adventure?.active&&['/','/login','/admin','/exams','/exam-library'].includes(location.pathname)&&!location.search;
        }else resetAccountView();
      }catch(error){workspaceUnavailable(error);return}
    }
    runtime.applyRole(authSession.user);
    window.WhDecoderEnabled=runtime.decoderPublic;
    if(runtime.decoderEnabled)window.WhVocabulary.modes.decoder='Decoding Lab';else delete window.WhVocabulary.modes.decoder;
    const path=location.pathname.replace(/\/$/,'')||'/';
    if(authSession.shouldShowWelcome()){showStudentWelcome();return;}
    if(authSession.user?.role==='student'&&(route()||roomRoute()))void syncStudentExp().catch(()=>{});
    if(authSession.user?.role==='student'&&['/','/login','/exams','/exam-library'].includes(path))studentPage='exams';const classWordHost=new URLSearchParams(location.search).get('classWordHost');if(classWordHost&&authSession.user?.role!=='student'&&authSession.user){try{await loadCloud();page='classroom';history.replaceState({},'','/');teacher();const {room}=await api('roomInfo',{id:classWordHost},true);openRoomBoard(room);}catch(error){workspaceUnavailable(error);}return;}if(scanningRoomRoute()){showScanningRoom(scanningRoomRoute());return}if(decisionRoomRoute()&&authSession.user){showDecisionRoom(decisionRoomRoute());return}if(authSession.user&&/^\/battlefield(?:\/[a-f0-9-]{36})?$/.test(path)){showBattlefield(path.split('/')[2]);return}if(path==='/decoding-lab'&&authSession.user&&runtime.decoderEnabled){if(authSession.user.role!=='student'){try{await loadCloud()}catch(error){workspaceUnavailable(error);return}}showDecoder(true);return}if(path==='/decision-making'&&authSession.user){if(authSession.user.role!=='student'){try{await loadCloud()}catch(error){workspaceUnavailable(error);return}}showDecision();return}const readingPath=readingRoute();if(readingPath&&(authSession.user||readingPath[1]==='reading-escape-room'&&readingPath[2]==='room'&&new URLSearchParams(location.search).get('host')!=='1')){if(authSession.user&&authSession.user.role!=='student'){try{await loadCloud()}catch(error){workspaceUnavailable(error);return}} const query=new URLSearchParams(location.search);showReading(readingPath[1]==='reading-studio'?'studio':'escape',{roomId:readingPath[2]==='room'?readingPath[3]:undefined,attemptId:readingPath[2]==='attempt'?readingPath[3]:undefined,host:query.get('host')==='1',historyView:query.get('view')==='history'});return}if(!authSession.user&&!roomRoute()){if(path!=='/login'){authSession.redirectToLogin()}login();return}if(authSession.user?.role==='student'&&path==='/classroom'){studentPage='classroom';student();return}if(authSession.user?.role==='student'&&!['/','/login','/exams','/exam-library','/knowledge-library','/starred-questions','/history','/learning-progress','/settings','/feedback'].includes(path)&&!scanningRoute()&&!/^\/(?:exams|exam-library)\/[^/]+\/(?:take|result)$/.test(path)){history.replaceState({},'','/exams');runtime.notice='Students only have permission to access the Word Hunter and Knowledge Library and take activities.'}if(authSession.user?.role==='student'&&path==='/knowledge-library')studentPage='knowledge';if(authSession.user?.role==='student'&&path==='/starred-questions')studentPage='starred';if(authSession.user?.role==='student'&&path==='/history')studentPage='history';if(authSession.user?.role==='student'&&(path==='/learning-progress'||path==='/settings'))studentPage='settings';if(authSession.user?.role==='student'&&path==='/feedback')studentPage='feedback'}if(roomRoute()){
  try{if(!runtime.online)throw Error('Live Room cần kết nối online.');const {room}=await api('roomInfo',{id:roomRoute()},authSession.hasCredential());roomLobby(room);}
  catch(error){gameShell(`<div class="panel"><h2>Không vào được phòng</h2><p>${esc(error.message)}</p></div>`);}
  return;
}if(authSession.user?.role==='student'&&/\/result$/.test(location.pathname)){try{const submitted=await api('studentResult',{gameId:route(),resultId:new URLSearchParams(location.search).get('attempt')},true);studentResultView=true;await prepareStudentReview(submitted.result);reviewPage(submitted.result)}catch(error){gameShell('<div class="panel"><h2>Result unavailable</h2><p>'+esc(error.message)+'</p><button class="ghost" data-act="studentlibrary">← Word Hunter</button></div>')}return}if(route()){try{const g=runtime.online?(await api('game',{id:route(),invite:inviteCode()},true)).game:workspace.data.games.find(g=>g.id===route()&&g.published);if(!g)throw Error('Game not found or not published.');if(g.invitedName)studentConfig.name=g.invitedName;lobby(g,false)}catch(e){gameShell(`<div class="panel"><h2>Game unavailable</h2><p>${esc(e.message)}</p></div>`)}return}if(runtime.online){if(authSession.user?.role==='student'){try{if(scanningRoute()){showScanningZone(scanningRoute()[1]);return}if(studentPage==='settings'){student();return}if(studentPage==='feedback'){student();return}if(studentPage==='history'){await showStudentHistory();return}if(studentPage==='starred'){await loadStudentStars();student();return}if(studentPage==='knowledge')await window.WhKnowledgeLibrary.load();await loadStudentLibrary()}catch(error){runtime.notice=error.message;student()}return}try{await loadCloud();if(location.pathname.replace(/\/$/,'')==='/settings'){page='settings';teacher();return}if(location.pathname.replace(/\/$/,'')==='/classroom'){page='classroom';teacher();return}if(scanningRoute()){showScanningZone(scanningRoute()[1]);return}if(/^\/exam-library\/?$/.test(location.pathname)){page='library';teacher();return}if(authSession.user?.role==='admin'){if(location.pathname==='/admin/feedback'){page='feedback';await showFeedbackInbox();return}page='admin';await refreshAdminDashboard()}else if(location.pathname.replace(/\/$/,'')==='/knowledge-library'){page='knowledge';await window.WhKnowledgeLibrary.load()}else if(page==='knowledge'||page==='admin')page='studio';teacher();return}catch(error){if(error.status===401){login();return}workspaceUnavailable(error)}}else if(location.pathname.replace(/\/$/,'')==='/knowledge-library'){page='knowledge';await window.WhKnowledgeLibrary.load();teacher()}else teacher()};init();
