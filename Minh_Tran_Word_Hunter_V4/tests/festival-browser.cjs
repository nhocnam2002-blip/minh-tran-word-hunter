// Render real 3D frames with a simulated server clock. Never send live commands.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const fs = require('node:fs');
const origin = 'https://reasy.test';
const csp = fs.readFileSync('public/_headers','utf8').split('Content-Security-Policy: ')[1].trim();

(async () => {
  const {change} = await import('../festival.mjs');
  const {initial} = await import('../public/reasy-world/program.mjs');
  const browser = await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')(),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const errors = [];
    for (const mobile of [false, true]) {
      const page = await browser.newPage({
        viewport:mobile ? {width:390,height:844} : {width:960,height:640},
        timezoneId:mobile ? 'America/Los_Angeles' : 'Asia/Ho_Chi_Minh',
        reducedMotion:mobile ? 'reduce' : 'no-preference', hasTouch:mobile
      });
      page.on('pageerror',e=>errors.push(e.message));
      const target = Date.now()+60000;
      let now = target-60000;
      let state = change(initial(), {type:'set',revision:0,patch:{target,year:'2027'}},target-60000);
      let send, crossingBoundary = false;
      await page.exposeFunction('testAdmin',async (action,payload)=>{
        if (action==='festivalControl') {
          await new Promise(resolve=>setTimeout(resolve,100));
          state = change(state,payload.command,now);
          send();
        }
        return {now,state};
      });
      await page.routeWebSocket('**/api/festival',socket=>{
        send = () => socket.send(JSON.stringify({now,state}));
        socket.onMessage(()=>{ if (!crossingBoundary) send(); });
      });
      await page.route('**/*',route=>{
        const path = new URL(route.request().url()).pathname;
        if (path==='/') return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':csp},
          body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/api/adventure/map.css"><body style="margin:0"><div id="map" style="height:100vh"></div>'});
        if (path.endsWith('/map.webp')) return route.fulfill({path:'reasy-adventure/map.webp'});
        if (path.startsWith('/api/adventure/')) return route.fulfill({
          path:'reasy-adventure/'+path.split('/').pop()+'.txt',
          contentType:path.endsWith('.js')?'text/javascript':'text/css'
        });
        return route.fulfill({path:'public'+path});
      });
      await page.goto(origin);
      await page.evaluate(async () => {
        // Count the actual spark-trail draws, not the countdown or the stars.
        const gl = WebGL2RenderingContext.prototype, draw = gl.drawElementsInstanced;
        // Observe the value actually sent to the water shader on the 3D map.
        const locations = new WeakSet(), lookup = gl.getUniformLocation, scalar = gl.uniform1f;
        gl.getUniformLocation = function(program, name) {
          const location = lookup.call(this, program, name);
          if (name === 'night' && location) locations.add(location);
          return location;
        };
        gl.uniform1f = function(location, value) {
          if (locations.has(location)) window.waterNight = value;
          return scalar.call(this, location, value);
        };
        window.trails = 0;
        gl.drawElementsInstanced = function(mode,count,type,offset,instances) {
          if (count===22*6 && instances>0 && this.getAttribLocation(this.getParameter(this.CURRENT_PROGRAM),'originAge')>=0)
            window.trails++;
          return draw.apply(this,arguments);
        };
        const {mountAdventureMap} = await import('/api/adventure/map.js');
        window.mapHandle = await mountAdventureMap(document.querySelector('#map'),{
          fullscreen:true,language:'vi',authorize:async()=>({allowed:true,role:'student',granted:true}),
          navigate(){},onExit(){},festivalApi:async()=>{throw Error('Expected WebSocket sync');}
        });
      });
      const title = page.locator('.ra-stage .festival-title');
      await page.waitForFunction(()=>/^\d+$/.test(document.querySelector('.festival-title')?.textContent));
      if (!mobile) await page.getByText('Tạm dừng hiệu ứng',{exact:true}).evaluate(button=>button.click());
      await page.locator('.ra-motion-off').waitFor();
      assert.equal(await page.evaluate(()=>window.trails),0,'no early launch');
      now = target-1200;
      send();
      await page.getByText('HAPPY NEW YEAR! 2027',{exact:true}).waitFor();
      await page.waitForFunction(()=>window.trails>0,null,{timeout:6000});
      assert.equal(await page.locator('.ra-motion-off').count(),1,'map remains still');
      assert.equal(await page.locator('.festival-panel h4').count(),0,'no admin controls');
      now = target+2000;
      state = change(state,{type:'pause',revision:1},now);
      send();
      await page.waitForFunction(()=>document.querySelector('.festival-panel small').textContent.includes('Paused'));
      const paused = await page.evaluate(()=>window.trails);
      await page.waitForTimeout(750);
      assert.equal(await page.evaluate(()=>window.trails),paused,'no shells during admin pause');
      state = change(state,{type:'resume',revision:2},now);
      send();
      await page.waitForFunction(n=>window.trails>n,paused);
      const resume = page.getByRole('button',{name:'Bật hiệu ứng',exact:true});
      assert.ok(await resume.isEnabled());
      if (mobile) await resume.tap();
      else await resume.click();
      assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),mobile);
      await page.locator('.ra-motion-off').waitFor({state:'detached'});
      const before = await page.evaluate(()=>window.trails);
      await page.waitForFunction(n=>window.trails>n+2,before);
      state = change(state,{type:'reset',revision:3},now);
      send();
      await title.waitFor({state:'hidden'});
      const stopped = await page.evaluate(()=>window.trails);
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(()=>window.trails),stopped,'no shells after admin reset');
      assert.equal(await page.locator('.festival-composer').count(),0);
      // A still map must wake at both boundaries without another server message.
      await page.evaluate(()=>window.mapHandle.setMotion(false));
      for (const [time, beforeSky, afterSky] of [
        ['2027-01-02T19:40:00+07:00', 0, 1], ['2027-01-03T06:00:00+07:00', 1, 0]
      ]) {
        // Allow a software renderer to finish the initial frame before arming the
        // short transition. No periodic clock sync can redraw the map for us.
        now = Date.parse(time) - 60000;
        send();
        await page.waitForFunction(n=>window.waterNight===n,beforeSky,{timeout:15000});
        crossingBoundary = true;
        now = Date.parse(time) - 1200;
        send();
        await page.waitForFunction(n=>window.waterNight===n,afterSky,{timeout:12000});
        crossingBoundary = false;
        if (process.env.SKY_PREVIEW && !mobile) await page.screenshot({path:process.env.SKY_PREVIEW+afterSky+'.png'});
        assert.equal(await page.evaluate(()=>window.trails),stopped);
      }
      now += 3000;
      // Exercise a second, independent Admin control panel against the same
      // simulated event. Keep its render loop idle while the student watches.
      await page.evaluate(async()=>{
        const {festival} = await import('/reasy-world/festival.js?v=vn-sky-1');
        const stage = document.body.appendChild(document.createElement('div'));
        const life = new AbortController();
        window.adminLife = life;
        window.WebSocket = class { constructor(){throw Error('Admin HTTP only');} };
        festival({ctx:{admin:true,motion:()=>true,festivalApi:window.testAdmin},stage,
          life:life.signal,invalidate(){},tool(name,icon,fn){
            const button = stage.appendChild(document.createElement('button'));
            button.textContent = name;
            button.onclick = fn;
            return button;
          }});
        stage.querySelector('.festival-panel').hidden = false;
      });
      const editor = page.getByLabel('Lời chúc trực tiếp');
      const banner = page.locator('.ra-stage .festival-greeting');
      await editor.fill('Xin chào!');
      await page.waitForFunction(()=>document.querySelector('.ra-stage .festival-greeting').textContent==='Xin chào!');
      await editor.fill('Chúc');
      await editor.fill('Chúc mừng năm mới <b>Reasy</b> 🎉');
      await page.waitForFunction(()=>document.querySelector('.ra-stage .festival-greeting').textContent.endsWith('🎉'));
      assert.equal(await banner.textContent(),'Chúc mừng năm mới <b>Reasy</b> 🎉');
      assert.equal(await banner.locator('b').count(),0);
      assert.equal(await page.evaluate(()=>window.trails),stopped);
      await page.getByRole('button',{name:'Start 60s'}).evaluate(button=>button.click());
      await title.waitFor();
      const scheduled = state.settings.target;
      const box = await title.boundingBox();
      assert.ok((await banner.boundingBox()).y >= box.y + box.height);
      await editor.fill('');
      await banner.waitFor({state:'hidden'});
      assert.equal(state.settings.target,scheduled);
      await page.evaluate(()=>window.adminLife.abort());
      await page.evaluate(()=>window.mapHandle.dispose());
      await page.close();
      assert.deepEqual(errors,[]);
      console.log('PASS Vietnam day/night transitions, automatic 3D fireworks, admin pause, resume, reset and live greetings',mobile?'mobile reduced motion':'desktop paused');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
