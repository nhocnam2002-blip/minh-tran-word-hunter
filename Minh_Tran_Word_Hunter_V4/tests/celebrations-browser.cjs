'use strict';
// Run from the project directory with Playwright installed. No external API writes.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.REASY_UI_ORIGIN||'https://reasy.test';
const output=process.env.REASY_UI_SHOTS;
const fake='https://reasy.test';
const learner={sub:'student-test',role:'student',email:'test@example.invalid',experience:{language:'vi'}};
const giftLevels={cow:5,tiger:50,chubby:80};
let level=4,peakLevel=4,visits=0,stored=null,failVisit=false;
const pet=require('../shared/student-pet.cjs')({
  auth:{requireUser:async()=>learner},consumeBudget:async()=>{},
  fail:message=>{throw Error(message);},
  progress:async()=>({level,peakLevel,coins:60,food:{kibble:1,pate:0,shrimp:0,jerky:0,soup:0}}),
  db:async(table,query,method,body)=>{
    if(method)stored=structuredClone(body.data);
    return stored?[{data:structuredClone(stored)}]:[];
  }
});

async function mock(route){
  const b=route.request().postDataJSON();
  let data={
    config:{online:true,decoder:true},me:{user:learner},studentLibrary:{games:[]},
    studentMilestones:{streak:1,best:3,games:5,playedToday:true,week:[]},studentModeStats:{modes:{}},
    studentSettingsGet:{profile:{}},finish:{result:{completed:true}},
    adventureAccess:{...learner,allowed:true,granted:true},setAdventureView:{active:true}
  }[b.action]||{};
  if(b.action==='studentExp'){
    data={level,totalExp:25*level*(level+1),exp:0,nextExp:50*(level+1)};
    if(b.petNotices)data.petGifts=Object.keys(giftLevels).filter(id=>peakLevel>=giftLevels[id]&&!stored?.cats[id]);
  }
  if(b.action==='studentPet'){
    visits++;
    if(failVisit)return route.fulfill({status:503,json:{error:'offline'}});
    data=await pet({},null);
  }
  if(b.action==='studentPetAction')data=await pet({},b);
  return route.fulfill({json:data});
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
   args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:840},serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  p.setDefaultTimeout(18000);
  await p.addInitScript(()=>sessionStorage.setItem('wh_session','cookie'));
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url()),u=url.pathname;
    if(url.origin!==site)return route.abort();
    if(u==='/api')return mock(route);
    if(route.request().method()!=='GET')return route.abort();
    if(site!==fake)return route.continue();
    if(u.startsWith('/api/adventure/')){
      const file=path.basename(u);
      return route.fulfill({path:'reasy-adventure/'+file+(file==='map.webp'?'':'.txt'),
        contentType:{'map.js':'text/javascript','map.css':'text/css','map.webp':'image/webp'}[file]});
    }
    const file='public'+u;
    if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file,contentType:/\.m?js$/.test(file)?'text/javascript':undefined});
    return route.fulfill({path:'public/index.html'});
  });
  const capture=async name=>{
    if(!output)return;
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await p.waitForTimeout(890);
    if(await notice.count()){
      assert.ok(await notice.locator('.rc-panel').evaluate(el=>{
        const bounds=el.getBoundingClientRect();
        return Number(getComputedStyle(el).opacity)>.9&&Math.abs(bounds.top+bounds.height/2-innerHeight/2)<2;
      }),'Celebration should be visible at the center of the viewport');
    }
    await p.screenshot({path:path.join(output,name+'.png')});
  };
  const start=async target=>{
    const ready=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON().action==='studentExp');
    await p.goto(site+target);
    await ready;await p.waitForTimeout(180);
  };
  const notice=p.locator('#levelUpNotice[open]');
  const home=p.locator('aside [data-act="studentsettings"]');
  const tab=p.locator('[data-settings-page="pet"]');
  const starred=el=>el.evaluate(b=>getComputedStyle(b,'::after').content.includes('★'));
  const gain=async n=>{
    level=n;peakLevel=Math.max(n,peakLevel);
    await p.evaluate(async()=>{await api('finish',{},true);await syncStudentExp();});
  };
  await start('/exams');
  assert.equal(await home.innerText(),'Home');
  assert.equal(await notice.count(),0);
  await gain(5);
  await notice.waitFor();
  assert.match(await notice.innerText(),/Bò Sữa/);
  assert.equal(await notice.locator('b').first().textContent(),'5');
  assert.equal(new URL(p.url()).pathname,'/exams');
  assert.equal(visits,0);
  await capture('Reasy-Level-5');
  await p.keyboard.press('Escape');
  await notice.waitFor({state:'detached'});
  assert.ok(await starred(home));
  await start('/exams');
  assert.equal(await notice.count(),0);
  assert.ok(await starred(home));
  await home.click();
  await tab.waitFor();
  assert.ok(await starred(tab));
  assert.equal(await p.locator('h1').first().innerText(),'Home');
  await capture('Reasy-Home-Pet');
  failVisit=true;
  await tab.click();
  await p.locator('[data-pet-op="retry"]').waitFor();
  assert.ok(await starred(tab));
  failVisit=false;
  await p.locator('[data-pet-op="retry"]').click();
  await p.locator('.pet-care[open]').waitFor();
  assert.ok(!await starred(tab)&&!await starred(home));
  const guide=await p.locator('.pet-care').innerText();
  for(const name of ['Word Hunter','Scanning Zone','Reading Studio','Escape Room','Battlefield','Ức gà khô'])assert.ok(guide.includes(name));
  await capture('Reasy-Pet-Guide');
  await p.locator('.pet-care [data-pet-page="inventory"]').click();
  await p.locator('[data-pet-op="feed"][data-pet-target="kibble"]').waitFor();
  await p.locator('.pet-header [data-pet-page="shop"]').click();
  await p.locator('[data-pet-op="buy"][data-pet-target="tiger"]').click();
  await notice.waitFor();
  assert.match(await notice.innerText(),/Con Cọp/);
  await notice.locator('.rc-visit').click();
  await p.locator('.pet-stage[data-pet-cat="tiger"]').waitFor();
  await p.locator('[data-settings-page="overview"]').click();
  await p.setViewportSize({width:390,height:844});
  await gain(50);
  await notice.waitFor();
  assert.equal(await notice.locator('.rc-gift').count(),0);
  await capture('Reasy-Level-Mobile');
  await notice.locator('.rc-done').click();
  await gain(50);
  assert.equal(await notice.count(),0);
  await gain(80);
  await notice.waitFor();
  assert.match(await notice.innerText(),/Mập/);
  await capture('Reasy-Cat-Mobile');
  await notice.locator('.rc-visit').click();
  await p.locator('[data-pet-op="select"][data-pet-target="chubby"]').waitFor({state:'attached'});
  await p.locator('.pet-care[open]').waitFor();
  assert.ok(!await starred(tab));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(stored.cats.chubby);
  await start('/settings');
  await tab.click();
  await p.locator('.pet-care').waitFor();
  assert.equal(await p.locator('.pet-care[open]').count(),0);
  assert.equal(await notice.count(),0);
  await p.locator('.pet-care summary').click();
  await p.locator('.pet-care[open]').waitFor();
  learner.sub='other-student';
  learner.experience.language='en';
  if(site===fake)learner.adventure={active:true,guideSeen:true};
  stored=null;level=peakLevel=5;
  await p.setViewportSize({width:1280,height:840});
  await p.emulateMedia({reducedMotion:'reduce'});
  await start('/exams');
  await notice.waitFor();
  assert.match(await notice.innerText(),/Cow Cat/);
  if(site===fake){
    await p.locator('dialog[open] .ra-stage.ra-pet-gift').waitFor();
    await notice.locator('.rc-done').click();
    await capture('Reasy-Adventure-Gift');
    await p.locator('[data-area="home"]').press('Enter');
    await tab.waitFor();
    assert.ok(await starred(tab));
    await tab.click();
  }else await notice.locator('.rc-visit').click();
  await p.locator('.pet-care[open]').waitFor();
  assert.ok(!await starred(tab));
  assert.match(await p.locator('.pet-care').innerText(),/Dried chicken breast/);
  assert.deepEqual(errors,[]);
  console.log('PASS Home, in-page level 5, stars through reload + failed visit, guide, inventory, purchased cat, no duplicate at 50, level 80, mobile, reload.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
