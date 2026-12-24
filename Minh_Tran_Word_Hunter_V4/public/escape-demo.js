'use strict';
(()=>{
const root=document.getElementById('readingApp'),output=document.getElementById('results');
const fields=[
  {type:'sentence-completion',room:'The lantern room',prompt:'The explorers carried a lantern made of ____.',answers:['brass'],limit:1,hintParagraphs:'A',hintSentence:'Mira picked up a brass lantern and stepped through the gate.'},
  {type:'tfng',room:'The silent bridge',prompt:'The bridge remained completely still when the team crossed it.',answers:['false'],hintParagraphs:'B',hintSentence:'It swayed from side to side as they crossed.',choices:['true','false','not given'].map(value=>({value,label:value.toUpperCase()}))},
  {type:'matching-information',room:'The hidden chamber',prompt:'Which paragraph describes how to find the treasure?',groupId:'g',answers:['c'],hintParagraphs:'C',hintSentence:'The map pointed to a stone chest below the roots of the oldest tree.',choices:['a','b','c'].map(value=>({value,label:value.toUpperCase()}))}
];
const passage='A. At sunset, a team of explorers reached the entrance to an ancient temple. Long vines hung from the arch over two great doors. Mira picked up a brass lantern and stepped through the gate.\n\nB. The first chamber led to a narrow wooden bridge. It swayed from side to side as they crossed. On the far bank, a golden compass lay among the leaves.\n\nC. Following the compass, the team reached a chamber with a map carved into the wall. The map pointed to a stone chest below the roots of the oldest tree.';
const test={title:'The Lost Temple',passage,questions:fields,minutes:0,questionGroups:[{id:'g',type:'matching-information',content:'Choose a paragraph.',options:['A','B','C']}],chestMessage:'Chúc mừng em đã vượt qua cả ba cánh cửa! Phần thưởng của em là một ngôi sao vàng.'};
let index,wrong,misses,started,lockedUntil,prize='',answers,annot,fast=false,room;
const now=()=>Date.now()+120000;
const initial=()=>{index=wrong=misses=lockedUntil=0;started=now();answers=['','',''];annot=[];room={id:'demo',status:'waiting',mode:'escape',title:test.title,count:3,minutes:0};};
function view(){
 const done=index===fields.length;
 const questions=done?fields:fields.map(({answers,hintParagraphs,hintSentence,...q},i)=>i===index?{...q,eliminated:'',hintParagraphs:misses>=2?hintParagraphs:'',hintSentence:misses>=3?hintSentence:''}:{type:q.type,room:q.room});
 const result=done?{items:fields.map((q,i)=>({prompt:q.prompt,number:i+1,answer:answers[i],expected:q.answers,correct:true})),score:3,total:3,accuracy:100,seconds:Math.floor((now()-started)/1000)}:null;
 return {attempt:{id:'demo',createdAt:started},test:{...test,questions,chestMessage:done?prize||test.chestMessage:''},status:done?'finished':'active',serverNow:now(),index,wrong,questionWrong:misses,lockedUntil,answers,rewards:{},annotations:annot,result};
}
const api=async(action,body)=>{
 if(action==='readingState')return view();
 if(action==='readingAnswer'){
   if(now()<lockedUntil)throw Error('Wait for the countdown.');
   const val=body.answer.trim().toLowerCase();
   if(!val)throw Error('Enter an answer.');
   const good=fields[index].answers.includes(val);
   answers[index]=val;
   if(good){index++;misses=0;lockedUntil=0;}else{misses++;wrong++;lockedUntil=now()+(fast?350:30000);}
   return {...view(),good};
 }
 if(action==='readingAnnotate'){annot=body.annotations;return {};}
 if(action==='readingBoard')return {room,board:[]};
 if(action==='readingRoomStart'){prize=body.chestMessage;room.status='active';setTimeout(()=>start(false),0);return {room};}
 if(action==='readingList')return {tests:[{...test,id:'demo',published:true,count:3,source:'Local demo'}]};
 if(action==='readingStart'){initial();return view();}
 if(action==='readingHistory')return {attempts:[]};
 throw Error('This preview uses demo data only.');
};
window.WhReadingVoice={create:()=>({stop(){}})};
function start(host){
 initial();
 window.WhReading.mount(root,{api,user:{role:host?'teacher':'student',sub:'demo'},mode:'escape',...(host?{host:true,roomId:'demo'}:{attemptId:'demo'}),copy:async()=>{}});
 setTimeout(()=>history.replaceState({},'', '/escape-demo'),0);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const find=selector=>root.querySelector(selector);
let checks;
async function run(){
 checks=0;
 const check=(value,name)=>{if(!value)throw Error(name);output.textContent=(++checks)+' passed · '+name;};
 const send=async()=>{find('button[type=submit]').click();await pause(70);};
 const input=()=>find('[data-escape-form] input');
 const set=async val=>{input().value=val;await send();};
 const waitUntil=async condition=>{
   const end=performance.now()+3500;
   while(!condition()&&performance.now()<end)await pause(50);
 };
 const doorCleared=()=>!find('.escape-gate');
 const isUnlocked=()=>find('[data-escape-form] fieldset:enabled')&&find('[type=submit]:enabled');
 try{
  document.querySelectorAll('.demo button').forEach(b=>b.disabled=true);
  fast=true;start(false);await pause(80);
  check(isUnlocked()&&input().matches(':enabled'),'Input initially enabled');
  await set('iron');
  check(input().matches(':disabled')&&find('[type=submit]:disabled')&&!find('.read-mark'),'First miss locks without hints');
  await waitUntil(isUnlocked);
  check(isUnlocked()&&input().matches(':enabled'),'Empty text box and submit unlock');
  await set('glass');
  check(find('.read-mark-green')&&!find('.read-mark-blue'),'Second miss highlights paragraph');
  await waitUntil(isUnlocked);await set('wood');
  check(find('.read-mark-blue')?.textContent===fields[0].hintSentence&&!find('.read-mark-green'),'Third miss highlights sentence');
  await waitUntil(isUnlocked);await set('brass');
  check(find('.escape-gate')||matchMedia('(prefers-reduced-motion: reduce)').matches,'Door opens on success');
  check(!find('.read-mark')&&!find('.escape-chest'),'Hints reset, treasure stays hidden');
  await waitUntil(doorCleared);check(!find('.escape-gate'),'Door clears');
  find('input[value=true]').click();await send();
  check(input().matches(':disabled'),'Radio choices lock');
  await waitUntil(isUnlocked);check(isUnlocked()&&input().matches(':enabled'),'Radio choices unlock');
  find('input[value=false]').click();await send();await waitUntil(doorCleared);
  find('select').value='a';await send();check(find('select:disabled'),'Dropdown locks');
  await waitUntil(isUnlocked);check(isUnlocked()&&find('select:enabled'),'Dropdown unlocks');
  find('select').value='c';await send();
  check(find('.escape-chest')&&find('#escape-prize-message').hidden,'Treasure appears closed after final room');
  await waitUntil(doorCleared);find('.escape-chest').click();
  check(!find('#escape-prize-message').hidden&&find('#escape-prize-message').textContent===(prize||test.chestMessage),'Treasure opens');
  check(document.documentElement.scrollWidth<=innerWidth+1,'Layout fits');
  output.textContent='All '+checks+' checks passed';
 }catch(err){output.textContent='Failed · '+err.message;}
 finally{fast=false;document.querySelectorAll('.demo button').forEach(b=>b.disabled=false);}
}
document.getElementById('reset').onclick=()=>{output.textContent='';start(false);};
document.getElementById('teacher').onclick=()=>{output.textContent='';start(true);};
document.getElementById('test').onclick=run;
start(false);
})();
