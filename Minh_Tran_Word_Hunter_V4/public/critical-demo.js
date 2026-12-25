'use strict';
(()=> {
 const game={id:'demo',type:'tfng',title:'Community garden',count:1};
 const question={id:'q1',type:'tfng',source:'Practice example',question:'The garden collects rainwater.',evidence:'The community garden stores water collected from the roofs of nearby houses.',blankCount:0};
 const attempt={id:'example',answered:0,score:0,completed:false};
 const review={...question,answer:'TRUE',chosen:['TRUE'],correct:true,pairs:[['collects rainwater','stores water collected from the roofs']],explanation:'Both refer to water collected from roofs.',distractor:'None.',strategy:'Compare the meaning.'};
 const api=async action=>{
  if(action==='decisionList')return {games:[game],types:[{id:'tfng',label:'True / False / Not Given'}]};
  if(action==='decisionStart')return {game,question,attempt};
  if(action==='decisionAnswer'){Object.assign(attempt,{answered:1,score:1,completed:true});return {attempt,review};}
  if(action==='decisionState')return {game,attempt,review:[review]};
  throw Error('Synthetic demo only');
 };
 window.WhDecision.mount(document.getElementById('decisionApp'),{api,user:{role:'student'}});
})();
