const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(const width of [1200,375]){
      const page=await browser.newPage({viewport:{width,height:730}});
      page.setDefaultTimeout(4500);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let saved,latest;
      const service=require('../shared/word-evidence.cjs')({
        id:require('node:crypto').randomUUID,consumeBudget:async()=>{},now:()=>123,
        fail:m=>{throw Error(m);},
        db:async(_,q,method='GET',body)=>{
          if(method!=='GET')saved=structuredClone(body.data);
          return saved?[{data:structuredClone(saved)}]:[];
        }
      });
      const stars=require('./decoder-stars-fixture.cjs')(()=>saved);
      await page.exposeFunction('wcApi',async(action,b,auth)=>{
        if(action==='decoderStars')return stars(b);
        assert.equal(action,'decoderEvidence');
        assert.equal(auth,true);
        latest=await service({sub:'test'},b);
        return latest;
      });
      await page.route('https://example.invalid/undercover-agent.webp',route=>route.fulfill({path:'public/undercover-agent.webp',contentType:'image/webp'}));
      await page.setContent('<base href="https://example.invalid/"><main><h1>Decoding Lab</h1><div id="decoderApp"></div></main>');
      await page.addScriptTag({path:'public/starred-review.js'});
      for(const file of ['style','reading','decoder-rooms','word-evidence','word-vault','word-escape'])await page.addStyleTag({path:'public/'+file+'.css'});
      for(const file of ['word-lesson','word-evidence','word-family-lesson','word-vault','confused-lesson','word-escape','word-family','decoder-rooms'])await page.addScriptTag({path:'public/'+file+'.js'});
      const open=()=>page.evaluate(()=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp'),{api:window.wcApi}));
      const click=name=>page.getByRole('button',{name,exact:true}).click();
      const cards=page.locator('.lab-card');
      await open();
      assert.deepEqual(await cards.locator('span:nth-child(2)').allTextContents(),['Word','Phrase','Sentence','Paragraph','Article']);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+width+'.png'});
      await click('Word');
      const active=page.locator('.lab-heading [aria-pressed=true]');
      assert.equal(await active.innerText(),'Knowledge');
      assert.equal(await cards.count(),0);
      for(const name of ['Game','Knowledge','Game']){
        await click(name);
        assert.equal(await active.innerText(),name);
        assert.equal(await page.locator('h2').innerText(),'Word');
        assert.equal(await page.locator('.lab-body [data-section]').getAttribute('data-section'),name);
      }
      await click('← Learning Room');
      await click('Word');
      assert.equal(await active.innerText(),'Knowledge');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await page.locator('.wc-topic').count(),0);
      await page.locator('[data-word-open=classification]').click();
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'word-'+width+'.png'});

      assert.equal(await page.locator('.wc-topic').count(),9);
      await click('Game');
      await page.locator('.wf-choices img[alt="Undercover Agent"]').waitFor();
      await page.locator('.wf-choices img').evaluate(el=>el.decode());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'catalog-'+width+'.png',fullPage:true});
      await page.locator('[data-word-open=classification]').click();
      await page.locator('.wc-mission').first().waitFor().catch(async e=>{throw Error([e.message,errors,await page.locator('.wc-library').innerText()].join(' '));});
      assert.equal(await page.locator('.wc-mission').count(),5);
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'game-'+width+'.png'});
      await page.locator('.wc-brief button').click();
      await page.locator('.wc-file').waitFor();
      assert.equal(await page.locator('[data-bin]:disabled').count(),5);
      assert.deepEqual(await page.locator('.wc-dialog').evaluate(el=>[el.offsetWidth,el.offsetHeight,document.fullscreenElement]),[width,730,null]);
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'play-'+width+'.png'});
      const file=page.locator('.wc-file');
      const bin=()=>page.locator('[data-bin="'+require('../shared/word-evidence.json')[latest.play.card.key].answer+'"]');
      if(width>500)await file.dragTo(bin());
      else {await file.click();await bin().click();}
      await page.locator('.wc-feedback').waitFor();
      const layout=await page.locator('.wc-feedback').evaluate(el=>{
        const next=el.querySelector('[data-wc=continue]').getBoundingClientRect();
        return {size:parseFloat(getComputedStyle(el.querySelector('p')).fontSize),
          midpoint:next.x+next.width/2,source:el.textContent.includes('Orange 20')};
      });
      assert.ok(layout.size>=18);
      assert.equal(layout.source,false);
      assert.ok(Math.abs(layout.midpoint-width/2)<10);
      await page.locator('[data-lab-star]').click();
      await page.locator('[data-lab-star][aria-pressed=true]').waitFor();
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'feedback-'+width+'.png'});
      assert.equal(latest.play.secured,1);
      await click('← Missions');
      await open();
      await click('Word');
      await click('Game');
      await page.locator('[data-word-open=stars]').click();
      await page.locator('.lab-saved summary').click();
      assert.ok((await page.locator('.lab-saved').innerText()).includes(latest.play.feedback.card.why));
      await page.locator('[data-word-back]').click();
      await page.locator('[data-word-open=classification]').click();
      await page.locator('.wc-brief button').click();
      await page.locator('[data-lab-star][aria-pressed=true]').click();
      await page.locator('[data-lab-star][aria-pressed=false]').waitFor();
      await click('Thẻ tiếp theo');
      await file.waitFor();
      assert.equal(latest.play.secured,1);
      for(let i=1;i<20;i++){
        await file.click();
        await bin().click();
        if(i<19)await click('Thẻ tiếp theo');
      }
      await page.locator('.wc-report').waitFor();
      assert.equal(latest.report.rank,'S');
      await click('← Missions');
      assert.equal(await page.locator('.wc-done').count(),1);
      await open();
      await click('Word');
      await click('Game');
      await page.locator('[data-word-open=classification]').click();
      await page.locator('.wc-brief button').click();
      await file.waitFor();
      assert.equal(latest.mission,2);
      assert.equal(await page.locator('[data-bin]:enabled').count(),9);
      // Freeze the local clock to test holding vs moving through each guard phase.
      await page.evaluate(()=>{window.guardTime=performance.now();performance.now=()=>window.guardTime;});
      const advance=async(ms,name)=>{
        await page.evaluate(ms=>{window.guardTime+=ms;},ms);
        await page.locator('.wc-office[data-phase="'+name+'"]').waitFor();
      };
      await advance(7900,'Warning');
      await file.click();
      await bin().click();
      assert.equal(latest.play.secured,0);
      await advance(1800,'Watching');
      if(process.env.LAB_PREVIEW){
        await page.waitForTimeout(500);
        await page.screenshot({path:process.env.LAB_PREVIEW+'guard-'+width+'.png'});
      }
      assert.equal(latest.play.caught,0);
      await bin().click();
      await page.locator('.wc-feedback').waitFor();
      assert.equal(latest.play.caught,1);
      assert.equal(latest.play.wrong,0);
      await click('Thử lại');
      await file.waitFor();
      await file.click();
      await bin().click();
      await page.locator('.wc-feedback').waitFor();
      assert.equal(latest.play.xp,10);
      await page.evaluate(()=>{delete performance.now;});

      await click('Thẻ tiếp theo');
      let pairs=0;
      for(let mission=2;mission<=5;mission++){
        for(let i=mission===2?1:0;i<20;i++){
          await file.waitFor();
          assert.equal(latest.mission,mission);
          assert.equal(latest.play.secured,i);
          if(mission>=3 && i===0){
            await file.click();
            await page.locator('[data-bin="Interjection"]').click();
            await page.locator('.wc-feedback').waitFor();
            assert.match(await page.locator('.wc-feedback').innerText(),/Gợi ý/);
            assert.ok(!latest.play.feedback.card);
            await click('Thử lại');
          }
          await file.click();
          await bin().click();
          await page.locator(i===19?'.wc-report':'.wc-feedback').waitFor();
          if(await page.locator('.wc-pair').count())pairs++;
          if(i!==19)await click('Thẻ tiếp theo');
        }
        assert.equal(latest.report.xp,mission===2?200:190);
        if(mission>=3){
          await click('Review Mistakes');
          assert.equal(await page.locator('.wc-report article').count(),1);
        }
        if(mission!==5)await click('Mission 0'+(mission+1)+' →');
      }
      assert.equal(pairs,6);
      await click('← Missions');
      assert.equal(await page.locator('.wc-done').count(),5);
      assert.deepEqual(errors,[]);
      await click('← Learning Room');
      await click('Article');
      await click('Practice Room');
      assert.equal(await cards.count(),0);
      await click('Learning Room');
      assert.equal(await cards.count(),5);
      await click('Practice Room');
      await open();
      assert.equal(await page.locator('[aria-pressed=true]').innerText(),'Learning Room');
      assert.equal(await cards.count(),5);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
