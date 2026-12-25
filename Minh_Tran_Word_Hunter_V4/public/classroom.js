'use strict';
window.WhClassroom=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=v=>new Date(v).toLocaleDateString('vi-VN');
  function mount(root,{api,user,copy}){
    if(!root||!user)return;
    const staff=user.role==='teacher'||user.role==='admin';
    let selected=null, page=0, rosterPage=0, tab='overview', working=false;
    let joinCode=new URLSearchParams(location.search).get('join')||'';
    const call=(action,body={})=>api('classroom'+action,body,true);
    const set=html=>{if(root.isConnected)root.innerHTML=html;};
    const error=message=>{const target=root.querySelector('[data-class-error]');if(target){target.textContent=message;target.hidden=false;}};
    const notice='<p class="notice" data-class-error role="alert" hidden></p>';
    const btn=(label,action,id='',primary=false)=>'<button type="button" class="'+(primary?'primary':'ghost')+'" data-class-action="'+action+'" data-class-id="'+esc(id)+'">'+esc(label)+'</button>';
    function form(c={}){
      return '<form data-class-form="'+(c.id?'edit':'create')+'"><label class="field"><span>Class name</span><input name="name" required maxlength="100" placeholder="IELTS Reading B2" value="'+esc(c.name)+'"></label><label class="field"><span>Description (optional)</span><textarea name="description" maxlength="500" rows="3" placeholder="Schedule, goals or class information">'+esc(c.description)+'</textarea></label>'+(c.id?'<label class="checkline"><input type="checkbox" name="approvalRequired" '+(c.approval_required?'checked':'')+'> Require teacher approval for new students</label>':'')+'<div class="row"><button class="primary" type="submit">'+(c.id?'Save changes':'Create class')+'</button>'+(!c.id?btn('Cancel','list'):'')+'</div></form>';
    }
    function pager(offset,more,action){
      return '<div class="row classroom-pager">'+(offset>0?btn('Previous',action,String(offset-50)):'')+(more?btn('Next',action,String(offset+50)):'')+'</div>';
    }
    async function list(){
      selected=null;
      if(!joinCode&&location.pathname==='/classroom')history.replaceState({},'','/classroom');
      set('<section class="panel"><p role="status">Loading classrooms…</p>'+notice+'</section>');
      const r=await call('List',{offset:page});
      if(!root.isConnected)return;
      set('<section class="panel classroom-intro"><div><h2>'+(staff?'Your classes':'My classes')+'</h2><p>'+(staff?'Create and manage your classes in Reasy.':'Join your teacher’s class using an invitation code.')+'</p></div>'+(staff?btn('+ Create class','create','',true):'')+'</section>'+notice+
        (!staff?'<section class="panel"><form class="classroom-join" data-class-form="join"><label class="field"><span>Class code</span><input name="code" maxlength="16" pattern="[a-fA-F0-9]{16}" autocomplete="off" required value="'+esc(joinCode)+'" placeholder="Enter the 16-character code"></label><button class="primary" type="submit">Join class</button></form></section>':'')+
        '<div class="classroom-grid">'+(r.classes.map(c=>'<article class="panel classroom-card"><div class="row"><span class="tag">'+(c.membership_status==='pending'?'Awaiting approval':c.archived?'Archived':'Active')+'</span><span class="grow"></span><small>'+esc(date(c.created_at))+'</small></div><h2>'+esc(c.name)+'</h2><p>'+esc(c.description||'')+'</p>'+(!staff&&c.membership_status==='pending'?btn('Cancel request','leave',c.id):btn('Open class →','open',c.id,true))+'</article>').join('')||'<section class="panel classroom-empty"><h3>No classes yet</h3><p>'+(staff?'Create your first class to get started.':'Ask your teacher for a class code.')+'</p></section>')+'</div>'+pager(page,r.hasMore,'page'));
    }
    async function detail(id){
      selected=id;
      history.replaceState({},'','/classroom?class='+encodeURIComponent(id));
      set('<section class="panel"><p role="status">Loading classroom…</p>'+notice+'</section>');
      const r=await call('Get',{id,offset:rosterPage,roster:tab==='students'});
      if(!root.isConnected)return;
      const c=r.classroom;
      const link=staff?location.origin+'/classroom?join='+encodeURIComponent(c.invite_code):'';
      const tabs=staff?['overview','students','assignments','results','announcements','live','settings']:['overview','assignments','results','announcements','live','settings'];
      const labels={overview:'Overview',students:'Students',assignments:'Assignments',results:staff?'Results':'My Results',announcements:'Announcements',live:'Live Sessions',settings:'Settings'};
      const learningTab=['overview','assignments','results','announcements','live'].includes(tab);
      let body='';
      if(!staff){
        body='<section class="panel"><h3>Class information</h3><p>'+esc(c.description||'No class description.')+'</p>'+btn('Leave class','leave',c.id)+'</section>';
      }else{
        const members=(r.members||[]);
        const roster='<section class="panel"><div class="row"><h3>Students</h3><span class="grow"></span>'+btn('Refresh','refresh')+'</div><div class="tablewrap"><table><thead><tr><th>Student</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+ (members.map(m=>'<tr><td>'+esc(m.display_name)+'</td><td>'+esc(date(m.joined_at))+'</td><td><span class="tag">'+esc(m.status)+'</span></td><td>'+(!c.archived&&m.status==='pending'?btn('Approve','restore',m.student_id,true)+' '+btn('Reject','remove',m.student_id):!c.archived&&m.status==='active'?btn('View profile','profile',m.student_id)+' '+btn('Remove','remove',m.student_id):!c.archived&&m.status==='removed'?btn('Restore','restore',m.student_id):'—')+'</td></tr>').join('')||'<tr><td colspan="4">No students have joined yet. Share your invitation link.</td></tr>')+'</tbody></table></div>'+pager(rosterPage,r.hasMore,'roster')+'</section>';
        const invite='<section class="panel"><h3>Invite students</h3>'+(c.archived?'<p>Restore the class to invite students.</p>':'<div class="classroom-code"><code>'+esc(c.invite_code)+'</code>'+btn('Copy code','copy',c.invite_code)+'</div><div class="row">'+btn('Copy invitation link','copy',link)+btn('Reset code','rotate')+'</div><p class="muted">Resetting the code disables old invitations, not existing memberships.</p>')+'</section>';
        const settings='<section class="panel"><h3>Class settings</h3>'+form(c)+'</section><section class="panel"><h3>'+(c.archived?'Restore class':'Archive class')+'</h3><p>Memberships and learning data are retained. Archived classes cannot accept new students.</p>'+btn(c.archived?'Restore class':'Archive class','archive',String(!c.archived))+'</section>';
        body=tab==='students'?invite+roster:settings;
      }
      const tabHtml='<div class="classroom-tabs" role="group" aria-label="Class sections">'+tabs.map(t=>'<button type="button" data-class-action="tab" data-class-id="'+t+'" class="'+(tab===t?'primary':'ghost')+'" aria-pressed="'+(tab===t)+'">'+labels[t]+(t==='announcements'?'<span data-class-unread class="classroom-unread" hidden></span>':'')+'</button>').join('')+'</div>';
      set('<div class="row classroom-back">'+btn('← All classes','list')+'</div>'+notice+'<section class="panel classroom-intro"><div><span class="tag">'+(c.archived?'Archived':'Active')+'</span><h2>'+esc(c.name)+'</h2><p>'+esc(c.description||'')+'</p></div></section>'+tabHtml+(learningTab?'<div data-class-learning></div>':body));
      const updateUnread=count=>{const badge=root.querySelector('[data-class-unread]');if(badge&&selected===id){badge.hidden=!count;badge.textContent=count?String(count):'';}};
      if(learningTab)window.WhClassLearning.mount(root.querySelector('[data-class-learning]'),{api,user,classroom:c,tab,copy,onUnread:updateUnread});
      if(!staff&&tab!=='overview')void call('Overview',{id}).then(r=>updateUnread(r.unread||0)).catch(()=>{});

    }
    async function run(fn,control){
      if(working||!root.isConnected)return;
      working=true;if(control)control.disabled=true;
      try{await fn();}catch(e){
        if(root.isConnected){if(!root.querySelector('[data-class-error]'))set('<section class="panel">'+notice+btn('Back to classes','list')+'</section>');error(e.message||'Could not load the classroom.');if(!root.querySelector('[data-class-action]'))root.insertAdjacentHTML('beforeend',btn('Try again','list'));}}
      finally{working=false;if(control)control.disabled=false;}
    }
    root.onclick=e=>{
      const b=e.target.closest('[data-class-action]');if(!b||!root.contains(b))return;
      const action=b.dataset.classAction,id=b.dataset.classId;
      run(async()=>{
        if(action==='copy'){await copy(id);return;}
        if(action==='create'){set('<section class="panel"><h2>Create class</h2>'+notice+form()+'</section>');return;}
        if(action==='list'){await list();return;}
        if(action==='page'){page=Number(id);await list();return;}
        if(action==='open'){tab='overview';rosterPage=0;await detail(id);return;}
        if(action==='tab'){tab=id;await detail(selected);return;}
        if(action==='roster'){rosterPage=Number(id);await detail(selected);return;}
        if(action==='refresh'){await detail(selected);return;}
        if(action==='profile'){const r=await api('studentProfileView',{classroomId:selected,studentId:id},true);root.querySelector('[data-student-profile]')?.remove();const panel=document.createElement('section');panel.className='panel';panel.dataset.studentProfile='';panel.innerHTML='<div class="row"><h3>Student profile</h3><span class="grow"></span>'+btn('Close','close-profile')+'</div>'+window.WhStudentSettings.profileHtml(r.profile);root.appendChild(panel);panel.scrollIntoView({block:'nearest'});return;}
        if(action==='close-profile'){root.querySelector('[data-student-profile]')?.remove();return;}
        if(action==='leave'){if(!confirm('Leave this class?'))return;await call('Leave',{id});await list();return;}
        if(action==='rotate'){if(!confirm('Reset the invitation code? Old links will no longer work.'))return;await call('RotateCode',{id:selected});}
        if(action==='archive'){if(!confirm(id==='true'?'Archive this class?':'Restore this class?'))return;await call('Archive',{id:selected,archived:id==='true'});}
        if(action==='remove'||action==='restore'){if(!confirm(action==='remove'?'Remove this student from the class?':'Restore this student’s membership?'))return;await call('MemberStatus',{id:selected,studentId:id,status:action==='remove'?'removed':'active'});}
        await detail(selected);
      },b);
    };
    root.onsubmit=e=>{
      const f=e.target.closest('[data-class-form]');if(!f)return;e.preventDefault();
      run(async()=>{
        const data=Object.fromEntries(new FormData(f));
        if(f.dataset.classForm==='join'){const r=await call('Join',{code:data.code});joinCode='';history.replaceState({},'','/classroom');if(r.status==='pending'){await list();error('Join request sent. Wait for your teacher to approve it.');}else await detail(r.id);}
        else if(f.dataset.classForm==='create'){const r=await call('Create',data);tab='overview';rosterPage=0;await detail(r.classroom.id);}
        else{await call('Update',{id:selected,...data,approvalRequired:!!data.approvalRequired});await detail(selected);}
      },e.submitter);
    };
    const initial=new URLSearchParams(location.search).get('class');
    run(initial?()=>detail(initial):list);
  }
  return {mount};
})();
