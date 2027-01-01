const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(const width of [1200,375]){
      const page=await browser.newPage({viewport:{width,height:730}});
      page.setDefaultTimeout(3000);
      await page.setContent('<main><h1>Decoding Lab</h1><div id="decoderApp"></div></main>');
      for(const file of ['style','reading','decoder-rooms'])await page.addStyleTag({path:'public/'+file+'.css'});
      await page.addScriptTag({path:'public/decoder-rooms.js'});
      const open=()=>page.evaluate(()=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp')));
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
      if(process.env.LAB_PREVIEW)await page.screenshot({path:process.env.LAB_PREVIEW+'word-'+width+'.png'});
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
