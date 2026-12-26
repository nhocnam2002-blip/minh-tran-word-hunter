'use strict';
window.WhClassLearning=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const names={word:'Word Hunter',scan:'Scanning Zone',studio:'Reading Studio',escape:'Reading Escape Room',decision:'Critical Strike',battle:'Battlefield',decoder:'Decoding Lab'};
  const date=v=>v?new Date(v).toLocaleString('vi-VN'):'No deadline';
  const local=v=>{if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
  const btn=(label,action,id='',primary=false)=>'<button type="button" class="'+(primary?'primary':'ghost')+'" data-learning-action="'+action+'" data-learning-id="'+esc(id)+'">'+esc(label)+'</button>';
  const tag=v=>'<span class="tag">'+esc(v)+'</span>';
  const notice='<p data-learning-error class="notice" role="alert" hidden></p>';
  const modes=(live=false)=>Object.entries(names).filter(([k])=>k==='decoder'? !live&&window.WhDecoderEnabled===true:live||k!=='battle').map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('');
  function assignmentUrl(a){
    const params='?classAssignment='+encodeURIComponent(a.id)+'&content='+encodeURIComponent(a.content_id);
    if(a.mode==='word')return '/exams/'+encodeURIComponent(a.content_id)+'/take'+params;
    if(a.mode==='scan')return '/scanning-zone/'+encodeURIComponent(a.content_id)+params;
    if(a.mode==='studio'||a.mode==='escape')return (a.mode==='studio'?'/reading-studio':'/reading-escape-room')+params;
    if(a.mode==='decision')return '/decision-making'+params;
    if(a.mode==='decoder')return '/decoding-lab'+params;
    return '';
  }
  function roomUrl(r,host){
    const id=encodeURIComponent(r.room_id);
    if(r.mode==='word')return host?'/?classWordHost='+id:'/?room='+id;
    const bases={scan:'/scanning-zone/room/',studio:'/reading-studio/room/',escape:'/reading-escape-room/room/',decision:'/decision-making/room/',battle:'/battlefield/'};
    return bases[r.mode]+id+(host&&r.mode!=='battle'?'?host=1':'');
  }
  function csvCell(v){
    let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  function exportCsv(rows,title){
    const data=[['Student','Status','Correct / total','Answered','Wrong picks','Points','Late','Submitted','Feedback'],...rows.map(r=>[r.display_name,r.status,r.score==null?'':r.score+'/'+r.total,r.answered,r.wrong,r.points,r.late?'Yes':'No',r.completedAt?date(r.completedAt):'',r.feedback])];
    const url=URL.createObjectURL(new Blob(['\ufeff'+data.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='Reasy-'+title.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function mount(root,{api,user,classroom,tab,copy,onUnread}){
    if(!root)return;
    const staff=user.role!=='student',active=staff&&!classroom.archived;
    const call=(action,body={})=>api('classroom'+action,{id:classroom.id,...body},true);
    const show=html=>{if(root.isConnected)root.innerHTML=notice+html;};
    let offset=0,items=[],selected=null,rows=[],busy=false,resultOffset=0,catalogOffset=0,catalogMode='word',catalogSearch='',liveForm=false,catalogItems=[];
    const err=e=>{const n=root.querySelector('[data-learning-error]');if(n){n.hidden=false;n.textContent=e.message||String(e);}};
    const go=(url)=>{if(url)location.assign(url);};
    const link=(label,url)=>'<a class="button primary" href="'+esc(url)+'">'+esc(label)+'</a>';
    const pager=(hasMore,off,action='page')=>'<div class="row classroom-pager">'+(off?btn('Previous',action,String(Math.max(0,off-50))):'')+(hasMore?btn('Next',action,String(off+50)):'')+'</div>';
    const header=(title,action='')=>'<div class="row"><h3>'+esc(title)+'</h3><span class="grow"></span>'+action+'</div>';
    async function overview(){
      const r=await call('Overview');onUnread?.(r.unread||0);
      show('<section class="panel"><h3>Class overview</h3><div class="classroom-metrics">'+(staff?'<div><small>Active students</small><strong>'+esc(r.students)+'</strong></div>':'')+'<div><small>Assignments</small><strong>'+esc(r.assignments)+'</strong></div><div><small>'+(!staff?'Unread announcements':'Announcements')+'</small><strong>'+esc(staff?r.announcements:r.unread)+'</strong></div><div><small>Live Sessions</small><strong>'+esc(r.sessions)+'</strong></div></div></section>');
    }
    async function assignments(){
      const r=await call('AssignmentList',{offset});items=r.items;
      const cards=items.map(a=>'<article class="panel classroom-card"><div class="row">'+tag(names[a.mode])+tag(a.status)+'<span class="grow"></span>'+esc(a.total)+' questions</div><h3>'+esc(a.title)+'</h3><p class="classroom-preline">'+esc(a.instructions||'')+'</p><p><b>Deadline:</b> '+esc(date(a.due_at))+'</p><div class="row">'+(staff?btn('Results','results',a.id)+((active&&a.status==='draft')?btn('Publish','publish',a.id,true):'')+((active&&a.status==='published')?btn('Add new students','sync',a.id):'')+(active&&a.status!=='archived'?btn('Edit','edit',a.id):''):(a.status==='published'&&!classroom.archived&&(!a.due_at||a.allow_late||Date.parse(a.due_at)>Date.now())?link('Start assignment',assignmentUrl(a)):'')+btn('My result','results',a.id))+'</div></article>').join('');
      show('<section class="panel">'+header('Assignments',active?btn('+ New assignment','new','',true):'')+'</section><div class="classroom-grid">'+(cards||'<section class="panel classroom-empty">No assignments yet.</section>')+'</div>'+pager(r.hasMore,offset));
    }
    async function catalog(live){
      liveForm=live;
      const r=await call(live?'LiveCatalog':'AssignmentCatalog',{mode:catalogMode,search:catalogSearch,offset:catalogOffset});catalogItems=r.items;
      const list=r.items.map((x,i)=>'<option value="'+i+'">'+esc(x.title)+(x.kind?' · '+esc(x.kind):'')+' ('+esc(x.count??'')+' questions)</option>').join('');
      show('<section class="panel">'+header(live?'Create class Live Room':'Create assignment',btn('Back','back'))+'<label class="field"><span>Learning mode</span><select data-learning-mode>'+modes(live).replace('value="'+catalogMode+'"','value="'+catalogMode+'" selected')+'</select></label><form class="classroom-join" data-learning-form="search"><label class="field"><span>Search activity</span><input name="query" value="'+esc(catalogSearch)+'" placeholder="Search title"></label><button class="ghost" type="submit">Search</button></form>'+pager(r.hasMore,catalogOffset,'catalog-page')+'<form data-learning-form="'+(live?'live-create':'assignment-create')+'"><label class="field"><span>Activity</span><select name="choice" required><option value="">Choose an activity</option>'+list+'</select></label>'+(live?(['battle','decision'].includes(catalogMode)?'<label class="field"><span>Minutes</span><input type="number" name="minutes" min="1" max="60" value="20" required></label>':'<p class="muted">Set timing and other options in the native Live Room.</p>'):'<label class="field"><span>Assignment title (optional)</span><input name="title" maxlength="180" placeholder="Use activity title"></label><label class="field"><span>Instructions</span><textarea name="instructions" maxlength="2000" rows="3"></textarea></label><label class="field"><span>Deadline (optional)</span><input name="due" type="datetime-local"></label><label class="checkline"><input name="allowLate" type="checkbox" checked> Allow starting after deadline (late results are marked)</label>')+'<button class="primary" type="submit" '+(!r.items.length?'disabled':'')+'>'+(live?'Create Live Room':'Save draft')+'</button></form></section>');
    }
    function edit(a){
      show('<section class="panel">'+header('Edit assignment',btn('Back','back'))+'<form data-learning-form="edit"><label class="field"><span>Title</span><input name="title" maxlength="180" required value="'+esc(a.title)+'"></label><label class="field"><span>Instructions</span><textarea name="instructions" maxlength="2000" rows="3">'+esc(a.instructions)+'</textarea></label><label class="field"><span>Deadline</span><input name="due" type="datetime-local" value="'+esc(local(a.due_at))+'"></label><label class="checkline"><input type="checkbox" name="allowLate" '+(a.allow_late?'checked':'')+'> Allow starting after deadline</label><div class="row"><button type="submit" class="primary">Save</button>'+(a.status==='published'?btn('Close assignment','close',a.id):'')+btn('Archive','archive-assignment',a.id)+'</div></form></section>');
    }
    async function resultList(){
      const r=await call('AssignmentList',{offset});items=r.items;
      show('<section class="panel">'+header(staff?'Assignment results':'My results')+'<div class="classroom-grid">'+(r.items.map(a=>'<div class="classroom-card">'+tag(names[a.mode])+'<h3>'+esc(a.title)+'</h3>'+btn('View results','results',a.id,true)+'</div>').join('')||'<p>No assignments yet.</p>')+'</div>'+pager(r.hasMore,offset)+'</section>');
    }
    async function resultDetails(aid){
      const r=await call('Results',{assignmentId:aid,offset:resultOffset});selected=r.assignment;rows=r.rows;
      show('<section class="panel">'+header(selected.title,btn('Back','back')+(staff?btn('Export CSV','export',aid):''))+'<p>'+esc(names[selected.mode])+' · '+esc(date(selected.due_at))+'</p><div class="classroom-result-filter"><label class="field"><span>Find student on this page</span><input type="search" data-learning-result-search placeholder="Student name"></label><label class="field"><span>Status</span><select data-learning-result-status><option value="">All statuses</option>'+['Not started','In progress','Completed','Incomplete','Unavailable'].map(v=>'<option>'+v+'</option>').join('')+'</select></label></div><div class="tablewrap"><table><thead><tr><th>Student</th><th>Status</th><th>Correct / total</th><th>Answered</th><th>Wrong picks</th><th>Points</th><th>Submitted</th><th>Feedback</th></tr></thead><tbody>'+ (rows.map(x=>'<tr data-result-row data-name="'+esc(x.display_name.toLowerCase())+'" data-status="'+esc(x.status)+'"><td>'+esc(x.display_name)+'</td><td>'+tag(x.status)+(x.late?' '+tag('Late'):'')+'</td><td>'+esc(x.score==null?'—':x.score+'/'+x.total)+'</td><td>'+esc(x.answered??'—')+'</td><td>'+esc(x.wrong??'—')+'</td><td>'+esc(x.points??'—')+'</td><td>'+esc(x.completedAt?date(x.completedAt):'—')+'</td><td class="classroom-preline">'+esc(x.feedback||'—')+' '+(active?btn('Edit feedback','feedback',x.student_id):'')+(!staff&&x.nativeId&&['studio','escape'].includes(selected.mode)?' '+link(x.status==='In progress'?'Continue':'Review',(selected.mode==='studio'?'/reading-studio':'/reading-escape-room')+'/attempt/'+encodeURIComponent(x.nativeId)):'')+'</td></tr>').join('')||'<tr><td colspan="8">No recipients yet.</td></tr>')+'</tbody></table></div>'+pager(r.hasMore,resultOffset,'result-page')+'<p class="muted">Latest linked attempt per student. Native scoring is kept; self-practice is not counted.</p></section>');
    }
    async function announcements(){
      const r=await call('AnnouncementList',{offset});items=r.items;
      show('<section class="panel">'+header('Announcements',active?btn('+ New announcement','new-announcement','',true):'')+'</section>'+ (items.map(n=>'<section class="panel"><div class="row"><h3>'+esc(n.title)+'</h3><span class="grow"></span>'+ (n.unread?tag('New'):'')+'<small>'+esc(date(n.created_at))+'</small></div><p class="classroom-preline">'+esc(n.message)+'</p><div class="row">'+(n.unread?btn('Mark as read','read',n.id):'')+(active?btn('Archive','archive-announcement',n.id):'')+'</div></section>').join('')||'<section class="panel">No announcements yet.</section>')+pager(r.hasMore,offset));
    }
    async function live(){
      const r=await call('LiveList',{offset});items=r.items;
      show('<section class="panel">'+header('Class Live Sessions',active?btn('+ Create Live Room','new-live','',true):'')+'<p class="muted">Only active classroom members can join. The original game’s live controls and results remain unchanged.</p></section><div class="classroom-grid">'+(items.map(r=>'<article class="panel classroom-card"><div class="row">'+tag(names[r.mode])+tag(r.status)+'</div><h3>'+esc(r.title)+'</h3><p>'+esc(date(r.created_at))+'</p><div class="row">'+(staff&&r.status!=='Unavailable'?link('Open host view',roomUrl(r,true)):!staff&&!classroom.archived&&['Waiting','Active'].includes(r.status)?link('Join room',roomUrl(r,false)):'')+(staff?btn('Copy student link','copy-room',r.id)+btn('Room results','live-results',r.id):'')+'</div></article>').join('')||'<section class="panel">No live sessions yet.</section>')+'</div>'+pager(r.hasMore,offset));
    }
    const screen=()=>({overview,assignments,results:resultList,announcements,live}[tab]||overview)();
    async function run(fn,control){
      if(busy||!root.isConnected)return;busy=true;if(control)control.disabled=true;
      try{await fn();}catch(e){err(e);}finally{busy=false;if(control)control.disabled=false;}
    }
    const filterResults=()=>{const name=root.querySelector('[data-learning-result-search]')?.value.toLowerCase()||'',status=root.querySelector('[data-learning-result-status]')?.value||'';for(const row of root.querySelectorAll('[data-result-row]'))row.hidden=!(row.dataset.name.includes(name)&&(!status||row.dataset.status===status));};
    root.addEventListener('input',e=>{if(e.target.matches('[data-learning-result-search]'))filterResults();});
    root.addEventListener('change',e=>{if(e.target.matches('[data-learning-result-status]'))filterResults();if(e.target.matches('[data-learning-mode]')){catalogMode=e.target.value;catalogOffset=0;catalogSearch='';run(()=>catalog(liveForm));}});
    root.addEventListener('click',e=>{
      const control=e.target.closest('[data-learning-action]');if(!control||!root.contains(control))return;
      const action=control.dataset.learningAction,id=control.dataset.learningId;
      run(async()=>{
        if(action==='back')return screen();
        if(action==='page'){offset=Number(id);return screen();}
        if(action==='catalog-page'){catalogOffset=Number(id);return catalog(liveForm);}
        if(action==='new'||action==='new-live'){catalogMode='word';catalogOffset=0;catalogSearch='';return catalog(action==='new-live');}
        if(action==='results'){resultOffset=0;return resultDetails(id);}
        if(action==='result-page'){resultOffset=Number(id);return resultDetails(selected.id);}
        if(action==='edit'){selected=items.find(a=>a.id===id);return edit(selected);}
        if(action==='publish'||action==='sync'){if(!confirm(action==='publish'?'Publish to current students?':'Add current active students who have not received this assignment?'))return;await call(action==='publish'?'AssignmentPublish':'AssignmentSync',{assignmentId:id});return assignments();}
        if(action==='close'||action==='archive-assignment'){if(!confirm('Stop new attempts? Existing learning results are retained.'))return;await call('AssignmentUpdate',{assignmentId:id,status:action==='close'?'closed':'archived',dueAt:selected.due_at,allowLate:selected.allow_late});return assignments();}
        if(action==='feedback'){const row=rows.find(r=>r.student_id===id);show('<section class="panel">'+header('Private feedback for '+row.display_name,btn('Results','results',selected.id))+'<form data-learning-form="feedback"><input type="hidden" name="studentId" value="'+esc(id)+'"><label class="field"><span>Feedback</span><textarea name="feedback" maxlength="2000" rows="5">'+esc(row.feedback)+'</textarea></label><button class="primary">Save feedback</button></form></section>');return;}
        if(action==='export'){let all=[];for(let p=0;;p+=50){const r=await call('Results',{assignmentId:id,offset:p});all.push(...r.rows);if(!r.hasMore)break;}return exportCsv(all,selected.title);}
        if(action==='new-announcement'){show('<section class="panel">'+header('Post announcement',btn('Back','back'))+'<form data-learning-form="announcement"><label class="field"><span>Title</span><input name="title" required maxlength="120"></label><label class="field"><span>Message</span><textarea name="message" required maxlength="3000" rows="5"></textarea></label><button class="primary" type="submit">Post to class</button></form></section>');return;}
        if(action==='read'||action==='archive-announcement'){if(action==='archive-announcement'&&!confirm('Archive this announcement?'))return;await call(action==='read'?'AnnouncementRead':'AnnouncementArchive',{announcementId:id});if(!staff){const r=await call('Overview');onUnread?.(r.unread||0);}return announcements();}
        if(action==='live-results'){
          const r=await call('LiveResults',{liveId:id});
          show('<section class="panel">'+header(r.title,btn('Back','back')+btn('Refresh','live-results',id))+'<p>'+esc(names[r.mode])+' · Native Live Room results</p><div class="tablewrap"><table><thead><tr><th>Student</th><th>Status</th><th>Answered</th><th>Correct</th><th>Points</th><th>Wrong picks</th><th>Team</th></tr></thead><tbody>'+(r.board.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.status)+'</td><td>'+esc(x.answered??'—')+'</td><td>'+esc(x.correct??'—')+'</td><td>'+esc(x.points??'—')+'</td><td>'+esc(x.wrong??'—')+'</td><td>'+esc(x.team??'—')+'</td></tr>').join('')||'<tr><td colspan="7">No students have joined.</td></tr>')+'</tbody></table></div></section>');return;
        }
        if(action==='copy-room'){const room=items.find(r=>r.id===id);return copy(location.origin+roomUrl(room,false));}
      },control);
    });
    root.addEventListener('submit',e=>{
      const f=e.target.closest('[data-learning-form]');if(!f)return;e.preventDefault();
      run(async()=>{
        const data=Object.fromEntries(new FormData(f));const action=f.dataset.learningForm;
        if(action==='search'){catalogSearch=data.query;catalogOffset=0;return catalog(liveForm);}
        if(action==='assignment-create'||action==='live-create'){
          if(data.choice==='')throw Error('Choose an activity.');
          const g=catalogItems[Number(data.choice)];if(!g)throw Error('Choose an activity.');
          if(action==='live-create'){const r=await call('LiveCreate',{mode:catalogMode,contentId:g.id,kind:g.kind,minutes:Number(data.minutes)||20});return go(roomUrl({mode:r.mode,room_id:r.roomId},true));}
          await call('AssignmentCreate',{mode:catalogMode,contentId:g.id,title:data.title,instructions:data.instructions,dueAt:data.due?new Date(data.due).toISOString():null,allowLate:!!data.allowLate});return assignments();
        }
        if(action==='edit'){await call('AssignmentUpdate',{assignmentId:selected.id,title:data.title,instructions:data.instructions,dueAt:data.due?new Date(data.due).toISOString():null,allowLate:!!data.allowLate});return assignments();}
        if(action==='feedback'){await call('AssignmentFeedback',{assignmentId:selected.id,studentId:data.studentId,feedback:data.feedback});return resultDetails(selected.id);}
        if(action==='announcement'){await call('AnnouncementCreate',{title:data.title,message:data.message});return announcements();}
      },e.submitter);
    });
    show('<section class="panel" role="status">Loading…</section>');run(screen);
  }
  return {mount};
})();
