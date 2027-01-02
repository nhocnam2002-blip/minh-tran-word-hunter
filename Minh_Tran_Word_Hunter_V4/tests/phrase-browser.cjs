'use strict';

const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {randomUUID}=require('node:crypto');
const {create}=require('../shared/phrase-game.cjs');
const bank=require('../shared/phrase-bank.json');

(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(const width of [1360,375]){
      const page=await browser.newPage({viewport:{width,height:width===375?780:850},reducedMotion:'reduce'});
      page.setDefaultTimeout(4500);
      const errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
      let state;
      const svc=create({id:randomUUID,consumeBudget:async()=>{},fail:msg=>{throw Error(msg);},
        db:async(_,q,method='GET',body)=>{
          if(method!=='GET')state=structuredClone(body.data);
          return state?[{data:structuredClone(state)}]:[];
        }});
      const stars=require('./decoder-stars-fixture.cjs')(()=>state);
      await page.exposeFunction('testApi',(action,b,auth)=>{
        assert.ok(auth);
        if(action==='decoderStars')return stars(b);
        assert.equal(action,'decoderPhrase');
        return svc({sub:'test'},b);
      });
      await page.route('https://example.invalid/**',route=>{
        const file=new URL(route.request().url()).pathname;
        return /^\/mastermind-(files|portrait)\.webp$/.test(file)?
          route.fulfill({path:'public'+file,contentType:'image/webp'}):route.abort();
      });
      await page.setContent('<base href="https://example.invalid/"><main><h1>Decoding Lab</h1><div id="decoderApp"></div></main>');
      for(const file of ['style','reading','decoder-rooms','word-evidence','word-vault','word-escape','phrase'])await page.addStyleTag({path:'public/'+file+'.css'});
      for(const file of ['starred-review','word-lesson','word-evidence','word-family-lesson','word-vault','confused-lesson','word-escape','word-family','phrase-lesson','phrase','decoder-rooms'])await page.addScriptTag({path:'public/'+file+'.js'});
      const mount=async()=>{
        await page.evaluate(()=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp'),{api:window.testApi}));
        await page.locator('[data-lab=Phrase]').click();
      };
      const tap=s=>page.locator(s).click();
      const action=s=>tap('[data-np="'+s+'"]:visible');
      const pick=i=>tap('[data-pick="'+i+'"]');
      const visible=s=>page.locator(s).first().waitFor();
      const shot=async name=>{
        const fit=await page.evaluate(()=>{
          const el=document.querySelector('dialog[open]')||document.documentElement;
          return el.scrollWidth<=el.clientWidth+1;
        });
        assert.ok(fit,'horizontal overflow at '+width+' '+name);
        if(process.env.PHRASE_PREVIEW)await page.screenshot({path:process.env.PHRASE_PREVIEW+name+'-'+width+'.png',fullPage:!await page.locator('dialog[open]').count()});
      };
      await mount();
      assert.equal(await page.locator('.lab-title [aria-pressed=true]').innerText(),'Knowledge');
      await action('lesson');
      await tap('.np-lesson details:first-of-type summary');
      await tap('a[href="#b210"]');
      assert.equal(await page.locator('details[data-unit][open]').count(),2);
      await shot('lesson');
      await tap('.lab-title [data-lab=Game]');
      await visible('.np-games img');
      await page.locator('.np-games img').evaluate(el=>el.decode());
      assert.ok(await page.locator('[data-np=unmask]').isDisabled());
      await shot('games');
      await action('spot');
      await visible('dialog[open] .np-option');
      await shot('spot');
      await page.locator('[data-pick="0"]').press('Enter');
      await visible('.np-wrong');
      assert.ok(await page.locator('[data-pick="0"]').isDisabled());
      await page.keyboard.press('Escape');
      await mount();await tap('.lab-title [data-lab=Game]');await action('spot');
      await visible('.np-wrong');
      await pick(1);
      await action('reference');
      await visible('.np-reference h4');
      await action('reference');
      await tap('[data-lab-star="spot:0"]');
      await visible('[data-lab-star][aria-pressed=true]');
      await shot('answer');
      await action('next');await visible('.np-option');
      await action('close');await action('stars');
      await visible('.lab-saved');
      await action('back');
      const spot=bank.spot.flatMap(m=>m.cards);
      const longest=spot.findIndex(c=>c.options.length===Math.max(...spot.map(q=>q.options.length)));
      state.entries.spot.i=longest;state.entries.spot.best=longest;
      await action('spot');await visible('dialog[open] .np-option');
      assert.equal(await page.locator('[data-pick]').count(),20);
      await shot('long');
      await action('close');
      state.entries.spot.i=44;
      await action('spot');await pick(spot[44].correct);await tap('dialog[open] [data-np=unmask]');
      await visible('.np-board');await shot('unmask');
      await pick(0);
      await visible('.np-wrong');
      assert.equal(await page.locator('.np-hint p').innerText(),bank.unmask[0].cards[0].notes[0]);
      await pick(1);await visible('.np-feedback');
      assert.equal(await page.locator('.np-intro u').innerText(),'conditions');
      assert.equal(await page.locator('.np-feedback strong').last().innerText(),'điều kiện');
      await tap('[data-lab-star="unmask:0"]');
      await visible('[data-lab-star][aria-pressed=true]');
      await action('close');
      Object.assign(state.entries.unmask,{i:44,solved:false,missed:[],errors:4});
      await action('unmask');await visible('.np-option');
      await shot('last');
      await pick(0);await visible('.np-hint b');
      await pick(1);await visible('.np-end');await action('restart');
      await visible('.np-board');await action('close');
      Object.assign(state.entries.unmask,{i:44,solved:false,missed:[],errors:0});
      await action('unmask');await pick(2);await visible('.np-final');
      assert.equal(await page.locator('.np-name').textContent(),'JACKERMAN');
      await shot('final');
      await action('sentence');
      assert.equal(await page.locator('.lab-title h2').textContent(),'Sentence');

      // Play an uninterrupted run through the rendered cards as well as the
      // recovery and failure scenarios above. Wait for each server response.
      state=undefined;
      await mount();await tap('.lab-title [data-lab=Game]');await action('spot');
      await visible('.np-option');
      for(const game of ['spot','unmask']){
        const cards=bank[game].flatMap(m=>m.cards);
        if(game==='unmask'){
          await tap('dialog[open] [data-np=unmask]');await visible('.np-board');
        }
        await page.evaluate(async questions=>{
          const dialog=document.querySelector('dialog[open]');
          const press=async selector=>{
            const button=dialog.querySelector(selector);
            if(!button||button.disabled)throw Error('Question action unavailable: '+selector);
            button.click();
            const start=performance.now();
            while(dialog.getAttribute('aria-busy')==='true'){
              if(performance.now()-start>4000)throw Error('No response');
              await new Promise(resolve=>setTimeout(resolve,8));
            }
          };
          for(const [i,q] of questions.entries()){
            if(dialog.querySelector('.np-intro h2').textContent!==q.phrase)throw Error('Wrong order at '+i);
            await press('[data-pick="'+q.correct+'"]');
            if(!dialog.querySelector('.np-feedback')?.textContent.includes(q.reason))throw Error('Missing feedback at '+i);
            if(dialog.scrollWidth>dialog.clientWidth+1)throw Error('Overflow at '+i);
            if(i<44)await press('[data-np=next]');
          }
        },cards);
        assert.equal(state.entries[game].best,45);
      }
      await visible('.np-final');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Phrase browser passed',width);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
