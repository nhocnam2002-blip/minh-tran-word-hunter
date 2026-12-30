'use strict';

require('node:test')('catalog search keeps collection, test and passage numbers distinct',()=>{
  const {matchesCatalog:match}=require('../public/core/utils.js');
  const assert=require('node:assert/strict');
  assert.equal(match('VOL 07 · Test 01 · Passage 01 · Temperament','vol 7 test 1 passage 1'),true);
  for(const text of ['VOL 17 Test 1 Passage 1','VOL 7 Test 10 Passage 1','VOL 7 Test 1 Passage 11','VOL 7 Test 2 Passage 1']){
    assert.equal(match(text,'VOL 7 test 1 passage 1'),false);
  }
  assert.equal(match('Orange 20 Test 1 Passage 1','CAM20 test1 passage1'),true);
  assert.equal(match('A study of temperament','TEMPERAMENT study'),true);
});
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const utils = require('../public/core/utils.js');
const model = require('../public/word-hunter/question-model.js');
const catalog = require('../public/word-hunter/catalog.js');
const review = require('../public/word-hunter/study-review.js');

test('the frontend modules load in browser script order and expose the expected APIs', () => {
  const publicDir = path.join(__dirname, '../public');
  const html = fs.readFileSync(path.join(publicDir,'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="\/([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]);
  const expected = [
    'study-content.js', 'core/utils.js', 'core/session.js', 'core/api-client.js',
    'core/app-state.js', 'core/workspace-store.js', 'word-hunter/question-model.js',
    'word-hunter/catalog.js', 'data/built-in-study.js', 'data/context-option-meanings.js',
    'data/option-translations.js', 'data/example-translations.js', 'word-hunter/study-review.js',
    'core/router.js', 'core/action-registry.js', 'core/feature-loader.js', 'core/feature-lifecycle.js', 'controllers/feature-navigation.js',
    'controllers/startup-controller.js', 'controllers/navigation-actions.js', 'controllers/archive-actions.js',
    'controllers/staff-actions.js', 'controllers/progress-controller.js', 'controllers/authoring-actions.js',
    'controllers/catalog-actions.js', 'controllers/live-room-controller.js', 'controllers/play-actions.js',
    'controllers/account-actions.js'
  ];
  const context = vm.createContext({window:{}});
  for (const file of expected) {
    assert.equal(scripts.filter(s=>s===file).length,1,file);
    assert.ok(scripts.indexOf(file)<scripts.indexOf('app.js'),file+' must precede app.js');
  }
  for (const file of scripts.filter(s=>expected.includes(s))) {
    vm.runInContext(fs.readFileSync(path.join(publicDir,file),'utf8'),context,{filename:file});
  }
  for(const name of ['WhSession','WhApiClient','WhAppState','WhWorkspaceStore','WhActionRegistry','WhFeatureLoader','WhFeatureLifecycle','WhFeatureNavigation','WhStartupController','WhProgressController','WhLiveRoomController'])assert.equal(typeof context.window[name].create,'function',name);
  assert.equal(typeof context.window.WhRouter.resolveEntry,'function');
  assert.equal(context.window.WhCoreUtils.esc('<b>'), '&lt;b&gt;');
  assert.equal(context.window.WhWordHunterCatalog.seed().bank.length,12);
  assert.equal(context.window.WhWordHunterStudy.optionMeaning({type:'synonym'}, {text:'scarce',vi:'khan hiếm'}),'khan hiếm');
});

test('question rules preserve validation, practice selection and answer privacy in the public view', () => {
  const q = model.makeQ('synonym','Scarce','Water is scarce.','limited',[['abundant','opposite','Different meaning']], 'Explanation','Hint','khan hiếm');
  assert.ok(model.validQ(q));
  assert.equal(model.validQ({...q,options:[q.options[0],{...q.options[1],text:' LIMITED '}]}),false);
  const pub = model.publicQ(q);
  assert.deepEqual(pub.options.map(o=>Object.keys(o)),[['id','text'],['id','text']]);
  assert.equal(pub.explanation,undefined);
  const normalized = model.normalize(q,'Test');
  assert.notEqual(normalized.id,q.id);
  assert.equal(normalized.options[0].correct,true);
  assert.equal(normalized.generated,true);
  assert.deepEqual(model.allowedModes({questions:[q,{...q,type:'antonym'}]}),['mixed','synonym','antonym']);
  assert.deepEqual(model.allowedModes({questions:[q,{...q,type:'antonym'}],studentChoice:false}),['mixed']);
  assert.equal(model.modeCount({questions:[q]},'mixed'),1);
});

test('seed returns independent data and catalog merging is idempotent with stable IDs', () => {
  const a=catalog.seed(),b=catalog.seed();
  a.bank[0].prompt='changed';
  assert.notEqual(b.bank[0].prompt,'changed');
  assert.equal(a.games[0].id,'demo-hunt');
  assert.equal(a.games[0].questions.length,12);
  const ws={bank:[{id:'old'}],sources:[],games:[]};
  const h={version:'v1',bank:[{id:'old'},{id:'new'}],sources:[{id:'source'}]};
  assert.equal(catalog.mergeHandbook(ws,h),true);
  assert.equal(catalog.mergeHandbook(ws,h),false);
  assert.deepEqual(ws.bank.map(q=>q.id),['old','new']);
  const c={version:'knowledge-books-v5',bank:[{id:'new'},{id:'third'}],sources:[{id:'source'}],games:[{id:'g',title:'Example',folder:'Knowledge Library / Test'}]};
  assert.equal(catalog.mergeKnowledgeCatalog(ws,c),true);
  assert.equal(catalog.mergeKnowledgeCatalog(ws,c),false);
  assert.deepEqual(ws.bank.map(q=>q.id),['old','new','third']);
  assert.deepEqual(ws.games.map(g=>g.id),['g']);
});

test('study cards keep Vietnamese translation, escape custom content and show the existing loading state', () => {
  const q={type:'synonym',prompt:'scarce',context:'Water is scarce.',vi:'khan hiếm <script>',options:[{text:'limited',correct:true},{text:'abundant',correct:false,trap:'opposite'}]};
  assert.match(review.studyCard(q),/khan hiếm &lt;script&gt;/);
  assert.doesNotMatch(review.studyCard(q),/<script>/);
  assert.match(review.studyCard(q),/data-act="studycontinue"/);
  assert.match(review.studyCard(q,true),/Đang bổ sung ví dụ/);
  assert.match(review.studyExampleList([{sentence:'The chart shows a sharp decline in sales.'}],{}),/Biểu đồ cho thấy doanh số bán hàng sụt giảm mạnh/);
  assert.equal(review.optionMeaning(q,{text:'limited',correct:true,vi:'Nghĩa riêng'}),'Nghĩa riêng');
});

test('Word Hunter renders answers after finish and when reopening a saved result', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  const bindings = source.match(/^const .* = window\.WhWordHunterStudy;$/m)[0];
  const handlers = source.match(/^(?:async function finish\(|function reviewPage\().*$/gm);
  const result = {score:42,review:[{
    question:{type:'synonym',options:[
      {id:'a',text:'scarce',correct:true,vi:'khan hiếm'},
      {id:'b',text:'common',vi:'phổ biến'}
    ]},wrong:[{id:'b'}]
  }]};
  let html;
  const noop = () => {};
  const ctx = vm.createContext({
    window:{WhWordHunterStudy:review}, playing:{cloud:true}, api:async()=>({result}),
    stop:noop, preview:false, store:noop, load:()=>0, game:{id:'game'},
    history:{replaceState:noop}, prepareStudentReview:noop, authSession:{user:{role:'student'}},
    roomRoute:()=>false, isStarred:()=>false, kinds:{}, cat:'', esc:utils.esc,
    duration:String, fmt:String, gameShell:value=>{html=value;}, notify:assert.fail
  });
  vm.runInContext([bindings,...handlers].join('\n'),ctx);
  await ctx.finish();
  for(const history of [false,true]){
    if(history){html='';ctx.studentResultView=true;ctx.reviewPage(result);}
    assert.match(html,/Total score.*<strong>42<\/strong>/);
    assert.match(html,/✓ scarce.*khan hiếm/);
    assert.match(html,/✕ common.*phổ biến/);
    assert.equal(html.includes('Replay mistakes'),!history);
  }
});
