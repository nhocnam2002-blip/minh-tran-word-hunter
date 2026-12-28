'use strict';

// Student Progress owns its query, refresh lifecycle, rendering and actions.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhProgressController = factory();
})(typeof window === 'object' ? window : null, () => {
function create({$, api, esc, duration, runtime, authSession, modes, getPage, modal, notify, teacher, document}) {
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
    if (getPage() !== 'progress' || !runtime.online || !authSession.hasCredential() || document.hidden || !$('#progressRows')) return;
    progressRefreshTimer = setTimeout(() => { void refreshOnlineProgress(); }, 15000);
  }
  function onVisibilityChange() {
    if (document.hidden) clearProgressRefresh();
    else if (getPage() === 'progress' && $('#progressRows')) void refreshOnlineProgress();
  }
  const progressModes=modes;
  const progressSources={scan:['scanSolo','scanRoom'],decision:['decision'],battle:['battle'],decoder:['decoder']};
  const gameKey=row=>row.mode==='exam'?'exam:'+row.gameId:row.gameId;
  async function fetchProgressMode(mode,request){
    const active=()=>request===progressRequest&&getPage()==='progress'&&runtime.online&&authSession.hasCredential();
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
      if(request!==progressRequest||getPage()!=='progress'||!authSession.hasCredential()||!$('#progressRows'))return;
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
  function onChange(event) {
    if(event.target.id==='progressMode'){
      const details=$('#readingProgressDetails');if(details)details.style.display=['','studio'].includes(event.target.value)?'':'none';onlineAttempts=[];progressFailures=[];$('#progressGame').innerHTML='<option value="">All games</option>';$('#progressRows').innerHTML='';$('#progressSummary').textContent='Loading online attempts…';void refreshOnlineProgress();
    }
  }
  function onInput(event) {
    if (['progressName','progressGame','progressStatus'].includes(event.target.id)) renderOnlineProgress();
  }
  let readingLiveResults=[],readingLiveError='';
  async function loadReadingLiveResults(){
    const owner=authSession.snapshot();
    try{
      const result=await api('readingLiveResults',{},true);
      if(authSession.isCurrent(owner)){readingLiveResults=result.results;readingLiveError='';}
    }catch(error){if(authSession.isCurrent(owner)){readingLiveResults=[];readingLiveError=error.message;}}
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
  async function refreshprogressAction({}) {
    await refreshOnlineProgress();return;
  }

  async function deleteattemptAction({id, b}) {
    {
      const attempt = onlineAttempts.find(r=>r.id===id);
      if (!attempt || !confirm('Xóa lượt làm bài của '+attempt.name+' trong bài '+attempt.title+' khỏi bảng tiến độ?')) return;
      b.disabled = true;
      try {
        await api('deleteAttempt',{id},true);
        if (getPage()==='progress' && $('#progressRows')) {
          onlineAttempts = onlineAttempts.filter(r=>r.id!==id);
          renderOnlineProgress();
          await refreshOnlineProgress();
        }
        notify('Đã xóa lượt làm bài.');
      } finally { b.disabled = false; }
      return;
    }
  }

  async function progressreviewAction({id}) {
    {const r=await api('progressReview',{id},true);modal({title:esc(r.name+' · '+r.title),body:questionActivity(r.review)});return;}
  }

  async function refreshreadingresultsAction({}) {
    await loadReadingLiveResults();if(getPage()==='progress'&&$('#readingProgressDetails')){$('#readingProgressDetails').innerHTML=readingLivePanel();await refreshOnlineProgress();}else teacher();return;
  }

  const actions = Object.freeze({
    'refreshprogress': refreshprogressAction,
    'deleteattempt': deleteattemptAction,
    'progressreview': progressreviewAction,
    'refreshreadingresults': refreshreadingresultsAction
  });
  function reset() {
    clearProgressRefresh();progressRequest++;onlineAttempts=[];readingLiveResults=[];readingLiveError='';
    progressFailures=[];progressLoadedAt='';
  }
  function install() {
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
  }
  return {actions, install, reset, clearProgressRefresh, refreshOnlineProgress, onlineProgressPage, loadReadingLiveResults};
}
return {create};
});
