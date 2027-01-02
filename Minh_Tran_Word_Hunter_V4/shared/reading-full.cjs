'use strict';
const plan=require('../public/reading-plan.js');

// Keep the three parent revisions immutable. Namespace group IDs for grading only,
// so that reused heading choices and unordered pairs cannot affect another passage.
function combine(manifest,sections){
  const questions=[],questionGroups=[];
  for(const [i,section] of sections.entries()){
    const local=value=>value?(i+1)+'-'+value:'';
    questionGroups.push(...section.questionGroups.map(g=>({...g,id:local(g.id)})));
    questions.push(...section.questions.map(q=>({...q,groupId:local(q.groupId),pairGroup:local(q.pairGroup)})));
  }
  return {...manifest,questions,questionGroups,count:questions.length,sections};
}

function advance(attempt,now){
  const full=plan.advance(attempt.full,Math.min(now,attempt.deadline));
  return {...attempt,full,deadline:full.stage===3&&full.lock?Math.min(full.started,attempt.deadline):attempt.deadline};
}

function apply(attempt,test,b,now,parseAnnotations,fail){
  const {full}=attempt;
  if(!Number.isInteger(b.view)||b.view<0||b.view>2||!Array.isArray(b.marks)||b.marks.length!==3)fail('Invalid passage.');
  if(b.revision!==attempt.revision)fail('This test is open in another tab. Reload to use the latest answers.',409);
  const answers=[...attempt.answers],marks=[...attempt.marks];
  let start=0,complete=false,answeredNext=false;
  for(const [i,section] of test.sections.entries()){
    const end=start+section.questions.length;
    if(!plan.locked(full,i)){
      marks[i]=parseAnnotations(b.marks[i]);
      for(let j=start;j<end;j++){
        const value=b.answers[j].trim();
        if(i===full.stage+1&&value&&value!==attempt.answers[j])answeredNext=true;
        answers[j]=value;
      }
    }
    if(i===full.stage)complete=answers.slice(start,end).every(Boolean);
    start=end;
  }
  const next=plan.visit(full,now,b.view,complete,answeredNext);
  return {...attempt,answers,marks,full:next,updatedAt:now};
}

function create({requireTest,snapshot,makeAttempt,insert,db,key,hash,fail,state}){
  return async function start(b,user,classContext){
    if(!user||classContext||b.classAssignmentId||b.mode!=='studio')fail('Full tests require individual Reading Studio practice.',403);
    const info=typeof b.paper==='string'&&plan.identity(b.paper);
    if(!info||!plan.valid(b.config))fail('Select a full test and a valid time split.');
    const sections=await Promise.all([1,2,3].map(n=>requireTest(info.id+'-p'+n,user)));
    if(sections.some(s=>!s.published||!s.questions?.length||!s.revision))fail('All three passages must be published.',404);
    const parts=sections.map(s=>({id:s.id,revision:s.revision}));
    const revision=hash(JSON.stringify(parts));
    const manifest={id:'full-'+info.id,revision,parts,source:info.label,title:info.label+' · Full Test',published:true,owner:'system',protected:true};
    const ref=key('revision',manifest.id+'-'+revision);
    // Older imports may not have a frozen snapshot yet.
    await Promise.all(sections.map(s=>snapshot(s)));
    await db('wh_workspace','','POST',{id:ref,data:manifest},true);
    const test=combine(manifest,sections);
    const attempt=makeAttempt(test,user,'studio');
    attempt.full=plan.start(b.config,attempt.startedAt);
    attempt.deadline=attempt.startedAt+attempt.full.total*60000;
    attempt.marks=[[],[],[]];
    if(!await insert('attempt',attempt.id,attempt))fail('Could not start test.',409);
    return state(attempt,null,test);
  };
}
module.exports={combine,advance,apply,create};
