'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fixture=require('./reading-fixture.cjs');
const origin='https://reasy.test';
const scripts=['core/utils','reading-covers','passage-layout','reading-voice','reading-reasoning','reading-plan','reading-full','reading'];
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  ['style','reading','reading-full'].map(name=>'<link rel="stylesheet" href="/'+name+'.css">').join('')+
  '<main id="app" style="padding:14px"><div id="readingApp"></div></main>'+scripts.map(name=>'<script src="/'+name+'.js"></script>').join('');
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    const p=await browser.newPage({viewport:{width:1360,height:820}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',dialog=>dialog.accept());
    p.setDefaultTimeout(5000);
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!==origin)return r.abort();
      if(!u.pathname.includes('.'))return r.fulfill({body:html,contentType:'text/html'});
      return r.fulfill({path:'public'+u.pathname});
    });
    const {api}=fixture();
    let offset=0,attemptId;
    await p.exposeFunction('readingApi',async(action,body)=>{
      const real=Date.now;
      Date.now=()=>real()+offset;
      try{
        const result=await api(action,body);
        if(action==='readingFullStart')attemptId=result.attempt.id;
        return result;
      }finally{Date.now=real;}
    });
    await p.clock.install();
    const mount=async id=>{
      await p.goto(origin+'/reading-studio');
      await p.evaluate(attemptId=>window.WhReading.mount(document.getElementById('readingApp'),{
        api:window.readingApi,user:{role:'student',sub:'s'},mode:'studio',attemptId
      }),id);
    };
    const press=(action,id)=>p.locator('[data-read="'+action+'"]'+(id!==undefined?'[data-id="'+id+'"]':'')).click();
    const pace=label=>p.waitForFunction(label=>document.querySelector('[data-pace-label]')?.textContent===label,label);
    const visible=i=>p.locator('[data-read="full-passage"][data-id="'+i+'"][aria-pressed="true"]').waitFor();
    const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    try{
      await mount();
      await press('format','full');
      await press('collection','vol');
      await p.locator('[data-reading-search]').fill('VOL 9');
      await press('full-setup','vol9-t1');
      await p.check('input[value="strategy"]');
      assert(await p.isChecked('[name="rollover"]'));
      await p.fill('[name="p1"]','19');
      assert(await p.isDisabled('[data-full-start] [type="submit"]'));
      await p.fill('[name="p1"]','18');
      await p.check('input[name="lock"]');
      await p.click('[data-full-start] [type="submit"]');
      await pace('P1');await fit();
      await p.fill('[name="q0"]','city');
      await press('full-passage',1);await visible(1);await pace('P1');
      await press('full-passage',0);await visible(0);
      assert.equal(await p.inputValue('[name="q0"]'),'city');
      await p.fill('[name="q1"]','city');
      await press('full-passage',1);await visible(1);await pace('P1');
      await p.fill('[name="q0"]','city');await pace('P2');
      assert(await p.isDisabled('[data-read="full-passage"][data-id="0"]'));
      assert.match(await p.innerText('[data-pace]'),/^3[23]:/);
      await p.fill('[name="q1"]','city');
      await press('full-passage',2);await visible(2);
      offset+=61000;await p.clock.fastForward(61000);await pace('P3');
      await p.waitForFunction(()=>document.querySelector('[data-read="full-passage"][data-id="1"]').disabled);
      // Headless Chromium on Linux cannot resize a fullscreen window.
      await p.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
      await p.setViewportSize({width:390,height:820});
      await mount(attemptId);await pace('P3');await fit();
      await p.fill('[name="q0"]','city');
      await p.click('.rf-nav .read-submit');
      await p.locator('.read-result-overview').waitFor();
      assert.equal(await p.innerText('.read-result-donut strong'),'5/6');
      await press('full-review',1);
      assert.match(await p.innerText('[data-review-passage-text]'),/Passage 2/);
      await press('result-summary');
      await press('library');
      await press('format','full');
      await press('full-setup','cam18-t1');
      await p.click('[data-full-start] [type="submit"]');
      await pace('P1');await fit();
      assert.match(await p.innerText('[data-reading-clock]'),/^(60:00|59:5\d)$/);
      offset+=1201000;await p.clock.fastForward(1201000);await pace('P2');
      assert(!await p.isDisabled('[data-read="full-passage"][data-id="0"]'));
      offset+=2400000;await p.clock.fastForward(2400000);
      await p.locator('.read-result-overview').waitFor();
      assert.equal(await p.innerText('.read-result-donut strong'),'0/6');
      assert.deepEqual(errors,[]);
      console.log('Full Reading desktop and mobile passed.');
    }catch(error){
      console.error(errors,await p.locator('body').innerText().then(s=>s.slice(0,500)));
      throw error;
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
