'use strict';
const crypto = require('node:crypto');
module.exports = ({db,auth,fail,consumeBudget}) => {
  const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
  const checked = v => {if(!uuid(v))fail('Invalid classroom or student ID.');return v;};
  const text = (v,max,required=false) => {
    if(typeof v !== 'string'||v.trim().length>max||(required&&!v.trim()))fail('Please check the classroom name and description.');
    return v.trim();
  };
  const code = () => crypto.randomBytes(8).toString('hex').toUpperCase();
  const q = v=>encodeURIComponent(v);
  const fields='id,name,description,archived,created_at,approval_required';
  const ownerFilter=(user,id)=>'id=eq.'+checked(id)+'&owner_id=eq.'+q(user.sub);
  const staff = u => u.role==='teacher'||u.role==='admin';
  async function owned(u,id){
    if(!staff(u))fail('Teacher access required.',403);
    const c=(await db('wh_classrooms',ownerFilter(u,id)+'&select='+fields+',invite_code'))[0];
    if(!c)fail('Classroom not found.',404);
    return c;
  }
  async function membership(u,id){
    const row=(await db('wh_classroom_members','classroom_id=eq.'+checked(id)+'&student_id=eq.'+q(u.sub)+'&status=eq.active&select=classroom_id'))[0];
    if(!row)fail('Classroom not found.',404);
  }
  function offset(b){const n=b.offset??0;if(!Number.isSafeInteger(n)||n<0||n>100000)fail('Invalid page.');return n;}
  return async (action,b,event) => {
    const u=await auth.requireUser(event,['teacher','admin','student']);
    if(action==='classroomList'){
      const page=offset(b),paging='&limit=51&offset='+page;
      const rows=staff(u)
        ? await db('wh_classrooms','owner_id=eq.'+q(u.sub)+'&select='+fields+',invite_code&order=created_at.desc,id'+paging)
        : (await db('wh_classroom_members','student_id=eq.'+q(u.sub)+'&status=in.(active,pending)&select=status,wh_classrooms!inner('+fields+')&order=joined_at.desc,classroom_id'+paging)).map(r=>({...r.wh_classrooms,membership_status:r.status}));
      return {classes:rows.slice(0,50),hasMore:rows.length>50};
    }
    if(action==='classroomCreate'){
      if(!staff(u))fail('Teacher access required.',403);
      await consumeBudget('class-create:'+u.sub,20,3600);
      const name=text(b.name,100,true),description=text(b.description??'',500);
      const rows=await db('wh_classrooms','','POST',{owner_id:u.sub,name,description,invite_code:code()});
      return {classroom:rows[0]};
    }
    if(action==='classroomJoin'){
      if(u.role!=='student')fail('Student access required.',403);
      await consumeBudget('class-join:'+u.sub,10,600);
      const invite=typeof b.code==='string'?b.code.trim().toUpperCase():'';
      if(!/^[A-F0-9]{16}$/.test(invite))fail('Invalid or unavailable classroom code.');
      const name=String(u.displayName||String(u.email||'Student').split('@')[0]).slice(0,100)||'Student';
      const id=await db('rpc/wh_classroom_join','','POST',{p_code:invite,p_student_id:u.sub,p_name:name});
      if(!id)fail('Invalid or unavailable classroom code.',404);
      const member=(await db('wh_classroom_members','classroom_id=eq.'+id+'&student_id=eq.'+q(u.sub)+'&select=status'))[0];
      return {id,status:member?.status||'active'};
    }
    if(action==='classroomGet'){
      if(staff(u)){
        const classroom=await owned(u,b.id);
        const rows=b.roster===false?[]:await db('wh_classroom_members','classroom_id=eq.'+classroom.id+'&select=student_id,display_name,status,joined_at&order=joined_at.desc,student_id&limit=51&offset='+offset(b));
        return {classroom,members:rows.slice(0,50),hasMore:rows.length>50};
      }
      await membership(u,b.id);
      const classroom=(await db('wh_classrooms','id=eq.'+checked(b.id)+'&select='+fields))[0];
      if(!classroom)fail('Classroom not found.',404);
      return {classroom};
    }
    if(action==='classroomLeave'){
      if(u.role!=='student')fail('Student access required.',403);
      await db('wh_classroom_members','classroom_id=eq.'+checked(b.id)+'&student_id=eq.'+q(u.sub)+'&status=in.(active,pending)','PATCH',{status:'left'});
      return {ok:true};
    }
    if(!staff(u))fail('Teacher access required.',403);
    if(!['classroomUpdate','classroomArchive','classroomRotateCode','classroomMemberStatus'].includes(action))fail('Unknown classroom action.',404);
    const classroom=await owned(u,b.id);
    await consumeBudget('class-manage:'+u.sub,120,60);
    if(action==='classroomMemberStatus'){
      if(classroom.archived)fail('Restore the classroom before changing members.');
      if(!['active','removed'].includes(b.status))fail('Invalid membership status.');
      const rows=await db('wh_classroom_members','classroom_id=eq.'+classroom.id+'&student_id=eq.'+checked(b.studentId)+'&status=in.('+(b.status==='active'?'removed,pending':'active,pending')+')','PATCH',{status:b.status});
      if(!rows.length)fail('Student or membership status not found.',404);
      return {ok:true};
    }
    let patch;
    if(action==='classroomUpdate'){patch={name:text(b.name,100,true),description:text(b.description??'',500)};if(typeof b.approvalRequired==='boolean')patch.approval_required=b.approvalRequired;}
    if(action==='classroomArchive'){if(typeof b.archived!=='boolean')fail('Invalid archive status.');patch={archived:b.archived};}
    if(action==='classroomRotateCode'){if(classroom.archived)fail('Restore the classroom before creating a new code.');patch={invite_code:code()};}
    const rows=await db('wh_classrooms',ownerFilter(u,b.id),'PATCH',patch);
    if(!rows.length)fail('Classroom not found.',404);
    return {classroom:rows[0]};
  };
};
