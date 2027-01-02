'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {randomUUID}=require('node:crypto');
const create=require('../shared/word-vault.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(const width of [1360,375]){
      const height=width===375?760:820;
      const page=await browser.newPage({viewport:{width,height}});
      page.setDefaultTimeout(8500);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let state,last,time=1000;
      const svc=create({
        id:randomUUID,now:()=>time,consumeBudget:async()=>{},fail:msg=>{throw Error(msg);},
        db:async(_,q,method='GET',body)=>{
          if(method!=='GET')state=structuredClone(body.data);
          return state?[{data:structuredClone(state)}]:[];
        }
      });
      const stars=require('./decoder-stars-fixture.cjs')(()=>state);
      await page.exposeFunction('vaultApi',async(action,b,auth)=>{
        if(action==='decoderStars')return stars(b);
        assert.equal(action,'decoderVault');
        assert.ok(auth);
        last=await svc({sub:'test'},b);
        return last;
      });
      await page.setContent('<main><h1>Decoding Lab</h1><div id="decoderApp"></div></main>');
      for(const file of ['style','reading','decoder-rooms','word-evidence','word-vault','word-escape'])await page.addStyleTag({path:'public/'+file+'.css'});
      for(const file of ['word-lesson','word-evidence','word-family-lesson','word-vault','confused-lesson','word-escape','word-family','decoder-rooms'])await page.addScriptTag({path:'public/'+file+'.js'});
      const open=()=>page.evaluate(()=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp'),{api:window.vaultApi}));
      const tap=selector=>page.locator(selector).first().click();
      const snap=async label=>{if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'vault-'+label+'-'+width+'.png'});};
      const enter=async()=>{
        await open();await tap('[data-lab=Word]');await tap('[data-lab=Game]');
        await tap('[data-word-open=family]');await page.locator('.wf-intro button').waitFor();
      };
      const flip=i=>tap('[data-flip="'+i+'"]');
      const wait=selector=>page.locator(selector).first().waitFor();
      await open();await tap('[data-lab=Word]');
      await snap('catalog');
      await tap('[data-word-open=database]');
      await wait('.wf-entry');
      assert.equal(await page.locator('.wf-count b').innerText(),'300 hồ sơ');
      await page.locator('.wf-tools select').selectOption('new');
      assert.equal(await page.locator('.wf-count b').innerText(),'100 hồ sơ');
      await tap('[data-entry="201"] summary');
      await snap('bank');
      await page.locator('.wf-tools input').fill('300');
      assert.equal(await page.locator('.wf-entry').count(),1);
      await tap('[data-entry="300"] summary');
      await tap('[data-entry="300"] [data-mark=known]');
      await wait('[data-mark=known][aria-pressed=true]');
      await tap('[data-word-back]');
      await tap('[data-word-open=family]');
      await wait('.wf-entry');
      await snap('lesson');
      await page.locator('.wf-bank').evaluate(el=>el.previousElementSibling.scrollIntoView({block:'end'}));
      await snap('topics');
      assert.ok(await page.locator('.wc-copy p').first().evaluate(p=>parseFloat(getComputedStyle(p).fontSize)>=16&&p.offsetWidth>p.parentNode.clientWidth-50));
      assert.equal(await page.locator('details.wc-unit>summary').evaluateAll(items=>new Set(items.map(item=>getComputedStyle(item).backgroundColor)).size),9);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('.wf-tools input').fill('unsuccessfully');
      await tap('.wf-entry summary');await wait('[data-entry="012"][open]');
      await tap('[data-entry="012"] [data-mark=saved]');
      await wait('[data-mark=saved][aria-pressed=true]');
      await tap('[data-mark=known]');
      await wait('[data-mark=known][aria-pressed=true]');
      await tap('[data-saved]');
      assert.equal(await page.locator('.wf-entry').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await tap('[data-word-back]');
      assert.equal(await page.locator('.wf-bank').count(),0);
      await tap('[data-lab=Game]');await snap('games');
      await tap('[data-word-open=family]');await wait('.wf-intro button');
      await snap('library');
      await tap('.wf-intro button');
      await wait('[data-flip]');
      await snap('board');
      assert.deepEqual(await page.locator('.wc-dialog').evaluate(el=>[el.offsetWidth,el.offsetHeight,el.scrollWidth,el.scrollHeight,document.fullscreenElement]),[width,height,width,height,null]);
      assert.equal(await page.locator('[data-flip]').count(),20);
      assert.equal(await page.locator('[role=timer]').textContent(),'05:00');
      const deck=state.entries[1].run.deck;
      await flip(0);
      await wait('.up');
      time+=1000;
      await flip(deck.findIndex(c=>c.id!==deck[0].id));
      await wait('.miss');
      assert.ok((await page.locator('.wv-message').textContent()).includes(last.miss.at(-1).word));
      await snap('miss');
      assert.equal(await page.locator('.miss').count(),2);
      await wait('.wv-stage:not([inert])');
      for(const [i,id] of [...new Set(deck.map(c=>c.id))].entries()){
        const pair=deck.flatMap((c,j)=>c.id===id?[j]:[]);
        await flip(pair[0]);await flip(pair[1]);
        await wait('.wv-sheet');
        if(i===0){
          await tap('.wv-sheet [data-lab-star]');
          await wait('.wv-sheet [data-lab-star][aria-pressed=true]');
          await snap('match');
          await page.keyboard.press('Escape');
          await enter();await tap('.wf-intro button');
          await wait('.wv-sheet');
          assert.equal(last.play.paused,id);
          await wait('.wv-sheet [data-lab-star][aria-pressed=true]');
          assert.equal(last.play.remaining,299000);
        }
        await tap('[data-vault=next]');
      }
      await wait('.wv-report');
      await snap('report');
      await tap('[data-vault=saveall]');await wait('[data-vault=saveall]:disabled');
      await tap('.wv-report [data-vault=start-2]');await wait('[data-flip]');
      await flip(4);await wait('.up');
      time+=241000;
      await tap('.wc-top [data-vault=exit]');
      await enter();await tap('.wf-intro button');await wait('.wv-red');
      await snap('alert');
      time+=60000;
      await flip(0);
      await wait('.wv-burn');await wait('.wv-report');
      assert.equal(last.report.won,false);
      await tap('.wc-top [data-vault=exit]');
      assert.equal(await page.locator('.wc-done').count(),1);
      if(width===375){
        await tap('.wc-brief button');
        for(let mission=2;mission<=5;mission++){
          await wait('[data-flip]');
          const shuffled=state.entries[mission].run.deck;
          const longest=shuffled.reduce((a,b)=>a.word.length>b.word.length?a:b);
          for(const id of new Set(shuffled.map(c=>c.id))){
            const indexes=shuffled.flatMap((c,i)=>c.id===id?[i]:[]);
            // Always exercise the long word both as a match and as a readable caption.
            indexes.sort((a,b)=>Number(shuffled[a]===longest)-Number(shuffled[b]===longest));
            for(const i of indexes){
              await flip(i);
              if(shuffled[i]===longest){
                await wait('[data-flip="'+i+'"].up');
                assert.match(await page.locator('.wv-message').innerText(),new RegExp(longest.word+'.*Đã mở chốt'));
                assert.ok(await page.locator('[data-flip="'+i+'"] .wv-front').evaluate(el=>el.scrollWidth<=el.clientWidth));
                if(longest.word.length>9)assert.ok(await page.locator('[data-flip="'+i+'"] .wv-front wbr').count());
                await snap('long');
              }
            }
            await wait('.wv-sheet');
            if(id===longest.id){
              await wait('[data-say="'+longest.word+'"]');
              assert.ok(await page.locator('.wf-record .wf-form').count()>=indexes.length);
            }
            await tap('[data-vault=next]');
          }
          await wait('.wv-won');
          if(mission===5)await snap('usb');
          await wait('.wv-report');
          if(mission<5)await tap('.wv-report [data-vault=start-'+(mission+1)+']');
        }
        assert.match(await page.locator('.wv-report').innerText(),/Đã lấy được USB/);
        await tap('.wc-top [data-vault=exit]');
        assert.equal(await page.locator('.wc-done').count(),5);
      }
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS Word Family '+width+'px, matching, saved list, pause, resume, locks and timeout');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
