'use strict';
// Chromium exercises the real UI with isolated mock sessions and no live writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.REASY_UI_ORIGIN||'https://reasy.test';
(async()=>{
  const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')()});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:820}});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!==origin)return r.abort();
      if(!u.pathname.includes('.'))return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/reading.css?v=correction-4"><link rel="stylesheet" href="/learning-extras.css?v=correction-4"><main id="app" style="padding:20px"><div id="readingApp"></div></main><script src="/vocabulary.js?v=correction-4"></script><script src="/reading.js?v=correction-4"></script>`});
      if(origin!=='https://reasy.test')return r.continue();
      return r.fulfill({path:'public'+u.pathname,contentType:u.pathname.endsWith('.js')?'text/javascript':undefined});
    });
    async function mount(mode,teacher,view='',count=5,sub='student1'){
      const path=mode==='studio'?'/reading-studio':'/reading-escape-room';
      await p.goto(origin+path+(teacher?'/room/testroom?host=1'+(view?'&view='+view:''):'/attempt/sample'));
      await p.evaluate(({mode,teacher,count,sub})=>{
        window.WhReadingVoice={create:()=>new Proxy({},{get:()=>()=>{}})};
        window.ReasyBoard=class{apply(){return []}};
        const user={sub,role:teacher?'teacher':'student',readingTipDismissed:sessionStorage.getItem('hidden-'+sub)==='1'};
        const questions=Array.from({length:count},(_,i)=>({type:'tfng',prompt:'The building '+(i+1)+' is in Bristol.',choices:[{label:'TRUE',value:'true'},{label:'FALSE',value:'false'}]}));
        const test={title:'The Rooftop Garden',passage:'In 2018, the residents of a six-storey apartment building in Bristol turned an unused roof into a small garden.\n\nThe project was a success.',questions,questionGroups:[]};
        const room={id:'testroom',title:test.title,status:'finished',mode};
        const attempt={id:'sample',createdAt:Date.now()};
        const key='fixture-'+mode;
        const review=()=>JSON.parse(sessionStorage.getItem(key)||'{"notes":[],"highlights":[],"revision":1}');
        const api=async(action,b)=>{
          if(action==='readingBoard')return {room,board:[]};
          if(action==='readingRoomAnalysis')return {...review(),room,test,students:[],questions:questions.map((q,index)=>({index,number:index+1,severity:'empty',total:0,wrong:0,rate:null}))};
          if(action==='readingSaveReviewNotes'){
            const prev=review();if(prev.revision!==b.revision)throw Error('Incorrect revision');
            const result={...prev,...b,revision:b.revision+1};
            sessionStorage.setItem(key,JSON.stringify(result));return result;
          }
          if(action==='readingState')return {attempt,status:'active',test,annotations:[],teacherMarks:[],index:0,wrong:0,questionWrong:0,rewards:{},answers:questions.map(()=>''),deadline:0,serverNow:Date.now()};
          if(action==='readingDraft')return {attempt};
          if(action==='readingSubmit'){
            window.submitted=b.answers;return {attempt,test,status:'finished',result:{score:1,accuracy:20,seconds:2,items:b.answers.map((answer,i)=>({answer,expected:['true'],number:i+1}))}};
          }
          if(action==='dismissReadingTip'){window.dismissed=true;sessionStorage.setItem('hidden-'+sub,'1');return {hidden:true}}
          if(action==='vocabList')return {items:[]};
          if(action==='vocabSave'){window.savedWord=b.term;return {item:{...b,key:'1'}}}
          throw Error(action);
        };
        WhVocabulary.install(document.querySelector('#app'),api,()=>user);
        WhReading.mount(document.querySelector('#readingApp'),{api,user,copy:value=>window.copied=value,mode,host:teacher,roomId:teacher?'testroom':undefined,attemptId:teacher?undefined:'sample'});
      },{mode,teacher,count,sub});
    }
    async function select(selector,word){
      await p.locator(selector).first().evaluate((el,text)=>{
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const node=walker.currentNode,i=node.data.indexOf(text);
          if(i<0)continue;
          const range=new Range();range.setStart(node,i);range.setEnd(node,i+text.length);
          const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
          el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0}));return;
        }
        throw Error(text);
      },word);
      await p.locator('.read-mark-menu').waitFor();
    }
    const button=action=>p.locator('[data-read="'+action+'"]').first();
    const passage='[data-read-passage]',question='[data-class-source="q:0:prompt"]';
    for(const mode of ['studio','escape']){
      await mount(mode,true);
      await button('copy-class-review').click();
      const link=await p.evaluate(()=>copied);
      assert.equal(link,origin+(mode==='studio'?'/reading-studio':'/reading-escape-room')+'/room/testroom?host=1&view=correction');
      assert.equal(await button('class-correction').getAttribute('href'),link);
      await button('class-correction').click();
      await select(passage,'residents');
      assert.deepEqual(await p.locator('.read-mark-menu button').allTextContents(),['Highlight','Take note']);
      await button('class-highlight').click();
      assert.equal(await p.locator('.class-highlight').innerText(),'residents');
      await select(question,'building');await button('class-highlight').click();
      assert.equal(await p.locator('.class-highlight').count(),2);
      await select(passage,'Bristol');await button('class-add-note').click();
      await p.locator('[data-class-word-meaning]').fill('Thành phố');
      await button('class-save-word').click();
      await p.locator('[data-class-gloss]').waitFor();
      await select(question,'building');await button('class-add-note').click();
      await select(passage,'apartment');await button('class-add-note').click();
      assert.equal(await p.locator('[data-class-gloss]').count(),2);
      await mount(mode,true,'correction');
      await p.locator('[data-class-notes] summary').click();
      assert.equal(await p.locator('[data-class-gloss] input').first().inputValue(),'Thành phố');
      assert.equal(await p.locator('.class-highlight').count(),2);
      if(mode==='escape'){
        await p.locator('.read-class-nav [data-read="class-jump"][data-id="1"]').click();
        assert.equal(await p.locator('.class-highlight').count(),1);
        await p.locator('.read-class-nav [data-read="class-jump"][data-id="0"]').click();
        assert.equal(await p.locator('.class-highlight').count(),2);
      }
      assert.equal(await p.locator('.read-submit').count(),0);
      await button('class-undo-highlight').click();
      assert.equal(await p.locator('.class-highlight').count(),1);
      await select(passage,'residents');
      assert.equal(await button('class-highlight').innerText(),'Remove highlight');
      await button('class-highlight').click();
      assert.equal(await p.locator('.class-highlight').count(),0);
      assert.equal(await p.locator('[data-class-gloss]').count(),2);
      console.log('PASS',mode,'correction link, selection, persistence, pair and standalone notes, undo');
    }
    await mount('studio',false);
    await p.locator('.vocab-dismiss').click();
    assert(await p.evaluate(()=>dismissed));
    await p.waitForTimeout(80);
    assert.equal(await p.locator('[data-vocab-toolbar],.vocab-restore').count(),0);
    await mount('escape',false);
    await p.locator('[data-escape-form]').waitFor();
    assert.equal(await p.locator('[data-vocab-toolbar]').count(),0);
    await select(passage,'Bristol');await p.locator('[data-vocab-select]').click();
    assert.equal(await p.evaluate(()=>savedWord),'Bristol');
    // Recreate the page without the local flag, as on a second device.
    await p.evaluate(()=>localStorage.clear());
    await mount('studio',false,'',40);
    await p.locator('.read-submit').waitFor();
    assert.equal(await p.locator('[data-vocab-toolbar]').count(),0);
    await select(passage,'residents');await p.locator('[data-vocab-select]').click();
    assert.equal(await p.evaluate(()=>savedWord),'residents');
    await p.locator('input[name=q0]').first().check();
    for(const width of [1440,390]){
      await p.setViewportSize({width,height:820});
      await button('fullscreen').click();
      await p.waitForTimeout(180);
      const submit=await p.locator('.read-submit').boundingBox(),strip=await p.locator('.read-nav-buttons').boundingBox();
      assert(submit.x+submit.width<=width&&submit.x+submit.width>width-55&&submit.y>700);
      assert(strip.x+strip.width<=submit.x&&strip.y<submit.y+submit.height&&strip.y+strip.height>submit.y);
      await p.locator('.read-nav-buttons').evaluate(el=>el.scrollLeft=el.scrollWidth);
      assert.equal((await p.locator('.read-submit').boundingBox()).x,submit.x);
      if(process.env.REASY_SHOTS)await p.screenshot({path:process.env.REASY_SHOTS+'/Reading-submit-'+width+'.png'});
      if(width===1440){
        await button('fullscreen').click();
        await p.waitForFunction(()=>!document.fullscreenElement);
      }
    }
    await p.locator('.read-submit').click();
    await p.locator('.read-result-summary').waitFor();
    assert.equal(await p.evaluate(()=>submitted[0]),'true');
    await button('view-details').click();
    await select('[data-review-passage-text]','apartment');
    assert.deepEqual(await p.locator('.read-mark-menu button').allTextContents(),['☆ Save selected word']);
    await p.locator('[data-vocab-select]').click();
    assert.equal(await p.evaluate(()=>savedWord),'apartment');
    await mount('studio',false,'',5,'student2');
    await p.locator('.vocab-dismiss').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS permanent dismissal, saving selected words, account isolation and fixed Submit with 40 questions');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
