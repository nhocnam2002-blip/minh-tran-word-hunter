'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const create=require('../shared/classroom.cjs');
function fixture(){
  const classes=[],members=[],budgets=[];
  const teacher={sub:crypto.randomUUID(),role:'teacher',email:'teacher@example.test'};
  const other={sub:crypto.randomUUID(),role:'teacher'};
  const admin={sub:crypto.randomUUID(),role:'admin'};
  const student={sub:crypto.randomUUID(),role:'student',email:'learner@example.test'};
  const outsider={sub:crypto.randomUUID(),role:'student'};
  const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
  const auth={requireUser:async(e,roles)=>{if(!e.user)fail('Sign in',401);if(!roles.includes(e.user.role))fail('Forbidden',403);return e.user;}};
  const db=async(table,query='',method='GET',body)=>{
    if(table==='rpc/wh_classroom_join'){
      const c=classes.find(x=>x.invite_code===body.p_code&&!x.archived);if(!c)return null;
      const m=members.find(x=>x.classroom_id===c.id&&x.student_id===body.p_student_id);
      if(m?.status==='removed')return null;
      if(m){if(m.status!=='active')m.status=c.approval_required?'pending':'active';}else members.push({classroom_id:c.id,student_id:body.p_student_id,display_name:body.p_name,status:c.approval_required?'pending':'active',joined_at:new Date().toISOString()});
      return c.id;
    }
    const p=new URLSearchParams(query),rows=table==='wh_classrooms'?classes:members;
    if(method==='POST'){const row={id:crypto.randomUUID(),archived:false,created_at:new Date().toISOString(),...body};rows.push(row);return [structuredClone(row)];}
    let result=rows.filter(row=>[...p].every(([k,v])=>v.startsWith('eq.')?String(row[k])===v.slice(3):v.startsWith('in.')?v.slice(4,-1).split(',').includes(String(row[k])):true));
    if(method==='PATCH'){result.forEach(r=>Object.assign(r,body));return structuredClone(result); }
    result=result.slice(Number(p.get('offset')||0),Number(p.get('offset')||0)+Number(p.get('limit')||1000));
    const select=p.get('select');
    const project=(row,fields)=>Object.fromEntries(fields.split(',').map(k=>[k,row[k]]));
    return result.map(row=>select?.includes('wh_classrooms!inner(')?{status:row.status,wh_classrooms:project(classes.find(c=>c.id===row.classroom_id),select.split('wh_classrooms!inner(')[1].slice(0,-1))}:select?project(row,select):row);
  };
  const service=create({db,auth,fail,consumeBudget:async(...args)=>budgets.push(args)});
  const run=(action,body,user)=>service('classroom'+action,body,{user});
  return {teacher,other,admin,student,outsider,run,classes,members,budgets};
}
test('class creation, repeated joins, student privacy, archived classes and rotated codes',async()=>{
  const {teacher,student,outsider,run,members}=fixture();
  const {classroom:c}=await run('Create',{name:'  IELTS  ',description:'Reading'},teacher);
  assert.equal(c.name,'IELTS');assert.match(c.invite_code,/^[A-F0-9]{16}$/);
  await run('Join',{code:c.invite_code.toLowerCase()},student);await run('Join',{code:c.invite_code},student);
  assert.equal(members.length,1);
  const list=await run('List',{},student);assert.equal(list.classes.length,1);assert.equal(list.classes[0].invite_code,undefined);
  const detail=await run('Get',{id:c.id},student);assert.equal(detail.classroom.invite_code,undefined);assert.equal(detail.members,undefined);
  await assert.rejects(run('Get',{id:c.id},outsider),{status:404});
  const rotated=await run('RotateCode',{id:c.id},teacher);
  assert.notEqual(rotated.classroom.invite_code,c.invite_code);
  await assert.rejects(run('Join',{code:c.invite_code},outsider),{status:404});
  await run('Archive',{id:c.id,archived:true},teacher);
  await assert.rejects(run('Join',{code:rotated.classroom.invite_code},outsider),{status:404});
  assert.equal((await run('Get',{id:c.id},student)).classroom.archived,true);
  await run('Archive',{id:c.id,archived:false},teacher);
  await run('Join',{code:rotated.classroom.invite_code},outsider);
});
test('teacher ownership, admin boundary, removal, restoration and self-leave',async()=>{
  const {teacher,other,admin,student,outsider,run}=fixture();
  const {classroom:c}=await run('Create',{name:'A'},teacher);
  await run('Join',{code:c.invite_code},student);
  for(const actor of [other,admin]){
    assert.equal((await run('List',{},actor)).classes.length,0);
    await assert.rejects(run('Get',{id:c.id},actor),{status:404});
    await assert.rejects(run('Archive',{id:c.id,archived:true},actor),{status:404});
    await assert.rejects(run('MemberStatus',{id:c.id,studentId:student.sub,status:'removed'},actor),{status:404});
  }
  await assert.rejects(run('Create',{name:'A'},student),{status:403});
  await assert.rejects(run('Join',{code:c.invite_code},teacher),{status:403});
  await assert.rejects(run('Get',{id:c.id},undefined),{status:401});
  await run('MemberStatus',{id:c.id,studentId:student.sub,status:'removed'},teacher);
  await assert.rejects(run('Join',{code:c.invite_code},student),{status:404});
  await assert.rejects(run('Get',{id:c.id},student),{status:404});
  await run('MemberStatus',{id:c.id,studentId:student.sub,status:'active'},teacher);
  await run('Leave',{id:c.id},outsider);
  assert.equal((await run('Get',{id:c.id},teacher)).members[0].status,'active');
  await run('Leave',{id:c.id},student);
  assert.equal((await run('List',{},student)).classes.length,0);
  await run('Join',{code:c.invite_code},student);
  assert.equal((await run('Get',{id:c.id},teacher)).members.length,1);
});
test('invalid input and identity spoofing rejected or ignored',async()=>{
  const {teacher,student,run,classes,budgets}=fixture();
  await assert.rejects(run('Create',{name:' '},teacher),{status:400});
  await assert.rejects(run('Get',{id:'x&owner_id=eq.foo'},teacher),{status:400});
  const {classroom:c}=await run('Create',{name:'A',owner_id:student.sub},teacher);
  assert.equal(classes[0].owner_id,teacher.sub);
  await assert.rejects(run('Join',{code:'bad'},student),{status:400});
  assert.ok(budgets.some(x=>x[0]==='class-join:'+student.sub));
});

test('optional approval keeps pending students outside the class until teacher approves',async()=>{
 const {teacher,student,run}=fixture();const {classroom:c}=await run('Create',{name:'Approval'},teacher);
 await run('Update',{id:c.id,name:c.name,approvalRequired:true},teacher);
 const pending=await run('Join',{code:c.invite_code},student);assert.equal(pending.status,'pending');
 assert.equal((await run('List',{},student)).classes[0].membership_status,'pending');
 await assert.rejects(run('Get',{id:c.id},student),{status:404});
 await run('MemberStatus',{id:c.id,studentId:student.sub,status:'active'},teacher);
 assert.equal((await run('Get',{id:c.id},student)).classroom.id,c.id);
});
