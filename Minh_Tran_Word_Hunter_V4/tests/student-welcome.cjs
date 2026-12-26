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
