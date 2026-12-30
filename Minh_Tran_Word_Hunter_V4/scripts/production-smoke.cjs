'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin='https://minh-tran-word-hunter.minh-ielts-live.workers.dev';

async function verify(browser){
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    const response=await page.goto(origin+'/login',{waitUntil:'domcontentloaded',timeout:20000});
    assert.equal(response.status(),200);
    await page.locator('#accountEmail').waitFor({timeout:12000});
    assert.ok(await page.locator('#accountPassword').isVisible());
    const source=fs.readFileSync('public/index.html','utf8').match(/src="(\/app\.js[^"]*)"/)[1];
    assert.equal(await page.locator('script[src^="/app.js"]').getAttribute('src'),source);
    const script=await page.request.get(origin+source,{timeout:15000});
    assert.ok(script.ok() && (await script.body()).equals(fs.readFileSync('public/app.js')),'Deployed app.js differs from checkout');
    const config=await page.request.post(origin+'/api',{data:{action:'config'},timeout:15000});
    assert.equal(config.status(),200);
    assert.equal((await config.json()).online,true);
    assert.ok(await page.evaluate(()=>typeof globalThis.WhRouter.inviteCode==='function' &&
      typeof globalThis.WhWordHunterStudy.optionMeaning==='function' &&
      typeof globalThis.WhStudyContent.strings==='function'));
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(let attempt=1;attempt<=3;attempt++){
      try{await verify(browser);console.log('PASS production login, script, API and Word Hunter modules');return;}
      catch(error){
        if(attempt===3)throw error;
        console.warn(error.message);
        await new Promise(resolve=>setTimeout(resolve,10000));
      }
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
