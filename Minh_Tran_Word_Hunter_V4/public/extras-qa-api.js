'use strict';
(()=>{
 const native=window.fetch.bind(window),words=[],now=Date.now(),feedbackId='feedback-'+'a'.repeat(64)+'-11111111-1111-1111-1111-111111111111';
 let unread=true;
 const row=(mode,title,correct,wrong)=>({id:'demo-'+mode,mode,gameId:mode+':demo',title,name:'Demo learner',started:now-60000,total:5,done:5,correct,wrong,status:'Completed'});
 const result=body=>new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
 window.fetch=async(input,options={})=>{
   if(new URL(input,location.origin).pathname!=='/api')return native(input,options);
   const b=JSON.parse(options.body);
   switch(b.action){
    case 'config':return result({online:false,ai:false});
    case 'onlineProgress':return result({attempts:[{id:'demo-exam',gameId:'demo-exam',title:'Sample vocabulary',name:'Demo learner',started:now-30000,total:5,index:5,attempts:7,wrong:2,status:'finished'}],before:null});
    case 'modeProgress':return result({attempts:b.source==='scanRoom'?[]:[row(b.mode,b.mode==='scan'?'Garden scan':b.mode==='decision'?'Critical example':'Battle example',4,1)],next:null});
    case 'readingProgressOverview':return result({attempts:[row(b.mode,b.mode==='studio'?'Reading sample':'Escape sample',3,2)],next:null});
    case 'readingLiveResults':return result({results:[]});
    case 'feedbackUnread':return result({unread});
    case 'feedbackSeen':unread=false;return result({saved:true});
    case 'adminFeedback':return result({items:[{id:feedbackId,email:'demo@example.test',message:'Synthetic feedback',createdAt:new Date(now).toISOString(),hasImage:false}],hasMore:false});
    case 'studentStars':return result({items:[]});
    case 'vocabList':return result({items:words});
    case 'vocabSave':{const item={key:'qa-'+b.mode+'-'+b.term,mode:b.mode,term:b.term,meaning:b.meaning||'',context:b.context||'',title:b.title,date:new Date().toISOString()};const i=words.findIndex(w=>w.key===item.key);if(i>=0)words.splice(i,1);words.push(item);return result({saved:true,item});}
    case 'vocabRemove':{const i=words.findIndex(w=>w.key===b.key);if(i>=0)words.splice(i,1);return result({saved:false});}
    case 'studentLibrary':return result({games:[]});
    default:return new Response(JSON.stringify({error:'Synthetic preview only: '+b.action}),{status:400});
   }
 };
})();
