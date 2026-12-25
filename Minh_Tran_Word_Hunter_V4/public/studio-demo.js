'use strict';
(()=>{
 const root=document.getElementById('readingApp'),teacher={role:'teacher',sub:'demo-host'},student={role:'student',sub:'demo-student'};
 const passage='A. The greenhouse uses rainwater collected from the roof. Plants grow in raised beds.\n\nB. Volunteers meet every Friday to check the water levels.';
 const questions=[
  {type:'tfng',originalNumber:27,prompt:'The greenhouse collects rainwater.',choices:['true','false','not given'].map(value=>({value,label:value.toUpperCase()})),answers:['true'],hintParagraphs:'A'},
  {type:'sentence-completion',originalNumber:28,prompt:'Plants grow in raised ____.',limit:1,choices:[],answers:['beds'],hintParagraphs:'A'},
  {type:'matching-information',originalNumber:29,prompt:'The schedule of the volunteers.',groupId:'match',choices:['a','b'].map(value=>({value,label:value.toUpperCase()})),answers:['b'],hintParagraphs:'B'}
 ];
 const test={id:'demo',title:'Garden Club',passage,questions,questionGroups:[{id:'match',type:'matching-information',content:'Which paragraph contains the information?',options:['A','B']}],minutes:0};
 const {answers:omit,...unused}=questions[0];
 const publicTest={...test,questions:questions.map(({answers,...q})=>q)};
 let note='Look at paragraph A.',room={id:'demo',title:test.title,status:'active',mode:'studio',count:3,minutes:10,startedAt:Date.now(),deadline:Date.now()+600000},annotations=[],teacherMarks=[];
 let result={room,test:publicTest,students:[{id:'student1',rank:1,name:'Demo learner',score:1,statuses:['correct','incorrect','unanswered'],seconds:20}],questions:[{index:0,number:27,severity:'none',rate:0,correct:1,wrong:0,incorrect:0,unanswered:0,total:1,commonWrong:[]},{index:1,number:28,severity:'high',rate:100,correct:0,wrong:1,incorrect:1,unanswered:0,total:1,commonWrong:[{answer:'soil',count:1}]},{index:2,number:29,severity:'high',rate:100,correct:0,wrong:1,incorrect:0,unanswered:1,total:1,commonWrong:[]}],notes:[],revision:'demo-v1'};
 const attempt={id:'student1',name:'Demo learner',count:3,createdAt:Date.now(),startedAt:Date.now()},answers=['true','soil',''],statuses=['correct','incorrect','unanswered'];
 const syncRoom=()=>{const saved=localStorage.getItem('qa-room-time');if(saved)Object.assign(room,JSON.parse(saved));};
 if(!localStorage.getItem('qa-room-time'))localStorage.setItem('qa-room-time',JSON.stringify({minutes:room.minutes,deadline:room.deadline,startedAt:room.startedAt}));
 syncRoom();
 const state=()=>({attempt,test:publicTest,deadline:room.deadline,status:'active',serverNow:Date.now(),room,answers,annotations,teacherMarks,teacherNote:note,currentQuestion:1});
 const api=async(action,body={})=>{
  syncRoom();switch(action){
    case 'readingBoard':return {room,questionNumbers:[27,28,29],board:[{...attempt,currentQuestion:1,answered:2,count:3,correct:1,wrong:1,statuses,seconds:20}]};
    case 'readingMonitor':return {attempt,test,answers,statuses,annotations,teacherMarks,teacherNote:note,currentQuestion:1};
    case 'readingTeacherNote':note=body.note;return {ok:true,teacherNote:note};
    case 'readingJoin':return state();
    case 'readingState':return state();
    case 'readingLive':return {status:'active',teacherNote:note,teacherMarks:[],deadline:room.deadline,serverNow:Date.now(),voice:null};
    case 'readingRoomTime':room.minutes=body.minutes;room.deadline=body.minutes?room.startedAt+body.minutes*60000:0;localStorage.setItem('qa-room-time',JSON.stringify({minutes:room.minutes,deadline:room.deadline,startedAt:room.startedAt}));return {room};
    case 'readingRoomAnalysis':return {...result,room:{...room,status:'finished'}};
    case 'readingRoomEnd':room.status='finished';return {room};
    case 'readingSaveReviewNotes':result.notes=body.notes;result.revision='demo-v2';return {notes:result.notes,revision:result.revision};
    case 'readingDraft':return {attempt,teacherNote:note,teacherMarks};
    case 'readingRooms':return {rooms:[room]};
    case 'readingRoomInfo':return {room};
    default:throw Error('Synthetic preview only: '+action);
  }
 };
 window.WhReadingVoice={create:()=>({stop(){},pollHost(){},receive(){},toggleTeacher(){}})};
 const mount=mode=>{
  room.status=mode==='finish'?'finished':'active';
  history.replaceState({},'',mode==='finish'?'/studio-demo?view=correction':'/studio-demo');
  window.WhReading.mount(root,{api,user:mode==='student'?student:teacher,host:mode!=='student',mode:'studio',roomId:'demo',copy:async()=>{}});
  setTimeout(()=>history.replaceState({},'','/studio-demo'),0);
 };
 document.getElementById('board').onclick=()=>mount('board');
 document.getElementById('student').onclick=()=>mount('student');
 document.getElementById('finish').onclick=()=>mount('finish');
 mount('board');
})();
