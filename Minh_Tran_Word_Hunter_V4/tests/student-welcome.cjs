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
test('login marker is delegated to the session service before and after /me',()=>{
  const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
  assert.match(app,/authSession\.acceptAuthentication\(result,remember\)/);
  assert.match(fs.readFileSync(require.resolve('../public/controllers/startup-controller.js'),'utf8'),/welcome:authSession\.shouldShowWelcome\(\)/);
  assert.match(app,/authSession\.clearWelcome\(\);\s+if\(fromSettings\)/);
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
  const context=vm.createContext({app:{querySelector:()=>nav},document,authSession:{user:{role:'student',adventure:{active:true}}},studentLanguage:()=> 'en',window:{WhDashboard:{setNavContent(button,icon,label){button.textContent=icon+' '+label;}},WhStudentWelcome:{copy:{en:{map:'Back to map',switchView:'Adventure view'}}}},restoreAdventure:false});
  vm.runInContext(appSource.slice(start,end)+'\npaintAdventure();',context);
  assert.equal(active,true);assert.match(actions.innerHTML,/data-act="adventure"/);assert.match(actions.innerHTML,/data-act="studentfeedback"/);assert.match(actions.innerHTML,/data-act="logout"/);
  context.authSession.user.adventure.active=false;vm.runInContext('paintAdventure();',context);assert.equal(active,false);assert.equal(actions,null);
  context.authSession.user={role:'admin',adventure:{active:true}};vm.runInContext('paintAdventure();',context);assert.equal(active,false);
  context.authSession.user={role:'student'};vm.runInContext('paintAdventure();',context);assert.equal(active,false);assert.equal(navButton,null);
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
test('smoke-blue shared tokens preserve Lexend and Reading library card actions',()=>{
  const css=fs.readFileSync(require.resolve('../public/style.css'),'utf8');
  for(const [role,color] of Object.entries({bg:'#F3F5F4',paper:'#FCFDFC',surface:'#E4EBED',ink:'#293B43',primary:'#3E5C67',line:'#A2B6BE'}))
    assert.ok(css.includes('--reasy-'+role+':'+color));
  assert.match(css,/font-family:Lexend,system-ui,sans-serif/);
  const reading=fs.readFileSync(require.resolve('../public/reading.js'),'utf8');
  assert.ok(reading.includes("if(!teacher)return readingStudentCard(test,attrs);"));
  for(const action of ['Preview','Duplicate','Edit','Unpublish','Delete','Create online room'])
    assert.ok(reading.includes("'"+action+"'"));
});

test('Scanning Zone shows canonical Orange titles without changing stored title or passage number',()=>{
  const ctx=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(require.resolve('../public/scanning-zone.js'),'utf8'),ctx);
  const {titleFor}=ctx.window.WhScanningZone, meta={book:18,test:4,passage:1};
  for(const title of ['Green roofs','CAM 18 · Test 4 · Passage 1 – Green roofs','Orange 18 - Test 4 - Passage 1: Green roofs','Cambridge IELTS 18 / Test 4 / Passage 1: Green roofs']){
    const level={...meta,title};
    assert.equal(titleFor(level),'Orange 18 - Test 4 - Passage 1: Green roofs');
    assert.equal(level.title,title);
  }
  assert.equal(titleFor({book:16,test:4,passage:2,title:'Changes In Reading Habits'}),'Orange 16 - Test 4 - Passage 2: Changes In Reading Habits');
  assert.equal(titleFor({book:19,test:1,passage:3,title:'CAM 19 · Test 1 · Passage 3 – The persistence and peril of misinformation'}),'Orange 19 - Test 1 - Passage 3: The persistence and peril of misinformation');
  assert.equal(titleFor({title:'Custom practice'}),'Custom practice');
});

test('Scanning Zone and Reading Studio use identical image slots, including Orange 13',()=>{
  const ctx=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(require.resolve('../public/reading-covers.js'),'utf8'),ctx);
  const covers=ctx.window.WhReadingCovers;
  const entries=[[10,1,1],[14,1,2]];
  for(const book of [12,13,16,17,18,19,20])for(let t=1;t<=4;t++)for(let p=1;p<=3;p++)entries.push([book,t,p]);
  for(const [book,test,passage] of entries){
    const scan=covers.getOrange({book,test,passage}),reading=covers.get({id:`cam${book}-t${test}-p${passage}`});
    assert.ok(scan);
    assert.strictEqual(scan,reading);
    assert.ok(fs.existsSync(require('node:path').join(__dirname,'../public',scan.src)));
  }
  assert.equal(covers.getOrange({book:13,test:9,passage:1}),null);
  assert.equal(covers.getOrange({book:13,test:1,passage:4}),null);
});

test('Scanning Zone renders shared covers and retains role actions and full-name search',async()=>{
  const levels=[{id:'a',book:18,test:4,passage:1,title:'CAM 18 · Test 4 · Passage 1 – Green roofs',count:20,published:true,adminOwned:true,folder:'Orange 18'},
    {id:'b',book:16,test:4,passage:2,title:'Changes In Reading Habits',count:20,published:true,folder:'Orange 16 / Test 4'},
    {id:'c',book:99,test:1,passage:1,title:'Unillustrated practice',count:4,published:true,folder:'My custom folder'}];
  async function render(teacher){
    const events={},empty={},cards=[];
    let html='';
    const root={isConnected:true,set innerHTML(v){html=v;cards.length=0;
      for(const match of v.matchAll(/<article[^>]+data-scan-book-number="([^"]+)" data-scan-test-number="([^"]+)" data-scan-passage-number="([^"]+)" data-scan-search-text="([^"]*)"/g)){
        const [,scanBookNumber,scanTestNumber,scanPassageNumber,scanSearchText]=match;
        cards.push({dataset:{scanBookNumber,scanTestNumber,scanPassageNumber,scanSearchText}});
      }},get innerHTML(){return html;},
      addEventListener(type,fn){events[type]=fn;},
      querySelectorAll(){return cards;},
      querySelector(){return empty;}
    };
    const ctx=vm.createContext({window:{},AbortController,URLSearchParams,location:{search:''},history:{replaceState(){}},document:{addEventListener(){}},clearInterval});
    ctx.window.WhCoreUtils=require('../public/core/utils.js');
    for(const file of ['reading-covers.js','scanning-zone.js'])vm.runInContext(fs.readFileSync(require.resolve('../public/'+file),'utf8'),ctx);
    ctx.window.WhScanningZone.mount(root,{api:async()=>({levels}),user:{sub:'teacher'},teacher,isAdmin:teacher});
    await new Promise(resolve=>setImmediate(resolve));
    return {html,events,cards,empty};
  }
  const student=await render(false);
  assert.match(student.html,/Orange 18 - Test 4 - Passage 1: Green roofs/);
  assert.match(student.html,/Orange 16 - Test 4 - Passage 2: Changes In Reading Habits/);
  assert.equal((student.html.match(/src="\/reading-covers\/atlas-/g)||[]).length,2);
  assert.equal((student.html.match(/data-scan="play"/g)||[]).length,3);
  assert.match(student.html,/My custom folder/);
  student.events.input({target:{matches:()=>true,value:'Orange 18 - Test 4 - Passage 1: Green roofs'}});
  assert.deepEqual(student.cards.map(x=>x.hidden),[false,true,true]);
  student.events.input({target:{matches:()=>true,value:'CAM18 Test4 Passage1'}});
  assert.deepEqual(student.cards.map(x=>x.hidden),[false,true,true]);
  const admin=await render(true);
  for(const action of ['preview','edit','duplicate','rename','publish','delete','createRoom'])assert.ok(admin.html.includes('data-scan="'+action+'"'));
  assert.equal((admin.html.match(/data-scan="play"/g)||[]).length,0);
  // Missing asset fallback exists on every card; a broken image is removed without changing actions.
  assert.equal((student.html.match(/read-cover-placeholder/g)||[]).length,3);
  let removed=false;student.events.error({target:{matches:()=>true,remove(){removed=true;}}});assert.ok(removed);
});
