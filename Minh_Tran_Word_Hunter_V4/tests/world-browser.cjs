// Run with Playwright and CHROMIUM_PATH from the application root. No real sessions.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin=process.env.REASY_UI_ORIGIN||'https://reasy.test';
const csp=fs.readFileSync('public/_headers','utf8').split('Content-Security-Policy: ')[1].trim();
const ids=require('../public/reasy-world/maps/island.json').buildings.map(b=>b.id);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
  try{
    for(const mode of ['desktop','mobile','fallback','admin']){
      const mobile=mode==='mobile',fallback=mode==='fallback';
      const p=await browser.newPage({hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:864}});
      p.setDefaultTimeout(12000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error'&&!fallback)errors.push(m.text().slice(0,260))});
      await p.route('**/*',r=>{
        const u=new URL(r.request().url()).pathname;
        if(u==='/')return r.fulfill({headers:{'Content-Security-Policy':csp},contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/api/adventure/map.css"><style>body{margin:0;font-family:system-ui}</style><div id="map" style="height:100vh"></div><script type="module" src="/start.js"></script>`});
        if(u==='/start.js')return r.fulfill({contentType:'text/javascript',body:`
          import {mountAdventureMap} from '/api/adventure/map.js';
          window.entered=[];
          window.handle=await mountAdventureMap(document.querySelector('#map'),{
            fullscreen:${mode!=='admin'},language:'vi',authorize:async()=>({allowed:true,granted:true,role:'${mode==='admin'?'admin':'student'}'}),
            navigate:id=>entered.push(id),onExit:()=>entered.push('classic')});
        `});
        if(u.startsWith('/api/adventure/')){
          const file=u.split('/').pop();
          return r.fulfill({path:'reasy-adventure/'+file+(file==='map.webp'?'':'.txt'),
            contentType:{'map.js':'text/javascript','map.css':'text/css','map.webp':'image/webp'}[file]});
        }
        if(fallback&&u.endsWith('island.bin'))return r.abort();
        if(origin!=='https://reasy.test')return r.continue();
        return r.fulfill({path:'public'+u})
      });
      await p.goto(origin);
      await p.waitForFunction(()=>window.handle&&!document.querySelector('.rw-loading'));
      if(fallback){
        assert.equal(await p.locator('.rw-canvas').count(),0);
        assert(await p.locator('.ra-map-image').isVisible());
        await p.locator('[data-area=library]').press('Enter');
        await p.waitForFunction(()=>entered.includes('library'));
      }else{
        if(errors.length)throw Error(errors.join('\n'));
        const view=p.locator('.rw-canvas');
        await view.waitFor();
        const rect=await view.boundingBox();
        assert(rect.height>400&&rect.width>350);
        assert.equal(await p.locator('.ra-building').count(),11);
        const list=p.locator('.rw-bar select').first();
        await p.evaluate(()=>handle.setMotion(false));
        if(mobile){
          await list.selectOption('scanning-zone');
          const tag=p.locator('[data-area=scanning-zone]');
          await tag.tap();
          assert.deepEqual(await p.evaluate(()=>entered),[]);
          await tag.tap();
          await p.waitForFunction(()=>entered[0]==='scanning-zone');
          assert(await p.evaluate(()=>document.querySelector('.ra-stage-frame').scrollWidth<=innerWidth));
        }else if(mode==='desktop'){
          for(const id of ids){
            await list.selectOption(id);
            const tag=p.locator('[data-area="'+id+'"]');
            await tag.waitFor();
            await tag.press('Enter');
            await p.waitForFunction(id=>entered.includes(id),id);
          }
          assert.deepEqual(await p.evaluate(()=>entered),ids);
          await list.selectOption('scanning-zone');
          await p.waitForTimeout(120);
          await p.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
          await p.waitForFunction(()=>entered.length===12);
          assert.equal(await p.evaluate(()=>entered.at(-1)),'scanning-zone');
          await p.mouse.move(130,430);await p.mouse.down();await p.mouse.move(271,520);await p.mouse.up();
          await p.mouse.wheel(0,-110);
          assert.equal(await p.evaluate(()=>entered.length),12);
          await p.locator('.rw-bar select').last().selectOption('high');
          await p.locator('.rw-bar select').last().selectOption('low');
          await p.locator('.ra-toolbar .ra-control').first().click();
          await p.locator('.ra-guide-actions button').last().click();
          assert.equal(await p.locator('.ra-stage').getAttribute('data-tour'),'library');
          await p.locator('.ra-guide-top button').click();
          await p.locator('.rw-bar select').last().selectOption('medium');
        }
        const frames=await p.evaluate(async()=>{
          const proto=WebGL2RenderingContext.prototype,render=proto.clear,seen=new Set();
          let frame=0;
          proto.clear=function(...args){seen.add(frame);return render.apply(this,args)};
          handle.setMotion(true);
          await new Promise(resolve=>setTimeout(resolve,400));
          seen.clear();
          const t=performance.now();
          while(performance.now()-t<2500){await new Promise(requestAnimationFrame);frame++}
          proto.clear=render;
          return Math.round(seen.size*1000/(performance.now()-t));
        });
        console.log(mode,rect.width,rect.height,frames,'rendered frames/sec');
      }
      await p.locator('.ra-exit').first().click();
      assert.equal(await p.locator('.ra-root').count(),0);
      assert.equal(await p.evaluate(()=>entered.at(-1)),'classic');
      assert.deepEqual(errors,[]);
      await p.close();
      console.log('PASS',mode)
    }
  }finally{await browser.close()}
})();
