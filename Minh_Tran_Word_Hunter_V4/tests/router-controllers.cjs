'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const router=require('../public/core/router.js');
const registry=require('../public/core/action-registry.js');
const startup=require('../public/controllers/startup-controller.js');
const featureNavigation=require('../public/controllers/feature-navigation.js');
const progress=require('../public/controllers/progress-controller.js');
const liveRoom=require('../public/controllers/live-room-controller.js');
const student={role:'student',email:'student@example.invalid'};
const teacher={role:'teacher',email:'teacher@example.invalid'};
const admin={role:'admin',email:'admin@example.invalid'};
const uuid='a1234567-1234-1234-1234-123456789abc';
const loc=(pathname,search='')=>({pathname,search});
const entry=(p,user,search='',other={})=>router.resolveEntry(loc(p,search),{user,decoderEnabled:true,welcome:false,...other});
const landing=(p,user,other={})=>router.resolveLanding(loc(p),{user,online:true,page:'studio',studentPage:'exams',...other});

test('route precedence protects private pages while retaining guest and classroom entry links',()=>{
  assert.equal(entry('/reading-studio',null).kind,'login');
  assert.equal(entry('/reading-studio/room/room_a',null).kind,'login');
  assert.equal(entry('/reading-escape-room/room/room_a',null).kind,'reading');
  assert.equal(entry('/reading-escape-room/room/room_a',null,'?host=1').kind,'login');
  assert.equal(entry('/scanning-zone/room/'+uuid,null).kind,'scan-room');
  assert.equal(entry('/decision-making/room/'+uuid,null).kind,'login');
  assert.equal(entry('/decision-making/room/'+uuid,student).kind,'decision-room');
  assert.equal(entry('/reading-studio',teacher,'?classWordHost=room42').kind,'class-word-host');
  assert.equal(entry('/reading-studio',student,'?classWordHost=room42').kind,'reading');
  assert.equal(entry('/reading-studio',student,'',{welcome:true}).kind,'welcome');
  assert.equal(entry('/login',null).redirect,false);
  assert.equal(entry('/unrecognized',null,'?room=room42').kind,'continue');
  assert.equal(entry('/classroom',student).kind,'student-classroom');
});

test('direct reading, battlefield, Critical Strike and feature flags retain route options',()=>{
  assert.deepEqual(entry('/reading-studio/attempt/read_42/',teacher,'?view=history').options,
    {roomId:undefined,attemptId:'read_42',host:false,historyView:true});
  assert.deepEqual(entry('/reading-escape-room/room/abc123',admin,'?host=1').options,
    {roomId:'abc123',attemptId:undefined,host:true,historyView:false});
  assert.equal(entry('/battlefield/'+uuid+'/',student).id,uuid);
  assert.equal(entry('/battlefield/not-a-uuid',student).redirectStudent,true);
  assert.equal(entry('/decoding-lab',student,'',{decoderEnabled:false}).redirectStudent,true);
  assert.equal(entry('/decoding-lab',admin).kind,'decoder');
  assert.equal(entry('/decision-making/',student).kind,'decision');
  assert.equal(entry('/reading-studio/room/invalid%20id',student).redirectStudent,true);
});

test('legacy aliases, result IDs, query games, invite and room override preserve link compatibility',()=>{
  assert.equal(router.gameId(loc('/exams/a%20b/take')),'a b');
  assert.equal(router.gameId(loc('/exam-library/old/take')),'old');
  assert.equal(router.gameId(loc('/exams/old/take','?game=override')),'override');
  assert.deepEqual(router.resolveActivity(loc('/exams/g/result','?attempt=r1'),student),{kind:'word-result',id:'g',attempt:'r1'});
  assert.deepEqual(router.resolveActivity(loc('/exam-library/g/take','?invite=abc'),student),{kind:'word-game',id:'g',invite:'abc'});
  assert.deepEqual(router.resolveActivity(loc('/exams/g/result','?room=room1&game=g2'),student),{kind:'word-room',id:'room1'});
  assert.equal(router.resolveActivity(loc('/'),teacher).kind,'landing');
});

test('student page aliases and staff landing keep the existing role-specific order',()=>{
  const cases=[['/','exams'],['/login','exams'],['/exam-library','exams'],['/knowledge-library','knowledge'],['/starred-questions','starred'],['/history','history'],['/learning-progress','settings'],['/settings/','settings'],['/feedback','feedback']];
  for(const [path,page] of cases)assert.equal(entry(path,student).studentPage,page,path);
  assert.equal(entry('/admin',student).redirectStudent,true);
  assert.equal(entry('/admin/feedback',student).redirectStudent,true);
  assert.equal(entry('/exams/word/take',student).redirectStudent,undefined);
  assert.equal(landing('/scanning-zone/'+uuid,student).id,uuid);
  assert.equal(landing('/scanning-zone/',teacher).kind,'scanning');
  assert.equal(landing('/exam-library',admin).page,'library');
  assert.equal(landing('/admin/feedback',admin).page,'feedback');
  assert.equal(landing('/knowledge-library',admin).page,'admin'); // legacy staff priority
  assert.equal(landing('/knowledge-library',teacher).page,'knowledge');
  assert.equal(landing('/settings/',teacher).page,'settings');
  assert.equal(landing('/classroom',admin).page,'classroom');
  assert.equal(landing('/',teacher,{page:'admin'}).page,'studio');
  assert.equal(landing('/knowledge-library',null,{online:false}).page,'knowledge');
  assert.equal(router.shouldRestoreAdventure(loc('/exams'),{adventure:{active:true}}),true);
  assert.equal(router.shouldRestoreAdventure(loc('/exams','?game=old'),{adventure:{active:true}}),false);
});

function startupFixture(path,user,search='',opts={}){
  const location=loc(path,search), state={page:'studio',studentPage:'exams',studentConfig:{}}, calls=[];
  const runtime={online:true,decoderEnabled:true,...opts.runtime};
  const history={replaceState:(_,__,dest)=>{const next=new URL(dest,'https://reasy.example.invalid');location.pathname=next.pathname;location.search=next.search;calls.push(['url',dest]);}};
  const authSession={user,hasCredential:()=>!!user,shouldShowWelcome:()=>!!opts.welcome,clearWelcome:()=>calls.push(['clearWelcome']),redirectToLogin:()=>{calls.push(['return',location.pathname+location.search]);history.replaceState({},'','/login'+location.search);}};
  const views=Object.fromEntries(['teacher','student','login','showStudentWelcome','openStudentAdventure','workspaceUnavailable','showScanningRoom','showDecisionRoom','showBattlefield','showDecoder','showDecision','showReading','openRoomBoard','roomLobby','lobby','gameShell','prepareStudentReview','reviewPage','showStudentHistory','loadStudentStars','loadKnowledge','loadStudentLibrary','showFeedbackInbox','refreshAdminDashboard','showScanningZone'].map(name=>[name,(...args)=>calls.push([name,...args])]));
  views.syncStudentExp=async()=>calls.push(['syncStudentExp']);
  const workspace={data:{games:[{id:'local',published:true,title:'Local game'}]}};
  const controller=startup.create({state,runtime,authSession,location,history,workspace,views,esc:String,
    loadCloud:async()=>{calls.push(['loadCloud']);if(opts.failCloud)throw Error('Cloud failed');},
    api:async(action,payload,auth)=>{calls.push(['api',action,payload,auth]);if(action==='roomInfo')return {room:{id:payload.id}};if(action==='studentResult')return {result:{id:payload.resultId}};if(action==='game')return {game:{id:payload.id,invitedName:'Guest'}};throw Error(action);}
  });
  return {controller,calls,state,runtime,location};
}
test('returning Adventure students enter the map without loading Word Hunter or Welcome',async()=>{
  const adventurer={...student,experience:{language:'vi'},adventure:{active:true,guideSeen:true}};
  for(const path of ['/','/login','/exams','/exam-library','/exams/']){
    const f=startupFixture(path,adventurer,'',{welcome:true});
    await f.controller.open();
    assert.deepEqual(f.calls.map(x=>x[0]),['clearWelcome','openStudentAdventure'],path);
  }
  const fresh=startupFixture('/login',{...student,adventure:{active:true}},'',{welcome:true});
  await fresh.controller.open();
  assert.deepEqual(fresh.calls.map(x=>x[0]),['showStudentWelcome']);
  const classic=startupFixture('/login',{...adventurer,adventure:{active:false}});
  await classic.controller.open();
  assert.deepEqual(classic.calls.map(x=>x[0]),['loadStudentLibrary']);
  for(const [path,search,action] of [
    ['/','?game=g','lobby'],['/','?room=r','roomLobby'],
    ['/reading-studio','?classAssignment=A','showReading'],['/settings','','student'],
    ['/exams/g/result','?attempt=a','reviewPage']
  ]){
    const f=startupFixture(path,adventurer,search);
    await f.controller.open();
    assert.equal(f.calls.at(-1)[0],action,path+search);
    assert.ok(!f.calls.some(x=>x[0]==='openStudentAdventure'));
  }
});

test('startup runs staff-only workspace loading prior to feature mounts and preserves class host flow',async()=>{
  const staff=startupFixture('/reading-studio/room/room42',teacher,'?host=1');
  await staff.controller.open();
  assert.deepEqual(staff.calls.map(x=>x[0]),['loadCloud','showReading']);
  assert.equal(staff.calls[1][2].host,true);
  const guest=startupFixture('/reading-escape-room/room/room42',null);
  await guest.controller.open();
  assert.deepEqual(guest.calls.map(x=>x[0]),['showReading']);
  const classroom=startupFixture('/classroom',teacher,'?classWordHost=room42');
  await classroom.controller.open();
  assert.deepEqual(classroom.calls.map(x=>x[0]),['loadCloud','url','teacher','api','openRoomBoard']);
  assert.equal(classroom.state.page,'classroom');
  const failed=startupFixture('/decision-making',teacher,'',{failCloud:true});
  await failed.controller.open();assert.deepEqual(failed.calls.map(x=>x[0]),['loadCloud','workspaceUnavailable']);
});

test('startup redirects protected roles, opens Word Hunter attempts and keeps guest/offline paths',async()=>{
  const denied=startupFixture('/admin/feedback',student);
  await denied.controller.open();
  assert.equal(denied.location.pathname,'/exams');
  assert.match(denied.runtime.notice,/Students only/);
  assert.deepEqual(denied.calls.map(x=>x[0]),['url','loadStudentLibrary']);
  const login=startupFixture('/reading-studio',null,'?classAssignment=42');
  await login.controller.open();
  assert.deepEqual(login.calls[0],['return','/reading-studio?classAssignment=42']);
  assert.equal(login.calls.at(-1)[0],'login');
  const result=startupFixture('/exams/g/result',student,'?attempt=attempt_1');
  await result.controller.open();
  assert.deepEqual(result.calls.map(x=>x[0]),['syncStudentExp','api','prepareStudentReview','reviewPage']);
  assert.equal(result.state.studentResultView,true);
  const live=startupFixture('/',null,'?room=r42');
  await live.controller.open();
  assert.deepEqual(live.calls[0],['api','roomInfo',{id:'r42'},false]);
  assert.equal(live.calls[1][0],'roomLobby');
  const local=startupFixture('/',null,'?game=local',{runtime:{online:false}});
  await local.controller.open();assert.equal(local.calls[0][0],'lobby');assert.equal(local.calls[0][1].id,'local');
  const malformed=startupFixture('/exams/%ZZ/take',student);
  await malformed.controller.open();assert.match(malformed.calls.at(-1)[1],/Game unavailable/);
});

test('feature mounts preserve assignment query, role shell and room/attempt options',async()=>{
  const state={},calls=[],app={};
  const user=student,authSession={user},location=loc('/decision-making','?classAssignment=A%20B&content=q%2F1');
  const history={replaceState:(_,__,dest)=>calls.push(['url',dest])};
  const lifecycle={leave(){},enter:(name,element,options)=>{calls.push([name,element,options]);return Promise.resolve(true);}};
  const ctl=featureNavigation.create({state,app,$:s=>s,api:()=>{},authSession,runtime:{decoderEnabled:true},
    teacher:()=>calls.push(['teacher']),student:()=>calls.push(['student']),clearProgressRefresh(){},stop(){},
    copy(){},modal(){},script(){},location,history,lifecycle});
  await ctl.showDecision();
  assert.equal(state.studentPage,'decision');
  assert.equal(calls[0][1],'/decision-making?classAssignment=A%20B&content=q%2F1');
  assert.equal(calls.at(-1)[2].assignment,'A B');
  assert.equal(calls.at(-1)[2].content,'q/1');
  await ctl.showReading('escape',{roomId:'room1',host:false});
  assert.equal(state.studentPage,'readingEscape');
  assert.equal(calls.at(-1)[2].roomId,'room1');
  authSession.user=teacher;await ctl.showScanningZone(uuid);
  assert.equal(state.page,'scanning');
  assert.equal(calls.at(-1)[2].teacher,true);
  assert.equal(calls.at(-1)[2].levelId,uuid);
  authSession.user=null;location.search='?host=1';await ctl.showScanningRoom(uuid);
  assert.match(app.innerHTML,/id="scanningRoom"/);
  assert.equal(calls.at(-1)[2].host,true);
});

test('action registry routes all aliases once, preserves lookup/sync order and surfaces errors',async()=>{
  const events=[];
  const act=registry.create([{play:async args=>events.push(['handler',args.a,args.id,args.scope,args.g.title])},{fail:()=>{throw Error('failed');}}],
    {findGame:id=>{events.push(['lookup',id]);return {title:'Game'};},syncForm:()=>events.push(['sync']),notify:e=>events.push(['error',e])});
  await act.handleClick({target:{closest:()=>({dataset:{act:'play',id:'id1'}})}});
  assert.deepEqual(events,[['lookup','id1'],['sync'],['handler','play','id1','draft','Game']]);
  await act.dispatch({dataset:{act:'fail'}});assert.deepEqual(events.at(-1),['error','failed']);
  await act.dispatch({dataset:{act:'unknown'}});assert.deepEqual(events.at(-1),['sync']);
  assert.throws(()=>registry.create([{x(){}},{x(){}}],{}),/Duplicate action/);
  assert.throws(()=>registry.create([{x:1}],{}),/Invalid action/);
});

test('delegated action names are registered exactly once',()=>{
  const names=['navigation-actions','archive-actions','staff-actions','progress-controller','authoring-actions','catalog-actions','live-room-controller','play-actions','account-actions'];
  const maps=names.map(name=>{const instance=require('../public/controllers/'+name+'.js').create({});return instance.actions||instance;});
  const actual=registry.create(maps,{}).actionNames().sort();
  const expected='roomremovestudent onlinetimesummary deleteaccount adventure studentexperience nav librarycategory studentdecoder studentbattlefield studentdecision studentreadingstudio studentreadingescape studentscanning studentprofile studentmilestones studentsettings studentfeedback refreshfeedback morefeedback feedbackimage studenthistory morehistory studentstars starmode unstarvocab unstarstudent studentclassroom studentknowledge knowledge-book knowledge-edit knowledge-books knowledge-chapter knowledge-lesson knowledge-search knowledge-clear-search refreshprogress staffinvite refreshadmin toggleadminowned deleteattempt progressreview mode setup importai practice new generate extract mark unmark manual editq delq addoption removeoption closemodal selectall deselect addsource editsource delsource savegame publish publishshare preview demo playgame editgame duplicate pin rename togglepub assignlibrary deletegame designroom createroom openlastroom launchroom fullscreenroom revealroom cancelreveal confirmreveal hidepodium copyroom sharegame copylink invite qr backup studentlibrary takeactivity logout backteacher motion start answer studycontinue reward togglemotion lobby star starfilter replaywrong vocabexport mistakeexport refreshreadingresults'.split(' ').sort();
  assert.deepEqual(actual,expected);
  assert.equal(actual.length,106);
});

function controllerInBrowser(name,globals={}){
  const ctx=vm.createContext({window:{},...globals});
  vm.runInContext(fs.readFileSync(require.resolve('../public/controllers/'+name+'.js'),'utf8'),ctx);
  return Object.values(ctx.window).find(v=>typeof v?.create==='function');
}
test('delegated student clicks enforce staff guard, keep history and route feature aliases',async()=>{
  const events=[],state={},authSession={user:student},runtime={};
  const ctl=controllerInBrowser('navigation-actions',{history:{replaceState:(_,__,dest)=>events.push(dest)},location:{}});
  const a=ctl.create({state,authSession,runtime,student:()=>events.push('student'),teacher:()=>events.push('teacher'),showReading:mode=>events.push(mode),showScanningZone:()=>events.push('scanning')});
  await a.nav({id:'admin'});assert.match(runtime.notice,/Students can only/);assert.deepEqual(events,['student']);
  await a.studentsettings({});assert.equal(state.studentPage,'settings');assert.deepEqual(events.slice(-2),['/settings','student']);
  await a.studentreadingstudio({a:'studentreadingstudio'});await a.studentreadingescape({a:'studentreadingescape'});
  assert.deepEqual(events.slice(-2),['studio','escape']);
  authSession.user=teacher;await assert.rejects(a.nav({id:'feedback'}),/Admin access required/);
});

test('catalog assignment keeps protected games and serializes assignments, and player aliases retain game state',async()=>{
  const calls=[],state={page:'library'},authSession={user:teacher,snapshot:()=>({id:1}),isCurrent:()=>true};
  const protectedGame={id:'p',adminOwned:true,published:false},g={id:'g',published:false,studentLibrary:false};
  const pendingAssignments=new Set();
  const a=require('../public/controllers/catalog-actions.js').create({state,authSession,runtime:{online:true},
    pendingAssignments,teacher:()=>calls.push('teacher'),$:(s)=>s,notify:m=>calls.push(m),loadCloud:async()=>calls.push('load'),
    workspace:{enqueue:async cb=>cb({request:async(action,payload)=>calls.push([action,payload])})}});
  await a.assignlibrary({id:'p',g:protectedGame});assert.equal(protectedGame.published,false);assert.deepEqual(calls,[]);
  await a.assignlibrary({id:'g',g});assert.equal(g.studentLibrary,true);assert.equal(g.published,true);assert.equal(pendingAssignments.size,0);
  assert.deepEqual(calls[1],['setStudentAssignment',{id:'g',assigned:true}]);
  const gameState={game:g,preview:false,studentConfig:{motion:'floating',practice:'mixed'},playing:{studyQuestion:true}};
  const plays=[],p=require('../public/controllers/play-actions.js').create({state:gameState,readStudent(){},lobby:(...args)=>plays.push(args),renderArena:()=>plays.push('render'),nextQuestion:p=>plays.push(p)});
  await p.practice({id:'synonym'});assert.equal(gameState.studentConfig.practice,'synonym');
  await p.togglemotion({});assert.equal(gameState.studentConfig.motion,'static');
  const b={};await p.studycontinue({b});await p.studycontinue({b});
  assert.equal(b.disabled,true);assert.equal(gameState.playing.nextPending,true);assert.equal(plays.filter(x=>x===gameState.playing).length,1);
});

test('progress controller owns filtering, pagination, live results and reset',async()=>{
  const calls=[],listeners={},nodes=Object.fromEntries(['#progressRows','#progressName','#progressGame','#progressStatus','#progressMode','#progressSummary','#readingProgressDetails'].map(k=>[k,{value:'',style:{},innerHTML:'',textContent:''}]));
  nodes['#progressMode'].value='exam';
  let generation=1;
  const authSession={user:teacher,hasCredential:()=>true,snapshot:()=>generation,isCurrent:g=>g===generation};
  const ctl=progress.create({$:s=>nodes[s],esc:String,duration:String,runtime:{online:true},authSession,modes:{exam:'Word Hunter',scan:'Scanning Zone'},getPage:()=> 'progress',document:{hidden:true,addEventListener:(n,h)=>listeners[n]=h},modal(){},notify(){},teacher(){},
    api:async(action,payload)=>{calls.push([action,payload]);if(action==='onlineProgress')return {attempts:[{id:payload.before?'a2':'a1',gameId:payload.before?'g2':'g1',title:'Words',name:payload.before?'Bea':'Alex',status:'finished',started:1,attempts:4,wrong:1,index:4,total:4}],before:payload.before?null:'next'};if(action==='readingLiveResults')return {results:[{name:'Live Student',title:'Reading',score:3,count:4,wrong:1,answered:4,seconds:10,submittedAt:1,roomId:'r1'}]};throw Error(action);}
  });
  ctl.install();await ctl.refreshOnlineProgress();
  assert.deepEqual(calls.map(x=>x[1].before),[undefined,'next']);
  assert.match(nodes['#progressRows'].innerHTML,/Alex/);assert.match(nodes['#progressRows'].innerHTML,/Bea/);
  nodes['#progressName'].value='bea';listeners.input({target:{id:'progressName'}});
  assert.doesNotMatch(nodes['#progressRows'].innerHTML,/Alex/);assert.match(nodes['#progressRows'].innerHTML,/Bea/);
  await ctl.loadReadingLiveResults();assert.match(ctl.onlineProgressPage(),/Live Student/);
  generation++;ctl.reset();assert.doesNotMatch(ctl.onlineProgressPage(),/Live Student/);
});

test('Live Room controller preserves creation payload and ignores board responses from closed rooms',async()=>{
  const calls=[],pending=[],timers=[],nodes={};
  for(const [id,value] of Object.entries({roomPractice:'mixed',roomMotion:'floating',roomSpeed:'Fast',roomSound:true,roomMascot:false})){
    nodes['#'+id]={value,checked:value};
  }
  const focus=()=>{},panel={setAttribute(){},querySelector:()=>({})},view={classList:{add(){}},querySelector:s=>s==='.modal'?panel:{setAttribute(){}}};
  nodes['#roomBoardRows']={innerHTML:'',closest:()=>null};nodes['#roomStatus']={textContent:''};
  nodes['[data-act=revealroom]']={dataset:{},focus};nodes['[data-act=launchroom]']={};
  const C=controllerInBrowser('live-room-controller',{URL,setTimeout:()=>{timers.push(1);return timers.length;},clearTimeout(){}});
  let ctl;
  const fakeBoard=class {constructor(){this.versions={}}apply(r){return r.board}};
  ctl=C.create({$:s=>nodes[s],api:async(action,payload,auth)=>{
    calls.push([action,payload,auth]);if(action==='createRoom')return {room:{id:'r1',title:'First'}};if(action==='roomBoard')return new Promise(resolve=>pending.push(resolve));throw Error(action);
  },store(){},teacher(){},esc:String,duration:String,allowedModes:()=>['mixed'],practiceLabels:{mixed:'Mixed'},modal:()=>view,closemodal:()=>ctl.close(),Board:fakeBoard,location:{href:'https://reasy.example.invalid/'},document:{hidden:false,fullscreenEnabled:true,addEventListener(){}}});
  const b={};await ctl.actions.createroom({b,id:'g1'});
  assert.equal(b.disabled,false);
  assert.equal(calls[0][0],'createRoom');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])),{gameId:'g1',practice:'mixed',motion:'floating',speed:'Fast',sound:true,mascot:false});
  assert.equal(calls[1][1].id,'r1');ctl.close();ctl.openRoomBoard({id:'r2',title:'Second'});
  assert.equal(calls.at(-1)[1].id,'r2');
  const board=name=>({room:{started:true,revealed:true},board:[{id:'s',name,status:'finished',score:4,first:100,accuracy:100,done:1,total:1,seconds:1}]});
  pending[1](board('New room student'));await new Promise(r=>setImmediate(r));
  pending[0](board('Old room student'));await new Promise(r=>setImmediate(r));
  assert.match(nodes['#roomBoardRows'].innerHTML,/New room student/);
  assert.doesNotMatch(nodes['#roomBoardRows'].innerHTML,/Old room student/);
  ctl.close();
});

// Run the real online start handler with browser dependencies stubbed, rather
// than only testing the router helper. This catches unbound references after
// module extraction and checks that the existing API contract is preserved.
test('Word Hunter starts online practice, invite links, assignments and retries', async () => {
  const source = fs.readFileSync(require('node:path').join(__dirname,'../public/app.js'),'utf8');
  const start = source.indexOf('async function startGame(');
  const end = source.indexOf('\nlet studentStars',start);
  assert.ok(start>=0&&end>start,'startGame handler must be present');
  const handler=source.slice(start,end);
  const scenarios=[
    {search:'',only:null,invite:null},
    {search:'?invite=class-code',only:null,invite:'class-code'},
    {search:'?classAssignment=assignment-42',only:null,invite:null,assignment:'assignment-42'},
    {search:'?invite=class-code&classAssignment=assignment-42',only:['q2'],invite:'class-code',retry:'result-42'}
  ];
  for(const practice of ['mixed','synonym','antonym','paraphrase'])
  for(const motion of ['floating','static'])
  for(const studyMode of [false,true])
  for(const scenario of scenarios){
    const calls=[],notices=[];
    let rendered=0;
    const location={pathname:'/exams/g1/take',search:scenario.search};
    const context=vm.createContext({
      location, URLSearchParams, router, route:()=>router.gameId(location),
      authSession:{user:student}, accountDisplayName:()=> 'Test Student',
      studentConfig:{name:'',practice,studyMode,motion},
      game:{id:'g1'}, lastResult:{id:'result-42'},preview:false,playing:null,
      runtime:{online:true},readStudent(){},stop(){},notify:m=>notices.push(m),
      api:async(...args)=>{calls.push(args);return {state:{status:'active'},session:'session-42',question:{id:'q1'}};},
      renderArena(){rendered++;}
    });
    vm.runInContext(handler,context);
    await context.startGame(scenario.only);
    assert.deepEqual(notices,[],scenario.search);
    assert.equal(calls.length,1,scenario.search);
    const [action,payload,auth]=calls[0];
    assert.equal(action,'start');
    assert.equal(auth,true);
    assert.equal(payload.id,'g1');
    assert.equal(payload.name,'Test Student');
    assert.equal(payload.practice,practice);
    assert.equal(payload.studyMode,studyMode);
    assert.equal(payload.invite,scenario.invite);
    assert.equal(payload.classAssignmentId,scenario.assignment);
    assert.equal(payload.retryResultId,scenario.retry);
    assert.equal(rendered,1);
    assert.equal(context.playing.cloud,true);
    assert.equal(context.playing.session,'session-42');
  }
});

test('Word Hunter Live joins and starts with the room session for guests and students', async()=>{
  const source=fs.readFileSync(require('node:path').join(__dirname,'../public/app.js'),'utf8');
  const handler=source.slice(source.indexOf('async function registerLivePlayer('),source.indexOf('function watchLivePlayer('));
  for(const signed of [false,true]){
    const calls=[];
    const ctx=vm.createContext({
      $:()=>({}),studentConfig:{name:'Test'},roomJoinSession:null,roomGuestToken:null,
      authSession:{hasCredential:()=>signed},sessionStorage:{getItem:()=>null,setItem(){}},
      guestRoomKey:id=>id,window:{},game:null,playing:null,renderArena(){},
      showRoomJoinError:(_,error)=>{throw error;},
      api:async(action,data,auth)=>{
        calls.push(action);
        assert.equal(auth,signed);
        assert.equal(data.roomId,'room1');
        if(action==='joinRoom')return {room:{started:true},session:'s1',guestToken:signed?null:'guest'};
        assert.equal(data.session,'s1');
        assert.equal(data.guestToken,signed?null:'guest');
        return {settings:{sound:false},state:{},session:'s1',question:{id:'q1'}};
      }
    });
    vm.runInContext(handler,ctx);
    await ctx.registerLivePlayer('room1');
    assert.deepEqual(calls,['joinRoom','start']);
    assert.equal(ctx.playing.liveRoom,true);
    assert.equal(ctx.playing.question.id,'q1');
  }
});
