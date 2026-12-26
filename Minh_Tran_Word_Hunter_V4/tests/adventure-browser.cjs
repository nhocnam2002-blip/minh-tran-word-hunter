const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
for(const role of ['student','teacher','admin']){
 const p=await browser.newPage();
 p.setDefaultTimeout(3200);
 p.on('pageerror',e=>console.log('page error',e.message));
 let enabled=role==='admin',active=false;
 const user={sub:'u1',role,email:role+'@example.invalid'};
 await p.addInitScript(()=>sessionStorage.setItem('wh_session','cookie'));
 await p.route('**/*',r=>{
   const url=new URL(r.request().url()),path=url.pathname;
   if(url.hostname!=='reasy.test')return r.abort();
   if(path==='/api'){
     const b=r.request().postDataJSON();
     if(b.action==='setAdventureView')active=b.active;
     const result={config:{online:true},me:{user:{...user,adventure:enabled?{active}:undefined}},adminDashboard:{users:[{role:'teacher',id:'u3',email:'staff@example.invalid'},{role:'student',id:'u2',email:'sample@example.invalid'}],adventurePreview:true},adventureAccess:{...user,allowed:enabled,granted:enabled},setAdventureGrant:{enabled:b.enabled},studentHistory:{attempts:[]},readingHistory:{attempts:[]}}[b.action]||{};
     return r.fulfill({json:result});
   }
   if(path.startsWith('/api/adventure/')){
     const file=path.split('/').pop();
     return r.fulfill({path:'reasy-adventure/'+file+(file==='map.webp'?'':'.txt'),contentType:{'map.js':'text/javascript','map.css':'text/css','map.webp':'image/webp'}[file]});
   }
   const file='public'+path;
   return r.fulfill({path:fs.existsSync(file)&&fs.statSync(file).isFile()?file:'public/index.html'});
 });
 const home=async()=>{await p.goto('https://reasy.test/login');await p.waitForSelector('aside .nav')};
 await home();
 const trigger=p.locator('aside [data-act=adventure]');
 if(!enabled){assert.equal(await trigger.count(),0);enabled=true;await home()}
 if(role==='teacher'){
   assert.equal(await trigger.count(),0);await p.close();console.log('PASS teacher excluded');continue;
 }
 if(role==='admin'){assert.equal(await p.locator('[data-act=adventuregrant]').count(),1);await p.click('[data-act=adventuregrant]');await p.waitForSelector('[data-act=adventuregrant][aria-pressed=true]')}
 await trigger.click();await p.waitForSelector('dialog[open]');assert(active);
 await p.locator('[data-area=hunting-area]').press('Enter');
 await p.waitForSelector('dialog',{state:'detached'});
 assert.match(await trigger.innerText(),/Back to map/);
 await trigger.click();await p.waitForSelector('dialog[open]');
 await home();await p.waitForSelector('dialog[open]');
 if(role==='student'){
   for(const [name,path] of [['History','history'],['Starred Zone','starred-questions']]){
     await p.locator('[data-area=archive]').press('Enter');
     await p.locator('dialog').getByRole('button',{name:new RegExp(name)}).last().click();
     await p.waitForURL('**/'+path);
     await trigger.click();await p.waitForSelector('dialog[open]');
   }
 }
 await p.click('.ra-exit');await p.waitForFunction(()=>document.querySelector('aside [data-act=adventure]').textContent.includes('Adventure'));
 assert(!active);await home();assert.equal(await p.locator('dialog').count(),0);
 console.log('PASS',role);await p.close();
}
}finally{await browser.close()}
})();

