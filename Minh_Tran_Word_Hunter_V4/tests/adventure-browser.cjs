const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--mute-audio']});
try{
for(const role of ['student','teacher','admin']){
 const p=await browser.newPage();
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>console.log('page error',e.message));
 const enabled=role!=='teacher';
 let active=false,language='en',guideSeen=false;
 const user={sub:'u1',role,email:role+'@example.invalid'};
 await p.addInitScript(()=>sessionStorage.setItem('wh_session','cookie'));
 await p.route('**/*',r=>{
   const url=new URL(r.request().url()),path=url.pathname;
   if(url.hostname!=='reasy.test')return r.abort();
   if(path==='/api'){
     const b=r.request().postDataJSON();
     if(b.action==='setAdventureView')active=b.active;
     if(b.action==='studentExperienceSave'){active=b.mode==='adventure';language=b.language;}
     if(b.action==='adventureGuideSeen')guideSeen=true;
     const result={config:{online:true},me:{user:{...user,experience:{language},adventure:enabled?{active,guideSeen}:undefined}},studentExperienceSave:{mode:b.mode,language:b.language},adventureGuideSeen:{seen:true},adminDashboard:{users:[{role:'teacher',id:'u3',email:'staff@example.invalid'},{role:'student',id:'u2',email:'sample@example.invalid'}],adventurePreview:true},adventureAccess:{...user,allowed:enabled,granted:enabled},studentHistory:{attempts:[]},readingHistory:{attempts:[]}}[b.action]||{};
     return r.fulfill({json:result});
   }
   if(path.startsWith('/api/adventure/')){
     const file=path.split('/').pop();
     return r.fulfill({path:'reasy-adventure/'+file+(file==='map.webp'?'':'.txt'),contentType:{'map.js':'text/javascript','map.css':'text/css','map.webp':'image/webp'}[file]});
   }
   const file='public'+path;
   return r.fulfill({path:fs.existsSync(file)&&fs.statSync(file).isFile()?file:'public/index.html'});
 });
 const mapReady=async()=>{await p.waitForSelector('dialog[open] .ra-root');await p.locator('dialog[open] .rw-loading').waitFor({state:'detached'});};
 const home=async()=>{await p.goto('https://reasy.test/login');await p.waitForSelector('aside .nav:visible, .adventure-feature-actions:visible')};
 await home();
 // Adventure hides the Classic sidebar and exposes Back to map in the feature toolbar.
 const trigger=p.locator('aside [data-act=adventure]:visible, .adventure-feature-actions [data-act=adventure]:visible');
 if(role==='teacher'){
   assert.equal(await trigger.count(),0);await p.close();console.log('PASS teacher excluded');continue;
 }
 assert.equal(await p.locator('[data-act=adventuregrant]').count(),0);
 if(role==='student'){
   // Emulate the successful sign-in callback's pending welcome marker.
   await p.evaluate(email=>sessionStorage.setItem('wh_student_welcome_pending',email),user.email);
   await p.goto('https://reasy.test/login');await p.waitForSelector('.reasy-welcome');
   assert.match(await p.locator('.reasy-welcome h1').innerText(),/Hello, student/);
   await p.locator('input[name=welcome-language][value=en]').check();
   assert(await p.locator('input[name=welcome-mode][value=classic]').isEnabled());
   assert(await p.locator('input[name=welcome-mode][value=adventure]').isEnabled());
   await p.locator('input[name=welcome-mode][value=adventure]').check();
   await p.click('[data-welcome-go]');await mapReady();
   const size=await p.locator('dialog[open]').boundingBox();const viewport=p.viewportSize();
   assert(Math.abs(size.width-viewport.width)<2&&Math.abs(size.height-viewport.height)<2);
   await p.waitForSelector('.ra-guide-card');assert.match(await p.locator('.ra-guide-title').innerText(),/Welcome to Reasy Island/);
   await p.locator('.ra-guide-top button').click();await p.waitForFunction(()=>!document.querySelector('dialog')?.querySelector('div')?.shadowRoot?.querySelector('.ra-guide-card'));
   assert(guideSeen);
 }else{await trigger.click();await mapReady();}
 assert(active);
 await p.locator('[data-area=hunting-area]').press('Enter');
 await p.waitForSelector('dialog',{state:'detached'});
 assert.match(await trigger.innerText(),/Back to map/);
 await trigger.click();await mapReady();
 await home();await mapReady();
 if(role==='student'){
   for(const [name,path] of [['History','history'],['Starred Zone','starred-questions']]){
     await p.locator('[data-area=archive]').press('Enter');
     await p.locator('dialog').getByRole('button',{name:new RegExp(name)}).last().click();
     await p.waitForURL('**/'+path);
     await trigger.click();await mapReady();
   }
 }
 await p.click('.ra-exit');await p.waitForFunction(()=>document.querySelector('aside [data-act=adventure]').textContent.includes('Adventure'));
 assert(!active);await home();assert.equal(await p.locator('dialog').count(),0);
 console.log('PASS',role);await p.close();
}
}finally{await browser.close()}
})();

