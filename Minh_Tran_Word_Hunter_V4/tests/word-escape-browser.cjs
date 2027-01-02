'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {randomUUID}=require('node:crypto');
const bank=require('../shared/word-escape.json');
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(const width of [1360,375]){
      const height=width===375?760:820;
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      page.setDefaultTimeout(5500);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let state,latest;
      const svc=require('../shared/word-escape.cjs')({
        id:randomUUID,consumeBudget:async()=>{},fail:msg=>{throw Error(msg);},
        db:async(_,q,method='GET',body)=>{
          if(method!=='GET')state=structuredClone(body.data);
          return state?[{data:structuredClone(state)}]:[];
        }
      });
      const stars=require('./decoder-stars-fixture.cjs')(()=>state);
      await page.exposeFunction('testApi',async(action,b,auth)=>{
        if(action==='decoderStars')return stars(b);
        assert.equal(action,'decoderEscape');
        assert.ok(auth);
        latest=await svc({sub:'test'},b);return latest;
      });
      await page.setContent('<main><h1>Decoding Lab</h1><div id="decoderApp"></div></main>');
      for(const file of ['style','reading','decoder-rooms','word-evidence','word-vault','word-escape'])await page.addStyleTag({path:'public/'+file+'.css'});
      for(const file of ['word-lesson','word-evidence','word-family-lesson','word-vault','confused-lesson','word-escape','word-family','decoder-rooms'])await page.addScriptTag({path:'public/'+file+'.js'});
      const tap=s=>page.locator(s).first().click();
      const act=async s=>tap(((await page.locator('dialog[open]').count())?'dialog[open] ':'')+'[data-ex="'+s+'"]');
      const wait=s=>page.locator(s).first().waitFor();
      const snap=async label=>{if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'escape-'+label+'-'+width+'.png'});};
      const side=()=>{
        const q=latest.review||latest.play,c=bank[latest.mission][q.i];
        return q.options.indexOf(c.options[c.correct]);
      };
      await page.evaluate(()=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp'),{api:window.testApi}));
      await tap('[data-lab=Word]');
      await tap('[data-word-open=confused]');
      assert.equal(await page.locator('.wc-hero h3').innerText(),'Commonly Confused Words');
      assert.equal(await page.locator('.wf-bank h3').innerText(),'50 Commonly Confused Word Pairs');
      await snap('lesson');
      assert.equal(await page.locator('[data-pair]').count(),50);
      await act('bank');
      await page.locator('.wf-tools input').fill('CW11');
      assert.equal(await page.locator('[data-pair]').count(),1);
      await tap('[data-pair] summary');
      await snap('pair');
      await act('clues');
      await tap('.ex-clues .wc-topic summary');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await tap('[data-lab=Game]');
      await tap('[data-word-open=confused]');
      await wait('[data-ex=start-01]');
      await snap('library');
      await act('start-01');
      await wait('[data-side]');
      await snap('doors');
      assert.equal(await page.locator('.ex-signal p').evaluate(el=>getComputedStyle(el).color),'rgb(248, 251, 255)');
      assert.deepEqual(await page.locator('dialog').evaluate(d=>[d.offsetWidth,d.offsetHeight,document.fullscreenElement]),[width,height,null]);
      assert.equal(await page.locator('.ex-translation').count(),0);
      await act('replay');await act('sound');
      await page.keyboard.press(side()?'a':'d');
      await wait('.ex-bad');
      await tap('[data-lab-star]');
      await wait('[data-lab-star][aria-pressed=true]');
      await snap('captured');
      await act('review-0');
      await wait('.ex-evidence input');
      await page.locator('.ex-evidence input').fill('a turning point');
      await tap('[data-side="'+side()+'"]');
      await wait('[data-lab-star][aria-pressed=true]');
      await act('back');
      await act('start-01');
      const end=width===375?'05B':'05';
      for(const m of ['01','02','03','04',end]){
        if(m!=='01')await act('start-'+m);
        for(let i=0;i<10;i++){
          await wait('.ex-doors');
          assert.equal(latest.mission,m);
          assert.equal(latest.play.i,i);
          if(i===0&&m===end)await snap('final');
          if(i===1&&m==='01'){
            await page.keyboard.press('Escape');await wait('.wc-library [data-ex=start-01]');
            await act('start-01');await wait('.ex-doors');assert.equal(latest.play.i,1);
          }
          assert.ok(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
          if(width===375)await tap('[data-side="'+side()+'"]');
          else await page.keyboard.press(side()?'d':'a');
          await wait('.ex-ok');
          if(i===0&&m===end){
            await tap('[data-lab-star]');
            await wait('[data-lab-star][aria-pressed=true]');
          }
          if(i<9)await act('continue');
        }
        await wait('.ex-stats');
      }
      await act('ending');
      await snap('ending');
      await act('phrase');await tap('[data-ex=driver]');
      await wait('[aria-label=Phrase] [role=status]');
      assert.match(await page.locator('[aria-label=Phrase] [role=status]').innerText(),/✓ Driver/);
      assert.deepEqual(errors,[]);
      console.log('PASS Commonly Confused Words and The Escape',width,end);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
