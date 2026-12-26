'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../public/student-welcome.js'),'utf8');
function fixture(user){
  let markup='',onSave,events={},radios={language:[],mode:[]};
  const button=name=>({addEventListener:(event,fn)=>events[name]=fn,focus(){}});
  const app={
    set innerHTML(value){markup=value;events={};radios={
      language:['vi','en'].map(value=>({value,addEventListener:(event,fn)=>events['language-'+value]=fn})),
      mode:['classic','adventure'].map(value=>({value,addEventListener:(event,fn)=>events['mode-'+value]=fn}))
    };},get innerHTML(){return markup;},
    querySelectorAll(selector){return selector.includes('language')?radios.language:radios.mode;},
    querySelector(selector){return selector.includes('go')?button('go'):selector.includes('back')?button('back'):{focus(){}};}
  };
  const ctx=vm.createContext({window:{}});vm.runInContext(source,ctx);
  const submissions=[];function mount(save){onSave=save||((value)=>{submissions.push(value);return Promise.resolve()});ctx.window.WhStudentWelcome.mount(app,{user,onSave});}
  return {app,submissions,mount,event:name=>events[name]?.()};
}
test('student login welcome escapes display name, defaults to stored preference and lets student change languages',async()=>{
  const f=fixture({email:'student@example.invalid',displayName:'<Student>',experience:{language:'en'},adventure:{active:true}});
  f.mount();
  assert.match(f.app.innerHTML,/Hello, &lt;Student&gt;!/);
  assert.match(f.app.innerHTML,/name="welcome-mode" value="adventure" checked/);
  assert.match(f.app.innerHTML,/Choose your experience/);
  f.event('language-vi');assert.match(f.app.innerHTML,/Chọn giao diện học tập/);
  f.event('mode-classic');await f.event('go');
  assert.equal(f.submissions[0].language,'vi');assert.equal(f.submissions[0].mode,'classic');
});
test('student without permission sees locked Adventure; denied selection falls back to Classic',async()=>{
  const ungranted=fixture({email:'a@example.invalid',experience:{language:'vi'}});
  ungranted.mount();assert.match(ungranted.app.innerHTML,/name="welcome-mode" value="adventure"\s+disabled/);
  await ungranted.event('go');assert.equal(ungranted.submissions[0].mode,'classic');
  const revoked=fixture({email:'b@example.invalid',experience:{language:'en'},adventure:{active:true}});
  revoked.mount(async()=>{throw Object.assign(Error('denied'),{status:403});});await revoked.event('go');
  assert.match(revoked.app.innerHTML,/name="welcome-mode" value="adventure"\s+disabled/);assert.match(revoked.app.innerHTML,/Could not save/);
});
test('login marker uses the same account identity before and after /me',()=>{
  const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
  assert.match(app,/sessionStorage\.setItem\(welcomeMarker,currentUser\.email\|\|currentUser\.sub\)/);
  assert.match(app,/sessionStorage\.getItem\(welcomeMarker\)===\(currentUser\.email\|\|currentUser\.sub\)/);
  assert.match(app,/sessionStorage\.removeItem\(welcomeMarker\);\s+if\(fromSettings\)/);
});

const appSource=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
function archiveFixture({vi=false,student=true,allowed=true}={}){
  let section,exitCount=0,restored=false;
  const routes=[];
  const back={focus(){}},status={hidden:true},tabs=Array.from({length:2},()=>({disabled:false,classList:{toggle(){}},setAttribute(){}}));
  const target={hidden:false,querySelector:()=>({focus(){restored=true;}})};
  const document={createElement(){section={isConnected:false,setAttribute(){},querySelector(selector){return selector.includes('back')?back:status;},querySelectorAll(){return tabs;},remove(){this.isConnected=false;}};return section;}};
  const context=vm.createContext({document,studentView:student,owner:{role:student?'student':'admin'},vi,language:vi?'vi':'en',target,
    shadow:{append(node){node.isConnected=true;}},authorize:async()=>({allowed}),app:{querySelector(selector){return{click(){routes.push(selector);}};}},exit(){exitCount++;section.isConnected=false;}});
  const start=appSource.indexOf('  function showArchive(){'),end=appSource.indexOf('  async function authorize(){',start);
  vm.runInContext(appSource.slice(start,end)+'\nshowArchive();',context);
  return{section,back,status,tabs,target,routes,get exitCount(){return exitCount;},get restored(){return restored;}};
}
test('Adventure Archive displays two centered, labelled cards and routes students to their real records',async()=>{
  for(const vi of [false,true]){
    const history=archiveFixture({vi});
    assert.match(history.section.className,/ra-archive-fullscreen/);
    assert.equal(history.target.hidden,true);
    assert.match(history.section.innerHTML,vi?/<h2>Kho lưu trữ<\/h2>/:/<h2>Archive<\/h2>/);
    assert.match(history.section.innerHTML,new RegExp('ra-card-title">'+(vi?'Lịch sử':'History')+'</span>'));
    assert.match(history.section.innerHTML,new RegExp('ra-card-title">'+(vi?'Mục đã lưu':'Starred Zone')+'</span>'));
    assert.equal((history.section.innerHTML.match(/data-archive-choice=/g)||[]).length,2);
    await history.tabs[0].onclick();assert.equal(history.exitCount,1);assert.deepEqual(history.routes,['aside [data-act="studenthistory"]']);
    const saved=archiveFixture({vi});await saved.tabs[1].onclick();assert.deepEqual(saved.routes,['aside [data-act="studentstars"]']);
  }
  const denied=archiveFixture({allowed:false});await denied.tabs[0].onclick();assert.equal(denied.routes.length,0);
  const back=archiveFixture();back.back.onclick();assert.equal(back.target.hidden,false);assert.equal(back.restored,true);
  const preview=archiveFixture({student:false});preview.tabs[1].onclick();assert.match(preview.status.textContent,/signed in as a student/);assert.equal(preview.routes.length,0);
});
test('only active student Adventure uses sidebar-free feature layout; map and utility actions stay reachable',()=>{
  const start=appSource.indexOf('function paintAdventure(){'),end=appSource.indexOf('async function toggleAdventureGrant',start);
  let active=false,actions,navButton;
  const main={querySelector:()=>actions,prepend(node){actions=node;}};
  const layout={querySelector:()=>main,classList:{toggle(name,value){assert.equal(name,'reasy-adventure-feature');active=value;}}};
  const nav={closest:()=>layout,querySelector:()=>navButton,prepend(node){navButton=node;}};
  const document={createElement(){return{dataset:{},remove(){if(this===actions)actions=null;if(this===navButton)navButton=null;}};}};
  const context=vm.createContext({app:{querySelector:()=>nav},document,currentUser:{role:'student',adventure:{active:true}},studentLanguage:()=> 'en',window:{WhStudentWelcome:{copy:{en:{map:'Back to map',switchView:'Adventure view'}}}},restoreAdventure:false});
  vm.runInContext(appSource.slice(start,end)+'\npaintAdventure();',context);
  assert.equal(active,true);assert.match(actions.innerHTML,/data-act="adventure"/);assert.match(actions.innerHTML,/data-act="studentfeedback"/);assert.match(actions.innerHTML,/data-act="logout"/);
  context.currentUser.adventure.active=false;vm.runInContext('paintAdventure();',context);assert.equal(active,false);assert.equal(actions,null);
  context.currentUser={role:'admin',adventure:{active:true}};vm.runInContext('paintAdventure();',context);assert.equal(active,false);
  context.currentUser={role:'student'};vm.runInContext('paintAdventure();',context);assert.equal(active,false);assert.equal(navButton,null);
});

test('Reading Studio cover manifest assigns unique, existing illustration slots',()=>{
  const source=fs.readFileSync(require.resolve('../public/reading-covers.js'),'utf8');
  const ctx=vm.createContext({window:{}});vm.runInContext(source,ctx);
  const manifest=ctx.window.WhReadingCovers;
  const groups=JSON.parse(source.match(/const groups=(\[.*\]);/)[1]);
  const slots=new Set(),ids=groups.flat();
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.length>=193);
  for(const id of ids){
    const entry=manifest.get({id});
    assert.ok(entry);
    assert.ok(entry.col>=0&&entry.col<entry.cols&&entry.row>=0&&entry.row<entry.rows);
    assert.ok(fs.existsSync(require('node:path').join(__dirname,'../public',entry.src)));
    const slot=entry.src+':'+entry.col+':'+entry.row;
    assert.ok(!slots.has(slot));slots.add(slot);
  }
  assert.equal(manifest.get({id:'new-unillustrated-test'}),null);
});
test('smoke-blue shared tokens preserve Lexend and student-only illustrated cards',()=>{
  const css=fs.readFileSync(require.resolve('../public/style.css'),'utf8');
  for(const [role,color] of Object.entries({bg:'#F3F5F4',paper:'#FCFDFC',surface:'#E4EBED',ink:'#293B43',primary:'#3E5C67',line:'#A2B6BE'}))
    assert.ok(css.includes('--reasy-'+role+':'+color));
  assert.match(css,/font-family:Lexend,system-ui,sans-serif/);
  const reading=fs.readFileSync(require.resolve('../public/reading.js'),'utf8');
  assert.ok(reading.includes("if(!teacher&&mode==='studio')return studioStudentCard(test,attrs);"));
  for(const action of ['Preview','Duplicate','Edit','Unpublish','Delete','Create online room'])
    assert.ok(reading.includes("'"+action+"'"));
});
