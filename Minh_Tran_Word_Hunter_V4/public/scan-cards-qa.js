'use strict';
const app=document.querySelector('#app');
const samples=[
 [18,4,1,'CAM 18 · Test 4 · Passage 1 – Green roofs'],
 [16,4,2,'Changes In Reading Habits'],
 [18,2,3,'CAM 18 · Test 2 · Passage 3 – An ideal city'],
 [12,1,2,'Collecting as a hobby'],
 [19,1,3,'CAM 19 · Test 1 · Passage 3 – The persistence and peril of misinformation'],
 [18,1,3,'Conquering Earth’s space junk problem'],
 [13,1,1,'Tourism New Zealand website'],
 [99,1,1,'A long synthetic title with no matching illustration that must wrap on mobile'],
].map(([book,test,passage,title],index)=>({id:'fixture-'+index,book,test,passage,title,folder:'Orange '+book+' / Test '+test,count:20,published:true,studentLibrary:true,adminOwned:true,revision:'fixture'}));
const api=async action=>{if(action==='scanList')return {levels:samples};throw Error('Synthetic preview only. No production API call.')};
function render(role){
 WhScanningZone.unmount();
 app.innerHTML='<main class="main" style="max-width:1500px"><div class="top"><h1>Scanning Zone</h1></div><div id="scanning"></div></main>';
 WhScanningZone.mount(document.querySelector('#scanning'),{api,user:{sub:'fixture',role},teacher:role==='admin',isAdmin:role==='admin'});
}
document.addEventListener('click',event=>{const role=event.target.closest('[data-preview]')?.dataset.preview;if(!role)return;
 if(role==='missing'){const img=document.querySelector('.scan-card-cover img');if(img)img.src='/missing-qa-illustration.webp';return;}
 if(role==='mobile'){WhScanningZone.unmount();const frame=document.createElement('iframe');frame.src='/scan-cards-qa.html?mobile=1';frame.width='360';frame.height='820';frame.title='Scanning Zone at 360px';frame.style.cssText='display:block;margin:auto;border:1px solid var(--line);max-width:100%';app.replaceChildren(frame);return;}
 render(role);
});
render('student');
