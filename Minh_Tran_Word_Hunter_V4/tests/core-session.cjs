'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Session = require('../public/core/session.js');
const ApiClient = require('../public/core/api-client.js');
const AppState = require('../public/core/app-state.js');
const Workspace = require('../public/core/workspace-store.js');

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
const student = {sub:'s1', role:'student', email:'first@example.invalid'};
const other = {sub:'s2', role:'student', email:'second@example.invalid'};
const teacher = {sub:'t1', role:'teacher', email:'teacher@example.invalid'};
function fixture({local = {}, tab = {}, pathname = '/reading-studio', search = '?classAssignment=one'} = {}) {
  const persistent = storage(local), transient = storage(tab), routes=[];
  const location = {pathname, search};
  const history = {replaceState(_, __, url) { routes.push(url); }};
  const load = (key, fallback) => {
    try { return JSON.parse(persistent.getItem('wh_'+key)) ?? fallback; } catch { return fallback; }
  };
  const store = (key, value) => persistent.setItem('wh_'+key, JSON.stringify(value));
  const session = Session.create({load,store,local:persistent,tab:transient,location,history});
  return {session,persistent,transient,routes,load,store,location,history};
}
const response = (value, status=200) => ({ok:status>=200&&status<300,status,json:async()=>value});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}

test('remembered and tab-only login preserve storage, return URL, and same-account welcome marker', async()=>{
  const f=fixture({tab:{wh_return_to:'/reading-studio?classAssignment=one'}});
  f.session.acceptAuthentication({user:student},true);
  assert.equal(f.persistent.getItem('wh_token'),JSON.stringify('cookie'));
  assert.equal(f.transient.getItem('wh_session'),null);
  assert.equal(f.session.shouldShowWelcome(),true);
  assert.deepEqual(f.routes,['/reading-studio?classAssignment=one']);
  assert.equal(f.transient.getItem('wh_return_to'),null);
  assert.equal(await f.session.restore(async()=>({user:{...student}})),'restored');
  assert.equal(f.session.shouldShowWelcome(),true);
  f.session.clearWelcome();
  assert.equal(f.session.shouldShowWelcome(),false);
  assert.equal(f.session.accountDisplayName(),'first');

  f.session.acceptAuthentication({user:other},false);
  assert.equal(f.persistent.getItem('wh_token'),null);
  assert.equal(f.transient.getItem('wh_session'),'cookie');
  assert.equal(f.session.shouldShowWelcome(),true);
  f.session.acceptAuthentication({user:teacher},false);
  assert.equal(f.session.shouldShowWelcome(),false);
  f.session.clear();
  assert.equal(f.session.hasCredential(),false);
  assert.equal(f.session.user,null);
  assert.equal(f.transient.getItem('wh_session'),null);
});

test('legacy session upgrade preserves remember choice; a cookie session uses only its sentinel header',async()=>{
  for(const remembered of [true,false]){
    const f=fixture(remembered?{local:{wh_token:JSON.stringify('legacy-fixture')}}:{tab:{wh_session:'legacy-fixture'}});
    const calls=[];
    const api=ApiClient.create({session:f.session,hostname:'reasy.example.invalid',transport:async(path,request)=>{
      calls.push({path,request});return response({session:true,user:teacher});
    }});
    assert.equal(await f.session.restore(api),'restored');
    assert.equal(calls[0].request.headers.Authorization,'Bearer legacy-fixture');
    assert.equal(calls[0].request.credentials,'same-origin');
    assert.equal(calls[0].path,'/api');
    await api('load',{},true);
    assert.equal(calls[1].request.headers['X-Reasy-Session'],'1');
    assert.equal(calls[1].request.headers.Authorization,undefined);
    assert.equal(remembered?f.persistent.getItem('wh_token'):f.transient.getItem('wh_session'),remembered?JSON.stringify('cookie'):'cookie');
  }
});

test('API keeps the Netlify route, POST payload, anonymous requests and status errors',async()=>{
  const f=fixture();
  const calls=[];
  const api=ApiClient.create({session:f.session,hostname:'test.netlify.app',transport:async(path,request)=>{
    calls.push({path,request});return response({error:'Permission required'},403);
  }});
  await assert.rejects(api('signup',{email:'test@example.invalid',remember:false}),{status:403,message:'Permission required'});
  assert.equal(calls[0].path,'/.netlify/functions/api');
  assert.equal(calls[0].request.method,'POST');
  assert.deepEqual(calls[0].request.headers,{'Content-Type':'application/json'});
  assert.deepEqual(JSON.parse(calls[0].request.body),{action:'signup',email:'test@example.invalid',remember:false});
  const bad=ApiClient.create({session:f.session,hostname:'example.invalid',transport:async()=>({status:502,ok:false,json:async()=>{throw Error('bad JSON')}})});
  await assert.rejects(bad('config'),{status:502,message:'Server is unavailable.'});
});

test('only an active authenticated 401 expires a session and records the requested route',async()=>{
  const f=fixture();f.session.acceptAuthentication({user:student},true);
  let expired=0;
  const api=ApiClient.create({session:f.session,hostname:'example.invalid',transport:async()=>response({error:'Expired'},401),onExpired:()=>expired++});
  await assert.rejects(api('anonymous'),{status:401});
  assert.equal(f.session.user,student);
  await assert.rejects(api('studentLibrary',{},true),{status:401});
  assert.equal(expired,1);
  assert.equal(f.session.user,null);
  assert.equal(f.session.hasCredential(),false);
  assert.equal(f.transient.getItem('wh_return_to'),'/reading-studio?classAssignment=one');
  assert.deepEqual(f.routes,['/login?classAssignment=one']);
});

test('initial cookie restore missing account clears the session; network errors do not sign out',async()=>{
  const f=fixture({tab:{wh_session:'cookie'}});
  const failed=async()=>{throw Object.assign(Error('Offline'),{status:503});};
  await assert.rejects(f.session.restore(failed),{status:503});
  assert.equal(f.session.hasCredential(),true);
  const api=ApiClient.create({session:f.session,hostname:'example.invalid',transport:async()=>response({error:'Expired'},401)});
  assert.equal(await f.session.restore(api),'missing');
  assert.equal(f.session.hasCredential(),false);
  assert.equal(f.transient.getItem('wh_session'),null);
});

test('old success and 401 responses cannot call result handlers or expire a different account',async()=>{
  for(const status of [200,401]){
    const f=fixture();f.session.acceptAuthentication({user:student},true);
    const d=deferred();
    let expired=0,events=0;
    const api=ApiClient.create({session:f.session,hostname:'example.invalid',transport:()=>d.promise,onExpired:()=>expired++,onSuccess:()=>events++});
    const pending=api('studentLibrary',{},true);
    f.session.acceptAuthentication({user:other},false);
    d.resolve(response(status===200?{games:[]}:{error:'Old session'},status));
    await assert.rejects(pending,{code:'SESSION_CHANGED'});
    assert.equal(f.session.user,other);
    assert.equal(events,0);
    assert.equal(expired,0);
    assert.equal(f.transient.getItem('wh_session'),'cookie');
  }
});

test('an old legacy bearer 401 does not expire an upgraded cookie',async()=>{
  const f=fixture({local:{wh_token:JSON.stringify('legacy-fixture')}});
  const d=deferred();
  let expired=0;
  const api=ApiClient.create({session:f.session,hostname:'example.invalid',transport:async(_,request)=>{
    return JSON.parse(request.body).action==='me'?response({session:true,user:teacher}):d.promise;
  },onExpired:()=>expired++});
  const pending=api('load',{},true);
  await f.session.restore(api);
  d.resolve(response({error:'Old bearer'},401));
  await assert.rejects(pending,{status:401});
  assert.equal(f.session.user,teacher);
  assert.equal(f.session.snapshot().token,'cookie');
  assert.equal(expired,0);
});

test('late /me cannot overwrite a new sign-in; different server identity advances the account generation',async()=>{
  const f=fixture();f.session.acceptAuthentication({user:student},true);
  const d=deferred();
  const restoring=f.session.restore(()=>d.promise);
  f.session.acceptAuthentication({user:other},false);
  d.resolve({user:student});
  assert.equal(await restoring,'superseded');
  assert.equal(f.session.user,other);
  const before=f.session.snapshot();
  assert.equal(await f.session.restore(async()=>({user:teacher})),'changed');
  assert.equal(f.session.isCurrent(before),false);
  assert.equal(f.session.user,teacher);
});

test('feature config retains admin-only decoder, demo access and account view isolation',()=>{
  const state=AppState.create();
  state.applyConfig({online:true,ai:true,decoder:true,decoderAdminOnly:true});
  state.applyRole(student);
  assert.equal(state.online,true);assert.equal(state.ai,true);
  assert.equal(state.decoderEnabled,false);
  state.applyRole({...student,demoStudent:true});
  assert.equal(state.decoderEnabled,true);assert.equal(state.decoderPublic,false);
  state.applyRole({...teacher,role:'admin'});
  assert.equal(state.decoderEnabled,true);
  state.studentGames=[{id:'private'}];state.notice='private';
  state.clearAccountView();
  assert.deepEqual(state.studentGames,[]);assert.equal(state.notice,'');
  assert.equal(state.decoderEnabled,false);
  state.applyConfig({online:true,decoder:true,decoderAdminOnly:false});state.applyRole(student);
  assert.equal(state.decoderPublic,true);
});

function makeWorkspace(f, api, {online=true} = {}){
  const notices=[];
  const ws=Workspace.create({
    ...f, clone:structuredClone, seed:()=>({games:[{id:'g',title:'original'}],bank:[],sources:[]}),
    handbook:undefined,mergeHandbook:()=>false,mergeKnowledgeCatalog:()=>false,
    api,isOnline:()=>online,notify:message=>notices.push(message)
  });
  return {ws,notices};
}

test('workspace local demo keeps storage keys and cloud saves serialize immutable snapshots and revisions',async()=>{
  const f=fixture();f.session.acceptAuthentication({user:teacher},true);
  const local=makeWorkspace(f,()=>{throw Error('Local demo must not call API')},{online:false}).ws;
  local.data.games[0].title='local';
  await local.save();
  assert.equal(f.load('data',{}).games[0].title,'local');

  const first=deferred(),calls=[];
  const {ws}=makeWorkspace(f,async(action,payload)=>{
    calls.push({action,payload});
    if(action==='load')return {workspaceRevision:'r0',data:{games:[{id:'g',title:'cloud'}],bank:[],sources:[]}};
    if(action==='save'&&calls.length===2)return first.promise;
    return {workspaceRevision:'r2',owners:{g:'owner'}};
  });
  await ws.loadCloud();
  ws.data.games[0].title='first';
  const a=ws.save();
  ws.data.games[0].title='second';
  const b=ws.save();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,2);
  assert.equal(calls[1].payload.data.games[0].title,'first');
  assert.equal(calls[1].payload.workspaceRevision,'r0');
  first.resolve({workspaceRevision:'r1'});
  await Promise.all([a,b]);
  assert.equal(calls[2].payload.workspaceRevision,'r1');
  assert.equal(calls[2].payload.data.games[0].title,'second');
  assert.equal(ws.data.games[0].ownerId,'owner');
});

test('workspace write failures report once and allow a subsequent operation',async()=>{
  const f=fixture();f.session.acceptAuthentication({user:teacher},true);
  let calls=0;
  const {ws,notices}=makeWorkspace(f,async()=>{
    if(++calls===1)throw Error('Conflict');
    return {workspaceRevision:'r2'};
  });
  await assert.rejects(ws.save(),{message:'Conflict'});
  assert.deepEqual(notices,['Cloud save failed: Conflict']);
  await ws.save();
  assert.equal(calls,2);
});

test('old queued writes and in-flight workspace loads cannot affect the next account',async()=>{
  const f=fixture();f.session.acceptAuthentication({user:teacher},true);
  const pending=deferred(),load=deferred(),calls=[];
  const {ws,notices}=makeWorkspace(f,async(action,payload)=>{
    calls.push(action);
    if(action==='load')return load.promise;
    if(action==='save')return pending.promise;
    throw Error('Old queued mutation should never reach the API');
  });
  const oldLoad=ws.loadCloud();
  const oldSave=ws.save();
  const queued=ws.enqueue(scope=>scope.request('deleteGames',{ids:['g']}));
  const settled=Promise.allSettled([oldLoad,oldSave,queued]);
  await new Promise(resolve=>setImmediate(resolve));
  f.session.clear();ws.reset();f.session.acceptAuthentication({user:other},true);
  ws.data.games[0].title='new account';
  pending.resolve({workspaceRevision:'old-revision',owners:{g:'old-owner'}});
  load.resolve({workspaceRevision:'old-revision',data:{games:[{id:'old'}],bank:[],sources:[]}});
  const results=await settled;
  assert.deepEqual(results.map(x=>x.reason?.code),['SESSION_CHANGED','SESSION_CHANGED','SESSION_CHANGED']);
  assert.deepEqual(calls,['load','save']);
  assert.equal(ws.data.games[0].title,'new account');
  assert.equal(ws.data.games[0].ownerId,undefined);
  assert.deepEqual(notices,[]);
});

test('login view submits existing action and remember choice without owning session storage',async()=>{
  const source=fs.readFileSync(require.resolve('../public/role-ui.js'),'utf8');
  const elements={
    '#showLogin':{},'#showSignup':{},'#accountForm':{},
    '#accountEmail':{value:'test@example.invalid'},'#accountPassword':{value:'fixture-password'},'#remember':{checked:false}
  };
  const context=vm.createContext({window:{},document:{querySelector:selector=>elements[selector]||null}});
  vm.runInContext(source,context);
  const app={},calls=[],accepted=[],messages=[];
  context.window.WhRoleUI.login({app,cat:'cat',notify:value=>messages.push(value),
    api:async(action,payload)=>{calls.push({action,payload});return {session:true,user:student};},
    onAuthenticated:async(result,remember)=>accepted.push({result,remember})});
  const button={};
  await elements['#accountForm'].onsubmit({preventDefault(){},submitter:button});
  assert.equal(calls[0].action,'login');
  assert.equal(calls[0].payload.remember,false);
  assert.equal(accepted[0].remember,false);
  assert.equal(accepted[0].result.user,student);
  assert.equal(button.disabled,false);
  assert.deepEqual(messages,[]);
});

// Run the actual composition root with the served core modules and a mock
// browser/API. Feature view adapters are stubbed; backend-smoke covers the real API.
async function bootApp({user=null, pathname='/login', search='', remembered=false}={}){
  const app={innerHTML:'',querySelector:()=>null,addEventListener(){}};
  const persistent=storage(remembered?{wh_token:JSON.stringify('cookie')}:{});
  const transient=storage();
  const calls=[],views=[],listeners={};
  const toast={textContent:'',style:{}};
  const featureRoots=Object.fromEntries(['#readingApp','#scanningZone','#scanningRoom','#battlefieldApp','#decisionApp','#decisionRoom','#decoderApp'].map(id=>[id,{innerHTML:'',isConnected:true,querySelector:()=>null}]));
  const location={hostname:'reasy.example.invalid',protocol:'https:',pathname,search};
  const history={replaceState(_,__,value){
    const url=new URL(value,'https://reasy.example.invalid'+location.pathname+location.search);
    location.pathname=url.pathname;location.search=url.search;
  }};
  const mocks={
    addEventListener(){},
    WhVocabulary:{install(){},modes:{}},
    WhStarredReview:{install(){},mount(){}},
    WhScanningMatch:{},WhReadingVoice:{},WhReadingNotesExport:{},WhReadingReasoning:{},WhReadingPlan:{},WhReadingFull:{},
    WhPhraseLesson:{}, WhPhrase:{}, WhConfusedLesson:{}, WhWordEscape:{}, WhWordHub:{}, WhWordVault:{}, WhFamilyLesson:{}, WhWordLesson:{}, WhWordEvidence:{},
    WhDecoderRooms:{unmount(){},mount:()=>views.push({type:'rooms'})},
    WhDecoder:{unmount(){},mount:(_,options)=>views.push({type:'decoder',options})},
    WhScanningZone:{unmount(){},mount:(_,options)=>views.push({type:'scanning',options})},
    WhReading:{unmount(){},mount:(_,options)=>views.push({type:'reading',options})},
    WhDecision:{unmount(){},mount:(_,options)=>views.push({type:'decision',options})},
    WhBattlefield:{unmount(){},mount:(_,options)=>views.push({type:'battlefield',options})},
    WhStudentSettings:{mount:(_,options)=>views.push({type:'settings',options})},
    WhClassroom:{mount:(_,options)=>views.push({type:'classroom',options})},
    WhDashboard:{toggleButton:()=>'',navContent:(_,label)=>label},
    WhRoleUI:{
      libraryIcons:{},
      login:options=>views.push({type:'login',options}),
      student:options=>views.push({type:'student',options})
    },
    WhStudentWelcome:{language:()=> 'en',mount:(_,options)=>views.push({type:'welcome',options})}
  };
  const context=vm.createContext({
    window:mocks, document:{querySelector:selector=>selector==='#app'?app:selector==='#toast'?toast:featureRoots[selector]||null,addEventListener:(event,handler)=>{(listeners[event]??=[]).push(handler);},visibilityState:'hidden',hidden:true},
    localStorage:persistent,sessionStorage:transient,location,history,
    URL,URLSearchParams,console,matchMedia:()=>({matches:false}),
    setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},cancelAnimationFrame(){},
    fetch:async(path,request)=>{
      const body=JSON.parse(request.body);calls.push({path,body,headers:request.headers});
      const actions={
        config:{online:true,ai:false,decoder:true,decoderAdminOnly:true},
        me:{user,session:true},
        load:{data:{games:[],sources:[],bank:[]},workspaceRevision:'r1'},
        adminDashboard:{users:[],counts:{},growth:[]},
        studentLibrary:{games:[{id:'syn1',title:'Words',type:'synonym'}]},
        studentExp:{level:0}
      };
      if(!Object.hasOwn(actions,body.action))throw Error('Unexpected action '+body.action);
      return response(actions[body.action]);
    }
  });
  const index=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
  const paths=[...index.matchAll(/<script src="\/([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]);
  for(const file of paths.filter(p=>p.startsWith('core/')||p.startsWith('controllers/')||p.startsWith('data/')||p.startsWith('word-hunter/')||p==='study-content.js')){
    vm.runInContext(fs.readFileSync(require.resolve('../public/'+file),'utf8'),context,{filename:file});
  }
  const source=fs.readFileSync(require.resolve('../public/app.js'),'utf8');
  vm.runInContext(source.replace(/;init\(\);\s*$/, ';window.boot=init();'),context,{filename:'app.js'});
  assert.ok(mocks.boot,'Actual app initiated boot');
  await mocks.boot;
  async function click(act,id){
    const button={dataset:{act,id}};
    const event={target:{closest:()=>button}};
    await Promise.all((listeners.click||[]).map(listener=>listener(event)));
    return button;
  }
  return {app,calls,views,location,persistent,transient,mocks,click,toast};
}

test('composition root restores student, teacher and admin routes through the shared API',async()=>{
  const st=await bootApp({user:student,pathname:'/exams',remembered:true});
  assert.equal(st.views.at(-1).type,'student');
  assert.equal(st.views.at(-1).options.email,student.email);
  assert.equal(st.views.at(-1).options.games[0].id,'syn1');
  assert.equal(st.views.at(-1).options.decoderEnabled,false);
  assert.ok(!st.calls.some(call=>call.body.action==='load'));
  const staff=await bootApp({user:teacher,remembered:true});
  assert.match(staff.app.innerHTML,/Teacher workspace/);
  assert.match(staff.app.innerHTML,/Teacher Studio/);
  assert.doesNotMatch(staff.app.innerHTML,/Admin dashboard/);
  const adm=await bootApp({user:{...teacher,role:'admin'},pathname:'/admin',remembered:true});
  assert.match(adm.app.innerHTML,/Admin workspace/);
  assert.match(adm.app.innerHTML,/Admin dashboard/);
  assert.match(adm.app.innerHTML,/Decoding Lab/);
  assert.ok(adm.calls.some(call=>call.body.action==='adminDashboard'));
  for(const f of [st,staff,adm]){
    assert.equal(f.calls[0].body.action,'config');
    assert.equal(f.calls[1].body.action,'me');
    assert.equal(f.calls[1].headers['X-Reasy-Session'],'1');
  }
});

test('composition root redirects protected deep links and resumes authenticated student welcome',async()=>{
  const f=await bootApp({user:student,pathname:'/reading-studio',search:'?classAssignment=one'});
  assert.equal(f.views.at(-1).type,'login');
  assert.equal(f.location.pathname,'/login');
  assert.equal(f.transient.getItem('wh_return_to'),'/reading-studio?classAssignment=one');
  await f.views.at(-1).options.onAuthenticated({user:student},false);
  assert.equal(f.views.at(-1).type,'welcome');
  assert.equal(f.location.pathname,'/reading-studio');
  assert.equal(f.transient.getItem('wh_session'),'cookie');
  assert.equal(f.transient.getItem('wh_student_welcome_pending'),student.email);
  assert.equal(f.persistent.getItem('wh_token'),null);
});


test('composition root dispatches real registered actions to the student and staff feature adapters',async()=>{
  const s=await bootApp({user:student,pathname:'/exams',remembered:true});
  await s.click('nav','admin');
  assert.match(s.views.at(-1).options.notice,/Students can only/);
  await s.click('studentsettings');
  assert.equal(s.location.pathname,'/settings');
  assert.equal(s.views.at(-1).type,'settings');
  await s.click('studentreadingstudio');
  assert.equal(s.views.at(-1).type,'reading');
  assert.equal(s.views.at(-1).options.mode,'studio');
  await s.click('studentreadingescape');
  assert.equal(s.views.at(-1).options.mode,'escape');
  await s.click('studentscanning');
  assert.equal(s.views.at(-1).type,'scanning');
  assert.equal(s.views.at(-1).options.teacher,false);
  await s.click('studentclassroom');
  assert.equal(s.views.at(-1).type,'classroom');
  const t=await bootApp({user:teacher,remembered:true});
  await t.click('nav','readingStudio');
  assert.equal(t.views.at(-1).type,'reading');
  assert.equal(t.views.at(-1).options.user.role,'teacher');
  await t.click('nav','classroom');
  assert.equal(t.location.pathname,'/classroom');
  assert.equal(t.views.at(-1).type,'classroom');
  await t.click('nav','feedback');
  assert.equal(t.toast.textContent,'Admin access required.');
});

test('Decoding Lab opens the room selector without legacy lessons for menu and old lesson links',async()=>{
  const user={...teacher,role:'admin'};
  const direct=await bootApp({user,pathname:'/decoding-lab',search:'?passage=old&attempt=old',remembered:true});
  const menu=await bootApp({user,pathname:'/admin',remembered:true});
  await menu.click('nav','decoder');
  for(const page of [direct,menu]){
    assert.match(page.app.innerHTML,/<div id="decoderApp"><\/div>/);
    assert.equal(page.views.at(-1).type,'rooms');
    assert.equal(page.views.some(view=>view.type==='decoder'),false);
    assert.equal(page.calls.some(call=>call.body.action.startsWith('decoder')),false);
  }
});
