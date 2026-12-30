'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const origin=process.env.REASY_UI_ORIGIN||'https://reasy.test';
(async()=>{
const browser=await chromium.launch({executablePath:await require('../scripts/browser-path.cjs')(),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
const page=await browser.newPage({viewport:{width:1300,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/reading.css"><link rel="stylesheet" href="/learning-extras.css"><div id="app"><div data-starred-review></div></div><script src="/core/utils.js"></script><script src="/starred-review.js"></script><script src="/reading.js"></script>'});
 if(origin!=='https://reasy.test')return r.continue();
 return r.fulfill({path:path.resolve('public','.'+u.pathname),contentType:/\.js$/.test(u.pathname)?'text/javascript':undefined});
});
await page.goto(origin+'/');
await page.evaluate(()=>{
 const cards=[{kind:'question',key:'one',mode:'exam',dueAt:0,version:0}];
 window.ratings=0;
 const api=async action=>action==='starredReviewList'?{items:cards,serverNow:Date.now()}:
 action==='starredReviewCard'?{item:{question:{prompt:'large',context:'A large garden.',options:[{text:'small',correct:false},{text:'big',correct:true}]}}}:
 (window.ratings++,{dueAt:Date.now()+60000,version:1,serverNow:Date.now()});
 WhStarredReview.install(document.querySelector('#app'),api,()=>({role:'student',sub:'test'}));WhStarredReview.mount();
});
await page.locator('[data-srs="start"]').click();
await page.locator('[data-choice="0"]').click();
await page.locator('[data-srs="check"]').click();
assert.equal(await page.locator('.srs-answer').count(),0);
assert.equal(await page.evaluate(()=>ratings),0);
await page.locator('[data-choice="1"]').click();
await page.locator('[data-srs="check"]').click();
await page.locator('.srs-answer').waitFor();
assert.match(await page.locator('.srs-feedback').innerText(),/Đúng rồi/);
await page.locator('[data-rating="good"]').click();
assert.equal(await page.evaluate(()=>ratings),1);
assert.deepEqual(await page.evaluate(()=>{
const m=WhCoreUtils.matchesCatalog;
return ['VOL 7 Test 1 Passage 1','VOL 7 Test 10 Passage 1','VOL 17 Test 1 Passage 1','VOL 7 Test 1 Passage 11'].map(s=>m(s,'VOL 7 test 1 passage 1'));
}),[true,false,false,false]);
await page.evaluate(()=>{
 WhReadingVoice={create:()=>new Proxy({},{get:()=>()=>{}})};
 const test={id:'test',title:'VOL 7 Test 1 Passage 1',source:'VOL 7',passage:Array.from({length:65},(_,i)=>'Paragraph '+i+'. This is a long reading passage with detailed evidence and examples for learners.').join('\n\n'),questionGroups:[],questions:[0,1,2].map(i=>({type:'short-answer',prompt:'Answer question '+i,choices:[],room:'Room '+(i+1)}))};
 let wrong=0,index=0;
 const state=()=>({status:'active',attempt:{id:'attempt'},test,index,wrong,questionWrong:wrong,rewards:{},annotations:[],deadline:0,lockedUntil:0,serverNow:Date.now()});
 const api=async(action,b)=>{
 if(action==='readingAnswer'){if(b.answer==='yes')index++;else wrong++;return {...state(),good:b.answer==='yes'};}
 return state();
 };
 document.querySelector('#app').innerHTML='<div id="readingApp"></div>';
 WhReading.mount(document.querySelector('#readingApp'),{api,user:{role:'student',sub:'test'},mode:'escape',attemptId:'attempt'});
});
await page.locator('[data-escape-form]').waitFor();
for(const answer of ['wrong','wrong','yes']){
 const top=await page.locator('.read-passage-panel').evaluate(el=>{el.scrollTop=800;return el.scrollTop;});
 await page.locator('[data-escape-form] input').fill(answer);
 await page.locator('[data-escape-form] button[type="submit"]').click();
 await page.waitForTimeout(150);
 assert.equal(await page.locator('.read-passage-panel').evaluate(el=>el.scrollTop),top);
}
await page.evaluate(()=>{
 WhReading.unmount();
 const tests=['VOL 7 Test 1 Passage 1','VOL 7 Test 10 Passage 1','VOL 17 Test 1 Passage 1','VOL 7 Test 1 Passage 11'].map((title,i)=>({id:String(i),title,source:'VOL '+(i===2?17:7),count:13,minutes:20,published:true}));
 WhReading.mount(document.querySelector('#readingApp'),{api:async()=>({tests}),user:{role:'student'},mode:'studio'});
});
await page.locator('[data-reading-search]').fill('VOL 7 test 1 passage 1');
assert.equal(await page.locator('[data-read-search-text]:visible').count(),1);
assert.match(await page.locator('[data-read-search-text]:visible h3').innerText(),/VOL 7 Test 1 Passage 1/);
assert.deepEqual(errors,[]);
console.log('PASS retry after wrong SRS answer, persist only on rating, exact numeric search and Escape scroll on two misses and next question.');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
