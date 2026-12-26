'use strict';
const app=document.querySelector('#app'),sample=[
 {id:'sample-garden',title:'The Rooftop Garden',source:'Sample test · IELTS Academic Reading',count:5,minutes:12,published:true},
 ...['Stepwells','European transport systems 1990–2010','The psychology of innovation','Tea and the Industrial Revolution','Gifted children and learning'].map((title,i)=>{const t=i<3?1:2,p=i<3?i+1:i-2,source='Orange 10 · Test '+t+' · Passage '+p;return {id:'cam10-t'+t+'-p'+p,title:source+' – '+title,source,count:i===2?14:13,minutes:20,published:true,protected:true,owner:'synthetic-admin',revision:'fixture'}}),
 {id:'fixture-no-cover',title:'A deliberately long title for the narrow screen without any assigned illustration',source:'QA test · IELTS Academic Reading',count:13,minutes:20,published:true}
];
const api=async(action,data)=>{if(action==='readingList')return{tests:sample};if(action==='readingGet')return {test:{...sample.find(x=>x.id===data.id),passage:'A synthetic reading passage.',questionGroups:[],questions:[{type:'short-answer',prompt:'A synthetic reading question',answers:['example'],options:[]}]}};if(action==='readingManage')return{ok:true};throw Error('Synthetic demo only. No production API call was sent.')};
function render(role){WhReading.unmount();
 if(role==='login'){WhRoleUI.login({app,cat:'🐱',api,notify:()=>{},onAuthenticated:()=>{}});return;}
 if(role==='admin'){app.innerHTML='<div class="layout"><aside>'+WhDashboard.toggleButton()+'<div class="brand"><small>Minh Tran Learning</small><img class="reasy-logo" src="/reasy-logo.webp"></div><div class="nav"><button>Admin dashboard</button><button>Teacher Studio</button><button class="active">Reading Studio</button><button>Escape Room</button></div><div class="asidefoot"><button class="ghost tiny" style="color:white">Sign out</button></div></aside><main class="main"><div class="top"><div><div class="eyebrow">Admin workspace</div><h1>Reading Studio</h1></div></div><div id="readingApp"></div></main></div>'}
 else WhRoleUI.student({app,email:'student@example.invalid',games:[],categoryHtml:'',emptyMessage:'No games',page:'readingStudio'});
 WhReading.mount(document.querySelector('#readingApp'),{api,user:{role,sub:'synthetic-admin'},mode:'studio',copy:()=>{}});
}
document.addEventListener('click',event=>{const id=event.target.closest('[data-preview]')?.dataset.preview;if(!id)return;if(id==='missing'){const img=document.querySelector('.read-cover img');if(img)img.src='/missing-synthetic-cover.webp';return;}if(id==='360'){const frame=document.createElement('iframe');frame.src='/theme-qa.html?within=1';frame.title='Student preview at 360 pixels';frame.width='360';frame.height='820';frame.style.cssText='display:block;margin:auto;border:1px solid var(--line);max-width:100%';app.replaceChildren(frame);WhReading.unmount();return;}render(id)});
render('student');
