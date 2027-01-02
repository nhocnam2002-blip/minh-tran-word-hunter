'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fixture=require('./knowledge-fixture.cjs');
const files=require('../public/knowledge-books.json').books;
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    for(const width of [1360,375]){
      const {run}=fixture();
      const page=await browser.newPage({viewport:{width,height:width===375?790:880}});
      const errors=[];
      page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
      page.on('dialog',d=>d.accept());
      page.setDefaultTimeout(4500);
      const admin={role:'admin',sub:'editor'},demo={role:'student',sub:'demo',demoStudent:true};
      let user=admin;
      await page.exposeFunction('testApi',(action,b,auth)=>{
        if(action==='decoderVault')return {marks:{}};
        assert.equal(action,'knowledgeEdits');assert.ok(auth);
        return run(b,user);
      });
      const allowed=new Set(['knowledge-books.json',...files.map(b=>b.file)]);
      await page.route('https://example.invalid/**',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        return allowed.has(file)?route.fulfill({path:'public/'+file,contentType:'application/json'}):route.abort();
      });
      await page.setContent('<base href="https://example.invalid/"><main><div id="decoderApp"></div><div id="books"></div></main>');
      for(const file of ['style','reading','decoder-rooms','word-evidence','word-vault','word-escape','phrase','knowledge-editor'])await page.addStyleTag({path:'public/'+file+'.css'});
      for(const file of ['core/utils','knowledge-format','knowledge-editor','knowledge-library','controllers/archive-actions',
        'word-lesson','word-evidence','word-family-lesson','word-vault','confused-lesson','word-escape','word-family','phrase-lesson','phrase','decoder-rooms'])await page.addScriptTag({path:'public/'+file+'.js'});
      const tap=s=>page.locator(s).first().click();
      const change=async(key,title)=>{
        await tap('[data-ke-edit="'+key+'"]');
        await page.fill('#ke-title',title);
      };
      const shot=async name=>{
        const fit=await page.evaluate(()=>{
          const d=document.querySelector('.ke-dialog');
          return d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().bottom<=innerHeight+1;
        });
        assert.ok(fit,'dialog overflow at '+width+' '+name);
        if(process.env.KNOWLEDGE_PREVIEW)await page.screenshot({path:process.env.KNOWLEDGE_PREVIEW+name+'-'+width+'.png'});
      };
      const save=async()=>{
        await tap('[data-ke=save]');
        try{await page.waitForSelector('dialog.ke-dialog',{state:'detached'});}
        catch(error){throw Error(error.message+' '+await page.locator('.ke-dialog footer').innerText());}
      };
      const mount=async(account,folder='Word')=>{
        user=account;
        await page.evaluate(user=>window.WhDecoderRooms.mount(document.querySelector('#decoderApp'),{api:window.testApi,user}),user);
        await tap('[data-lab="'+folder+'"]');
      };
      await mount(admin);
      await tap('[data-word-open=classification]');
      await change('classification-0','Bài một · Ghi chú');
      await page.locator('.ke-body').fill('Mẫu <b> chữ & số');
      await tap('[data-ke=preview]');
      assert.equal((await page.locator('.ke-preview .wc-copy').textContent()).trim(),'Mẫu <b> chữ & số');
      await save();
      assert.equal(await page.locator('details.wc-unit summary').first().textContent(),'Bài một · Ghi chú');
      await mount(demo);
      await tap('[data-word-open=classification]');
      assert.equal(await page.locator('.ke-edit').count(),0);
      assert.match(await page.locator('.wc-lesson').textContent(),/Mẫu <b> chữ & số/);
      await mount(admin);
      await tap('[data-word-open=family]');
      await change('family-0','Word Family · Danh từ');
      await shot('word');
      await save();
      await tap('[data-entry="001"] summary');
      await tap('[data-ke-edit="record-001"]');
      await page.fill('#ke-example','A teacher guides students.');
      await tap('[data-ke=preview]');await save();
      assert.match(await page.locator('[data-entry="001"]').textContent(),/guides students/);
      await tap('[data-word-back]');await tap('[data-word-open=confused]');
      await tap('[data-pair=CW01] summary');
      await change('pair-CW01','Historic và historical');
      await save();
      assert.match(await page.locator('[data-pair=CW01] summary').textContent(),/Historic và historical/);
      await mount(admin,'Phrase');
      await tap('[data-np=lesson]');await tap('[data-unit=b21] summary');
      await change('b21','2.1. Cụm danh từ');
      await shot('phrase');await save();
      await mount(demo,'Phrase');
      await tap('[data-np=lesson]');
      assert.equal(await page.locator('[data-unit=b21] summary').innerText(),'2.1. Cụm danh từ');
      assert.equal(await page.locator('.ke-edit').count(),0);
      await page.evaluate(async()=>{
        window.WhDecoderRooms.unmount();
        document.querySelector('#decoderApp').replaceChildren();
        await window.WhKnowledgeLibrary.load();
      });
      const open=async(account,id)=>{
        user=account;
        await page.evaluate(async ({user,id})=>{
          const root=document.querySelector('#books');
          const show=()=>{root.innerHTML=window.WhKnowledgeLibrary.render(user.role==='admin');};
          const actions=window.WhArchiveActions.create({api:window.testApi,authSession:{user},teacher:show,student:show});
          root.onclick=e=>{
            const button=e.target.closest('[data-act]');
            if(button)actions[button.dataset.act](button.dataset);
          };
          await actions['knowledge-book']({id});
        },{user,id});
      };
      const edit='[data-act=knowledge-edit]';
      await open(admin,'boost-cam10');
      await tap(edit);
      const original=await page.inputValue('#ke-title');
      await page.fill('#ke-title','Tiêu đề mới');
      await tap('.ke-body tbody td');await tap('[data-command=add]');
      await page.keyboard.insertText('Vocabulary test');
      await shot('library');
      await tap('[data-ke=preview]');await save();
      await open({role:'teacher',sub:'teacher'},'boost-cam10');
      assert.equal(await page.locator(edit).count(),0);
      assert.equal(await page.locator('.knowledge-content h2').textContent(),'Tiêu đề mới');
      assert.match(await page.locator('.knowledge-content').textContent(),/Vocabulary test/);
      await open(demo,'boost-cam11');
      assert.notEqual(await page.locator('.knowledge-content h2').textContent(),'Tiêu đề mới');
      await open(admin,'boost-cam10');
      await tap(edit);await tap('[data-ke=restore]');
      await page.waitForSelector('dialog.ke-dialog',{state:'detached'});
      assert.equal(await page.locator('.knowledge-content h2').textContent(),original);
      assert.deepEqual(errors,[]);
      await page.close();console.log('PASS Knowledge editor, Admin / teacher / student at',width);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
