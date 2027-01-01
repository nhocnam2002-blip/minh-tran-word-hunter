'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const createReading=require('../shared/reading.cjs');
const sample=createReading.sample;
const {workbook}=require('../public/reading-notes-export.js');

function fixture(){
  const rows=new Map(),now=Date.now(),room={id:'finished-room',revision:'room-v1',owner:'teacher-1',mode:'studio',testId:sample.id,testRevision:sample.revision,title:sample.title,count:5,minutes:12,startedAt:now-720000,deadline:now-1000,expiresAt:now+3600000};
  const teacher={role:'teacher',sub:'teacher-1'},other={role:'teacher',sub:'teacher-2'},student={role:'student',sub:'student-1'},admin={role:'admin',sub:'admin-1'};
  const put=(kind,value)=>rows.set('reading-'+kind+'-'+value.id,{id:'reading-'+kind+'-'+value.id,data:structuredClone(value)});
  put('room',room);put('room',{...room,id:'active',revision:'active-v1',deadline:now+720000});put('room',{...room,id:'empty',revision:'empty-v1'});put('room',{...room,id:'escape',mode:'escape'});
  for(let i=0;i<10;i++){
    put('attempt',{id:'attempt-'+i,userId:'student-'+i,roomId:room.id,mode:'studio',testId:sample.id,testRevision:sample.revision,title:sample.title,name:'Student '+i,count:5,createdAt:room.startedAt,startedAt:room.startedAt,submittedAt:i===0?0:room.startedAt+100000+i*1000,
      answers:[i<6?'false':'true',i<7?'true':'false',i<3?'true':'not given','rainwater',i===0?'':'workshop']});
  }
  // Excluded: removed and foreign-room attempts.
  for(const [id,roomId,removedAt] of [['removed',room.id,now],['foreign','active',0]])put('attempt',{id,userId:id,roomId,mode:'studio',name:id,answers:['','','','',''],removedAt});
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  async function db(table,query,method='GET',body){
    if(table==='rpc/wh_room_board_changes')return {changed:[],versions:body.p_versions};
    assert.equal(table,'wh_workspace');
    const params=new URLSearchParams(query);
    const items=[...rows.values()].filter(row=>[...params].every(([key,value])=>{
      const val=key==='id'?row.id:key.startsWith('data->>')?row.data[key.slice(7)]:null;
      if(value.startsWith('eq.'))return String(val)===value.slice(3);
      if(value.startsWith('like.'))return String(val).startsWith(value.slice(5).replace(/\*$/,''));
      return true;
    }));
    if(method==='PATCH'){items.forEach(row=>rows.set(row.id,{id:row.id,...structuredClone(body)}));return items.map(row=>rows.get(row.id));}
    const selected=items.slice(Number(params.get('offset')||0),Number(params.get('offset')||0)+Number(params.get('limit')||200));
    if(params.get('select')?.startsWith('attemptId:'))return selected.map(row=>Object.fromEntries(params.get('select').split(',').map(field=>{const [alias,source]=field.split(':');return [alias,structuredClone(row.data[source.split(/->>?/).at(-1)])];})));
    return structuredClone(selected);
  }
  const reading=createReading({db,auth:{requireUser:async event=>event.user||fail('Sign in.',401)},fail,id:randomUUID,sign:()=>'',eq:(a,b)=>a===b});
  const run=(action,body,user=teacher)=>reading(action,body,{user,headers:{authorization:'mock'}});
  return {run,room,teacher,other,student,admin,rows};
}
test('finished-room analysis uses the frozen test, unsubmitted attempts, and exact heatmap thresholds',async()=>{
  const {run,room}=fixture();
  const result=await run('readingRoomAnalysis',{roomId:room.id});
  assert.equal(result.students.length,10);assert.equal(result.test.passage,sample.passage);
  assert.equal(result.test.questions[0].hintSentence,sample.questions[0].hintSentence);
  for(const q of result.test.questions)for(const key of ['answers','explanation','paraphrases','distractors','reasoning'])assert.ok(!(key in q),key+' must not be returned for class correction');
  assert.deepEqual(result.questions.map(q=>q.commonWrong),[[{answer:'FALSE',count:6}],[{answer:'TRUE',count:7}],[{answer:'TRUE',count:3}],[],[]]);
  assert.deepEqual(result.questions.map(q=>[q.wrong,q.unanswered,q.rate,q.severity]),[[6,0,60,'orange'],[7,0,70,'orange'],[3,0,30,'medium'],[0,0,0,'low'],[1,1,10,'low']]);
  assert.ok(result.students.every((person,i)=>i===0||person.score<=result.students[i-1].score));
  assert.equal(result.students[0].rank,1);
  assert.equal(result.students.filter(person=>person.score===result.students[0].score).at(-1).rank,1);
  assert.equal(result.students.find(person=>person.id==='attempt-0').statuses[4],'unanswered');
  assert.equal(result.students.find(person=>person.id==='attempt-0').seconds,719);
  assert.ok(!result.students.some(person=>'userId' in person||'answers' in person));
  const empty=await run('readingRoomAnalysis',{roomId:'empty'});
  assert.equal(empty.students.length,0);assert.ok(empty.questions.every(q=>q.rate===null&&q.severity==='empty'));
});
test('most common wrong responses use grading normalization, exclude blanks and correct answers, and preserve ties',async()=>{
  const {run,room,rows}=fixture();
  for(let i=0;i<10;i++){
    const attempt=rows.get('reading-attempt-attempt-'+i).data;
    if(i<3)attempt.answers[0]=['FALSE',' false ','False'][i];
    else if(i<6)attempt.answers[0]=['not given','NOT GIVEN','not   given'][i-3];
    if(i<3)attempt.answers[3]=['Tap water',' tap   water ','TAP WATER'][i];
    else if(i===3)attempt.answers[3]='river water';
    else if(i===4)attempt.answers[3]=' ';
  }
  let analysis=await run('readingRoomAnalysis',{roomId:room.id});
  assert.deepEqual(analysis.questions[0].commonWrong,[{answer:'FALSE',count:3},{answer:'NOT GIVEN',count:3}]);
  assert.deepEqual(analysis.questions[3].commonWrong,[{answer:'tap water',count:3}]);
  assert.equal(analysis.questions[3].wrong,5);assert.equal(analysis.questions[3].unanswered,1);
  for(let i=0;i<7;i++)rows.get('reading-attempt-attempt-'+i).data.answers[3]='response '+i;
  analysis=await run('readingRoomAnalysis',{roomId:room.id});
  assert.equal(analysis.questions[3].commonWrong.length,5);
  assert.equal(analysis.questions[3].otherTiedWrong,2);
  assert.ok(analysis.questions[3].commonWrong.every(item=>item.count===1));
});
test('analysis and notes are restricted to the owner/admin of a finished Reading room',async()=>{
  const {run,room,student,other,admin}=fixture();
  for(const user of [student,other])for(const action of ['readingRoomAnalysis','readingSaveReviewNotes']){
    await assert.rejects(run(action,{roomId:room.id,revision:room.revision,notes:[]},user),{status:403});
  }
  await assert.rejects(run('readingRoomAnalysis',{roomId:'active'}),{status:409});
  await assert.rejects(run('readingSaveReviewNotes',{roomId:'active',notes:[]}),{status:409});
  assert.equal((await run('readingRoomAnalysis',{roomId:'escape'})).students.length,0);
  assert.equal((await run('readingRoomAnalysis',{roomId:room.id},admin)).students.length,10);
});
test('room-scoped vocabulary pairs validate exact source offsets, persist, and enforce revision conflicts',async()=>{
  const {run,room}=fixture();
  const analysis=await run('readingRoomAnalysis',{roomId:room.id});
  const passageStart=sample.passage.indexOf('Bristol'),questionStart=sample.questions[0].prompt.indexOf('Bristol');
  const note={id:'pair-1',color:2,question:{scope:'q:0:prompt',start:questionStart,end:questionStart+7,text:'fake'},passage:{start:passageStart,end:passageStart+7,text:'fake'},vi:' thành phố '};
  const saved=await run('readingSaveReviewNotes',{roomId:room.id,revision:analysis.revision,notes:[note]});
  assert.equal(saved.notes[0].question.text,'Bristol');assert.equal(saved.notes[0].passage.text,'Bristol');assert.equal(saved.notes[0].vi,'thành phố');
  assert.deepEqual((await run('readingRoomAnalysis',{roomId:room.id})).notes,saved.notes);
  assert.deepEqual((await run('readingRoomAnalysis',{roomId:'empty'})).notes,[]);
  await assert.rejects(run('readingSaveReviewNotes',{roomId:room.id,revision:analysis.revision,notes:[]}),{status:409});
  for(const invalid of [{...note,color:12},{...note,question:{scope:'q:99:prompt',start:0,end:1}},{...note,passage:{start:0,end:999999}},{...note,vi:'a'.repeat(501)}]){
    await assert.rejects(run('readingSaveReviewNotes',{roomId:room.id,revision:saved.revision,notes:[invalid]}),{status:400});
  }
  const removed=await run('readingSaveReviewNotes',{roomId:room.id,revision:saved.revision,notes:[]});
  assert.deepEqual(removed.notes,[]);
});
test('Excel export creates a genuine ZIP workbook and keeps formula-looking input as text',()=>{
  const bytes=workbook([{question:{text:'=2+2'},passage:{text:'<word> & phrase'},vi:'Nghĩa tiếng Việt'}]);
  const buffer=Buffer.from(bytes);
  assert.equal(buffer.readUInt32LE(0),0x04034b50);
  assert.ok(buffer.includes(Buffer.from('t="inlineStr"')));
  assert.ok(buffer.includes(Buffer.from('=2+2')));
  assert.ok(buffer.includes(Buffer.from('&lt;word&gt; &amp; phrase')));
  assert.ok(buffer.includes(Buffer.from('Nghĩa tiếng Việt')));
  assert.equal(buffer.readUInt32LE(buffer.length-22),0x06054b50);
});

test('live board uses immutable original question numbers even for delta updates or no students',async()=>{
  const {run,rows,other}=fixture();
  const room=rows.get('reading-room-active').data;
  rows.delete('reading-attempt-foreign');
  room.testId='numbered';room.testRevision='frozen';
  const frozen={...sample,id:'numbered',revision:'frozen',questions:sample.questions.map((q,i)=>({...q,originalNumber:27+i}))};
  rows.set('reading-revision-numbered-frozen',{id:'reading-revision-numbered-frozen',data:frozen});
  const student={...rows.get('reading-attempt-attempt-0').data,id:'numbered-student',roomId:'active',testId:'numbered',testRevision:'frozen',revision:'attempt-v1',currentQuestion:2,answers:['true','','','','']};
  rows.set('reading-attempt-numbered-student',{id:'reading-attempt-numbered-student',data:student});
  const result=await run('readingBoard',{roomId:'active'});
  assert.deepEqual(result.questionNumbers,[27,28,29,30,31]);
  assert.equal(result.board.find(a=>a.id==='numbered-student').currentQuestion,2);
  assert.deepEqual(result.board.find(a=>a.id==='numbered-student').statuses,['correct','unanswered','unanswered','unanswered','unanswered']);
  assert.deepEqual((await run('readingBoard',{roomId:'active',versions:{}})).questionNumbers,[27,28,29,30,31]);
  assert.deepEqual((await run('readingBoard',{roomId:'empty'})).questionNumbers,[1,2,3,4,5]);
  await assert.rejects(run('readingBoard',{roomId:'active'},other),{status:403});
});
test('teacher can send and delete a live note; student sees the empty note',async()=>{
  const {run,rows,student,other}=fixture();
  const active=rows.get('reading-room-active').data;
  const a={...rows.get('reading-attempt-attempt-0').data,id:'note-attempt',roomId:'active',mode:'studio',revision:'a1',userId:student.sub,startedAt:active.startedAt};
  rows.set('reading-attempt-note-attempt',{id:'reading-attempt-note-attempt',data:a});
  const body={roomId:'active',attemptId:a.id};
  const bodyStudent={attemptId:a.id};
  // Authenticated public live endpoint receives a verified user.
  await assert.rejects(run('readingTeacherNote',{...body,note:'no'},other),{status:403});
  assert.equal((await run('readingTeacherNote',{...body,note:'Check paragraph B'})).teacherNote,'Check paragraph B');
  assert.equal((await run('readingMonitor',body)).teacherNote,'Check paragraph B');
  assert.equal((await run('readingTeacherNote',{...body,note:''})).teacherNote,'');
  assert.equal((await run('readingMonitor',body)).teacherNote,'');
  assert.equal(rows.get('reading-attempt-note-attempt').data.teacherNote,'');
  assert.equal((await run('readingState',bodyStudent,student)).teacherNote,'');
});
test('active Studio teacher can extend, shorten or remove the limit; student sees the authoritative deadline',async()=>{
  const {run,rows,student,other,admin}=fixture();
  const active=rows.get('reading-room-active').data;
  const originalStart=Date.now()-120000;
  active.startedAt=originalStart;active.minutes=12;active.deadline=originalStart+12*60000;
  const studentAttempt=structuredClone(rows.get('reading-attempt-attempt-1').data);
  Object.assign(studentAttempt,{id:'timed-student',roomId:'active',submittedAt:0,startedAt:originalStart});
  rows.set('reading-attempt-timed-student',{id:'reading-attempt-timed-student',data:studentAttempt});
  for(const user of [student,other])await assert.rejects(run('readingRoomTime',{roomId:'active',minutes:20},user),{status:403});
  for(const minutes of [-1,181,1.5,'20',1])await assert.rejects(run('readingRoomTime',{roomId:'active',minutes}),{status:400});
  for(const minutes of [20,5,0,10]){
    const {room}=await run('readingRoomTime',{roomId:'active',minutes},admin);
    assert.equal(room.status,'active');assert.equal(room.startedAt,originalStart);assert.equal(room.minutes,minutes);
    assert.equal(room.deadline,minutes?originalStart+minutes*60000:0);
    const live=await run('readingLive',{attemptId:'timed-student'},student);
    assert.equal(live.deadline,room.deadline);assert.equal(live.status,'active');assert.ok(Number.isFinite(live.serverNow));
    const state=await run('readingState',{attemptId:'timed-student'},student);
    assert.deepEqual(state.answers,studentAttempt.answers);assert.equal(state.deadline,room.deadline);
  }
  assert.equal((await run('readingBoard',{roomId:'active'})).room.minutes,10);
  await assert.rejects(run('readingRoomTime',{roomId:'finished-room',minutes:20}),{status:409});
  await assert.rejects(run('readingRoomTime',{roomId:'escape',minutes:20}),{status:403});
  active.startedAt=0;active.deadline=0;
  const saved=rows.get('reading-room-active').data; saved.startedAt=0;saved.deadline=0;
  await assert.rejects(run('readingRoomTime',{roomId:'active',minutes:20}),{status:409});
});

test('unified Reading progress includes completed/expired Studio, counts blanks wrong, isolates room ownership',async()=>{
  const {run,other,student,rows}=fixture();
  rows.delete('reading-attempt-foreign');
  const result=await run('readingProgressOverview',{mode:'studio'});
  assert.equal(result.attempts.length,10);
  const a=result.attempts.find(a=>a.id==='attempt-0');
  assert.equal(a.status,'Time expired');assert.equal(a.done,4);assert.equal(a.correct+a.wrong,5);
  assert.ok(result.attempts.every(a=>!('answers' in a)&&!('userId' in a)));
  assert.equal((await run('readingProgressOverview',{mode:'studio'},other)).attempts.length,0);
  await assert.rejects(run('readingProgressOverview',{mode:'studio'},student),{status:403});
});

test('heatmap changes at exact 20%, 50% and 80%; 0% is green',async()=>{
  const {run,room,rows}=fixture();
  for(let i=0;i<10;i++){
    const a=rows.get('reading-attempt-attempt-'+i).data;
    a.answers=[i<2?'false':'true',i<5?'true':'false',i<8?'true':'not given','rainwater','workshop'];
  }
  const result=await run('readingRoomAnalysis',{roomId:room.id});
  assert.deepEqual(result.questions.map(q=>[q.rate,q.severity]),[[20,'medium'],[50,'orange'],[80,'high'],[0,'low'],[0,'low']]);
});
test('Escape correction includes guest attempts, recovered mistakes and unanswered rooms',async()=>{
  const {run,rows,student}=fixture();
  const a=rows.get('reading-attempt-attempt-0').data;
  rows.set('reading-attempt-escape-guest',{id:'reading-attempt-escape-guest',data:{...a,id:'escape-guest',roomId:'escape',mode:'escape',userId:null,actorRole:'guest',index:4,wrong:2,questionWrong:0,missedQuestions:[0,2],answers:['true','false','not given','rainwater','']}});
  const result=await run('readingRoomAnalysis',{roomId:'escape'});
  assert.equal(result.students.length,1);
  assert.deepEqual(result.questions.map(q=>q.rate),[100,0,100,0,100]);
  assert.equal(result.legacyEscape,false);
  assert.ok(!('answers' in result.test.questions[0]));
  await assert.rejects(run('readingRoomAnalysis',{roomId:'escape'},student),{status:403});
  delete rows.get('reading-attempt-escape-guest').data.missedQuestions;
  assert.equal((await run('readingRoomAnalysis',{roomId:'escape'})).legacyEscape,true);
});

test('teacher correction renders the same grouped controls as student Studio, and Escape uses one question per room',()=>{
  const vm=require('node:vm'),fs=require('node:fs');
  const groups=[{id:'match',type:'matching-information',content:'Which section contains the information?',options:['A','B']},{id:'summary',type:'summary-completion',content:'A device [[28]] makes it possible.',options:[]}];
  const testData={title:'Layout test',passage:'A paragraph.\n\nB paragraph.',questionGroups:groups,questions:[
    {type:'matching-information',groupId:'match',originalNumber:27,prompt:'Locate the information',choices:[{value:'a',label:'A'},{value:'b',label:'B'}]},
    {type:'summary-completion',groupId:'summary',originalNumber:28,prompt:'A device',choices:[]},
    {type:'short-answer',originalNumber:29,prompt:'A ____ example',choices:[]}
  ]};
  const data={room:{id:'layout'},test:testData,students:[],notes:[{color:2,question:{scope:'g:1:content',start:17,end:22},passage:{start:0,end:1}}],questions:testData.questions.map((q,index)=>({index,number:q.originalNumber,rate:50,severity:'orange',wrong:1,total:2}))};
  const code=fs.readFileSync(require('node:path').join(__dirname,'../public/reading.js'),'utf8').replace('    const launch=roomId?',`    window.layoutTest={reviewAnswer,render(data){room=data.room;classData=data;renderClassCorrection();},student(test){screen='studio';draft={answers:test.questions.map(()=>''),annotations:[]};state={test};return studioQuestions(test,draft.answers);},jump(index){jumpClassQuestion(index);}};return;\n    const launch=roomId?`);
  function mount(mode){
    const root={innerHTML:'',isConnected:true,dataset:{},classList:{toggle(){},remove(){},contains(){return false}},querySelector(){return null},querySelectorAll(){return []},addEventListener(){}};
    const context={window:{WhReadingVoice:{create(){return {stop(){}}}}},document:{querySelector(){return true},addEventListener(){}},history:{replaceState(){}},location:{origin:'https://example.test'},AbortController,crypto:{randomUUID},setTimeout,clearTimeout,setInterval,clearInterval};
    vm.runInNewContext(code,context);context.window.WhReading.mount(root,{mode,user:{role:'teacher'},api:async()=>{},host:true});return {root,helpers:context.window.layoutTest};
  }
  const studio=mount('studio'),original=studio.helpers.student(testData);
  for(const mode of ['studio','escape']){
    const {reviewAnswer}=mount(mode).helpers;
    const item={answer:'a',expected:['b'],correct:false};
    const q={...testData.questions[0],reviewStatus:'answer-only'};
    const html=reviewAnswer(item,q,0);
    assert.match(html,/read-review-expected">B</);
    assert.doesNotMatch(html,/data-read="locate"/);
    assert.match(reviewAnswer(item,{...q,explanation:'A new explanation'},0),/data-read="locate"/);
    assert.match(reviewAnswer(item,{...q,reasoning:{comparison:'Evidence'}},0),/data-read="locate"/);
    assert.match(reviewAnswer(item,testData.questions[0],0),/data-read="locate"/);
  }
  assert.match(original,/read-match-matrix/);assert.match(original,/read-inline-blank/);
  studio.helpers.render(data);
  assert.match(studio.root.innerHTML,/read-workbench read-class-student-workbench/);
  assert.match(studio.root.innerHTML,/read-match-matrix/);assert.match(studio.root.innerHTML,/read-inline-blank/);
  assert.equal((studio.root.innerHTML.match(/data-read="class-locate"/g)||[]).length,3);
  assert.match(studio.root.innerHTML,/name="q1"/);assert.match(studio.root.innerHTML,/data-class-source="g:1:content" data-class-offset="15"/);
  const escape=mount('escape');escape.helpers.render(data);
  assert.match(escape.root.innerHTML,/read-escape-card/);assert.match(escape.root.innerHTML,/Room 1/);
  assert.equal((escape.root.innerHTML.match(/data-read="class-locate"/g)||[]).length,1);
  escape.helpers.jump(1);assert.match(escape.root.innerHTML,/Room 2/);assert.match(escape.root.innerHTML,/name="q1"/);
});

test('Critical Strike automatically highlights a completed mouse selection, preserving undo',()=>{
  const vm=require('node:vm'),fs=require('node:fs'),events={},rootEvents={};
  const source={dataset:{decisionSource:'0:question',blank:''},textContent:'A useful phrase',innerHTML:''};
  const node={nodeType:1,closest:()=>source};
  const range={startContainer:node,endContainer:node,startOffset:2,toString:()=> 'useful'};
  const selected={rangeCount:1,isCollapsed:false,getRangeAt:()=>range,removeAllRanges(){this.isCollapsed=true;}};
  const root={isConnected:true,contains:()=>true,querySelector:()=>null,querySelectorAll:()=>[source],addEventListener:(name,fn)=>rootEvents[name]=fn};
  const context={window:{getSelection:()=>selected},document:{createRange:()=>({selectNodeContents(){},setEnd(){},toString:()=> 'A '}),addEventListener:(name,fn)=>events[name]=fn},AbortController,requestAnimationFrame:fn=>fn(),setTimeout,clearTimeout,setInterval,clearInterval};
  const code=fs.readFileSync(require('node:path').join(__dirname,'../public/decision.js'),'utf8').replace('    void (roomId?setupRoom():library())','    window.markTest={markAction};return;\n    void (roomId?setupRoom():library())');
  vm.runInNewContext(code,context);context.window.WhDecision.mount(root,{api:async()=>{},user:{role:'student'}});
  rootEvents.pointerdown({target:node});
  events.pointerup({button:0,pointerType:'mouse'});
  assert.equal(source.innerHTML,'A <mark class="decision-user-mark">useful</mark> phrase');
  context.window.markTest.markAction('undo-mark');
  assert.equal(source.innerHTML,'A useful phrase');
});
test('finished rooms keep teacher highlights independent of vocabulary, student data and other rooms',async()=>{
  const {run,room,student,other}=fixture();
  for(const roomId of [room.id,'escape']){
    const {revision}=await run('readingRoomAnalysis',{roomId});
    const highlights=[{scope:'passage',start:0,end:7},{scope:'q:0:prompt',start:4,end:12}];
    const save=payload=>run('readingSaveReviewNotes',{roomId,revision,...payload});
    for(const user of [student,other])await assert.rejects(run('readingSaveReviewNotes',{roomId,revision,highlights},user),{status:403});
    for(const invalid of [null,{},Array(201).fill(highlights[0]),[{scope:'q:99:prompt',start:0,end:1}],[{scope:'passage',start:-1,end:2}]]){
      await assert.rejects(save({highlights:invalid}),{status:400});
    }
    const saved=await save({highlights});
    assert.deepEqual(saved.highlights,highlights);
    await assert.rejects(save({highlights:[]}),{status:409});
    const notes=[{id:'word-1',kind:'word',passage:{start:0,end:7},color:0,vi:' thử '},
      {id:'word-2',kind:'word',question:highlights[1],color:1,vi:''}];
    const next=await run('readingSaveReviewNotes',{roomId,revision:saved.revision,notes});
    const analysis=await run('readingRoomAnalysis',{roomId});
    assert.deepEqual(analysis.highlights,highlights);
    assert.equal(analysis.notes[0].passage.text,sample.passage.slice(0,7));
    assert.equal(analysis.notes[1].question.text,sample.questions[0].prompt.slice(4,12));
    assert.ok(Buffer.from(workbook(analysis.notes)).includes(Buffer.from('thử')));
    assert.deepEqual((await run('readingRoomAnalysis',{roomId:'empty'})).highlights,[]);
    const visible=(await run('readingRoomInfo',{roomId},student)).room;
    for(const key of ['reviewHighlights','reviewNotes','highlights','notes'])assert.ok(!(key in visible));
    const removed=await run('readingSaveReviewNotes',{roomId,revision:next.revision,highlights:[]});
    assert.deepEqual(removed.notes,analysis.notes);
    assert.deepEqual(removed.highlights,[]);
  }
});
