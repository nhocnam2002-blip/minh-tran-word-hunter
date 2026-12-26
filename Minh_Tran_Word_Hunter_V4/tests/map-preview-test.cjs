/* Local isolated browser test. Requires Node and playwright; no production requests. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const assetDir = path.resolve(__dirname,'../reasy-adventure');
const server = http.createServer((req,res)=>{
  const files={'/map.js':['map.js','text/javascript'],'/map.css':['map.css','text/css'],'/map.webp':['map.webp','image/webp']};
  if(req.url==='/' || req.url==='/mobile'){
    res.writeHead(200,{'Content-Type':'text/html'});
    return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/map.css"><style>body{margin:0;background:#183a31}</style></head><body><div id="root"></div><script type="module">import {mountAdventureMap} from "/map.js"; window.mountAdventureMap=mountAdventureMap; window.actions=[]; window.role="admin"; window.flag=true; window.opts={authorize:async()=>({allowed:window.flag,role:window.role}),navigate:id=>window.actions.push(id),onExit:()=>window.actions.push("classic"),isAvailable:id=>id!=="escape-room"}; window.ready=true;</script></body></html>');
  }
  if(!files[req.url]) {res.writeHead(404);return res.end();}
  const [filename,type]=files[req.url];res.writeHead(200,{'Content-Type':type});fs.createReadStream(path.join(assetDir,filename==='map.webp'?filename:filename+'.txt')).pipe(res);
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const init=async(p)=>{await p.goto(url);await p.waitForFunction(()=>window.ready);};
  const mount=async(p)=>p.evaluate(async()=>window.handle=await window.mountAdventureMap(document.querySelector('#root'),window.opts));
  try{
    await init(page);
    for(const role of ['student','teacher','guest']){
      await page.evaluate(r=>window.role=r,role);
      assert.equal(await page.evaluate(async()=>{try{await mountAdventureMap(document.querySelector('#root'),opts);return false;}catch{return true;}}),true);
      assert.equal(await page.locator('.ra-root').count(),0);
    }
    await page.evaluate(()=>{role='admin';flag=false});
    assert.equal(await page.evaluate(async()=>{try{await mountAdventureMap(document.querySelector('#root'),opts);return false;}catch{return true;}}),true);
    await page.evaluate(()=>flag=true);
    await mount(page);
    assert.equal(await page.locator('.ra-building').count(),11);
    await page.locator('.ra-map-image').evaluate(img=>img.decode());
    const box=await page.locator('.ra-stage').boundingBox();
    const coords={
      'home':[13,76],'library':[21,43],'hunting-area':[19,18],'scanning-zone':[39,19],
      'decoding-lab':[61,18],'critical-strike':[86,18],'training-ground':[80,46],
      'escape-room':[87,77],'archive':[63,77],'battlefield':[51,43],'mastery-hub':[41,77]
    };
    for(const [id,[x,y]] of Object.entries(coords)){
      await page.mouse.move(box.x+box.width*x/100,box.y+box.height*y/100);
      assert.equal(await page.locator('.ra-building.ra-active').getAttribute('data-area'),id);
      assert.equal(await page.locator('.ra-tooltip').isVisible(),true);
      assert.equal(await page.locator('.ra-tooltip-title').innerText(),await page.locator('.ra-building.ra-active').getAttribute('aria-label'));
    }
    await page.mouse.move(box.x+box.width*.61,box.y+box.height*.18);
    await page.waitForTimeout(250);
    if(process.env.SCREENSHOT) await page.screenshot({path:process.env.SCREENSHOT});
    await page.mouse.click(box.x+box.width*.61,box.y+box.height*.18);
    await page.waitForFunction(()=>actions.includes('decoding-lab'));
    await page.mouse.click(box.x+box.width*.87,box.y+box.height*.77);
    assert.equal(await page.evaluate(()=>actions.includes('escape-room')),false);
    await page.locator('.ra-control').first().click();
    assert.equal(await page.locator('.ra-motion-off').count(),1);
    await page.locator('.ra-building[data-area="library"]').focus();
    assert.equal(await page.locator('.ra-tooltip-title').innerText(),'Library');
    await page.keyboard.press('Enter');await page.waitForFunction(()=>actions.includes('library'));
    await page.locator('.ra-building[data-area="home"]').focus();
    await page.keyboard.press('Escape');assert.equal(await page.locator('.ra-tooltip').isVisible(),false);
    await page.evaluate(()=>role='teacher');
    await page.locator('.ra-building[data-area="home"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>actions.includes('classic'));
    assert.equal(await page.locator('.ra-root').count(),0);
    const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    const m=await mobile.newPage();await init(m);await mount(m);
    assert.equal(await m.locator('.ra-motion-off').count(),1);
    const mb=await m.locator('.ra-stage').boundingBox();
    await m.touchscreen.tap(mb.x+mb.width*.19,mb.y+mb.height*.18);
    assert.equal(await m.locator('.ra-tooltip').isVisible(),true);
    assert.equal(await m.evaluate(()=>actions.length),0);
    await m.touchscreen.tap(mb.x+mb.width*.19,mb.y+mb.height*.18);
    await m.waitForFunction(()=>actions.includes('hunting-area'));
    await m.locator('.ra-exit').click();await m.waitForFunction(()=>actions.includes('classic'));
    assert.equal(await m.locator('.ra-root').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS: 11 polygons, hover, tooltip, click, keyboard, unavailable route, authorization adapter, feature flag, role change, touch, reduced motion and classic exit. Mock authorization only.');
    await mobile.close();
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});

