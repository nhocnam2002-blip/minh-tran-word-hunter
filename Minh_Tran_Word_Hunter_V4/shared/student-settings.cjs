'use strict';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
module.exports=({db,auth,fail,consumeBudget})=>{
  const q=encodeURIComponent;
  async function profile(id){return (await db('wh_student_profiles','student_id=eq.'+q(id)+'&select=display_name,goal,exam_date'))[0]||null;}
  return async (action,b,event)=>{
    if(action==='studentSettingsGet'){
      const u=await auth.requireUser(event,['student']);
      return {profile:await profile(u.sub),displayName:u.displayName||String(u.email||'Student').split('@')[0].slice(0,60)};
    }
    if(action==='studentSettingsSave'){
      const u=await auth.requireUser(event,['student']);
      await consumeBudget('profile-save:'+u.sub,20,3600);
      const name=typeof b.displayName==='string'?b.displayName.trim():'';
      const goal=typeof b.goal==='string'?b.goal.trim():null;
      const exam=b.examDate===null||b.examDate===''?null:b.examDate;
      if(!name||name.length>60||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)||goal===null||goal.length>500)fail('Enter a display name (1–60 characters) and a goal up to 500 characters.');
      if(exam!==null&&(typeof exam!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(exam)||!Number.isFinite(Date.parse(exam))||new Date(exam).toISOString().slice(0,10)!==exam||exam<'1900-01-01'||exam>'2100-12-31'))fail('Enter a valid exam date.');
      const result=await db('rpc/wh_student_profile_save','','POST',{p_student:u.sub,p_name:name,p_goal:goal,p_exam:exam});
      auth.invalidateProfile(u.sub);
      return {profile:Array.isArray(result)?result[0]:result,displayName:name};
    }
    if(action==='studentProfileView'){
      const u=await auth.requireUser(event,['teacher','admin']);
      if(!uuid(b.studentId))fail('Invalid student.',400);
      if(u.role==='teacher'){
        if(!uuid(b.classroomId))fail('Classroom required.',403);
        const [c]=await db('wh_classrooms','id=eq.'+q(b.classroomId)+'&owner_id=eq.'+q(u.sub)+'&select=id');
        if(!c)fail('Student not available.',404);
        const [member]=await db('wh_classroom_members','classroom_id=eq.'+q(c.id)+'&student_id=eq.'+q(b.studentId)+'&status=eq.active&select=student_id');
        if(!member)fail('Student not available.',404);
      }
      return {profile:await profile(b.studentId)};
    }
    fail('Unknown settings action.',404);
  };
};
