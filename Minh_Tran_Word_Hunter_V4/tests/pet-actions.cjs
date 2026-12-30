'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const actions=require('../public/pet-actions.js');
const read=file=>fs.readFileSync(path.join(__dirname,'../public',file),'utf8');
const ids=items=>items.map(item=>item.id);

test('exact action thresholds and all crossed milestones use the same table',()=>{
 assert.deepEqual(actions.entries.map(({id,level})=>[id,level]),[
  ['pet',5],['drink',5],['sit',10],['lie',15],['groom',20],['run',25],['jump',30]
 ]);
 for(const {id,level} of actions.entries){
  assert.equal(actions.unlocked(id,level-1),false,id);
  assert.equal(actions.unlocked(id,level),true,id);
 }
 assert.deepEqual(ids(actions.between(4,5)),['pet','drink']);
 assert.deepEqual(ids(actions.between(5,25)),['sit','lie','groom','run']);
 assert.deepEqual(ids(actions.between(25,30)),['jump']);
 assert.deepEqual(ids(actions.between(30,28)),[]);
 assert.equal(actions.highestLevel({level:9,peakLevel:10}),10);
 assert.equal(actions.highestLevel({level:15}),15);
});

function celebrationFixture(){
 const values=new Map(),shown=[];
 let openPanel;
 const document={
  documentElement:{toggleAttribute(){}},querySelectorAll:()=>[],activeElement:null,
  createElement:()=>({setAttribute(){},addEventListener(event,callback){if(event==='cancel')this.cancel=callback;},showModal(){openPanel=this;shown.push(this.innerHTML);},close(){},remove(){}}),
  body:{append(){}}
 };
 const context=vm.createContext({window:{WhPetActions:actions},document});
 vm.runInContext(read('celebrations.js'),context);
 const api=context.window.WhCelebrations.create({
  load:(key,fallback)=>values.has(key)?values.get(key):fallback,
  store:(key,value)=>values.set(key,value),mascot:'',openPet(){}
 });
 return {api,values,shown,user:{sub:'student-one'},dismiss:()=>openPanel?.cancel({preventDefault(){}})};
}
test('level-up celebrations name newly unlocked actions, including a cat gift and crossed tiers',()=>{
 const {api,user,shown,dismiss}=celebrationFixture();
 api.update(user,{level:4,peakLevel:4,petGifts:[]},'vi');
 assert.equal(shown.length,0);
 api.update(user,{level:5,peakLevel:5,petGifts:['cow']},'vi',true);
 assert.match(shown.at(-1),/Mèo Bò Sữa/);
 assert.match(shown.at(-1),/Mèo đã mở khóa hành động mới/);
 assert.match(shown.at(-1),/Vuốt ve · Uống nước/);
 dismiss();
 api.update(user,{level:20,peakLevel:20,petGifts:[]},'en',true);
 assert.match(shown.at(-1),/Sit · Lie down · Groom/);
 dismiss();
 const count=shown.length;
 api.update(user,{level:20,peakLevel:20,petGifts:[]},'en',true);
 assert.equal(shown.length,count);
 api.update(user,{level:19,peakLevel:20},'en');
 api.update(user,{level:20,peakLevel:20},'en',true);
 assert.doesNotMatch(shown.at(-1),/New cat actions unlocked/);
});
test('existing students get a baseline; passive EXP in Pet can unlock an action and announce only once',()=>{
 const {api,user,shown,values,dismiss}=celebrationFixture();
 api.update(user,{level:9,peakLevel:15},'en');
 assert.equal(shown.length,0);
 assert.equal(values.get('pet-actions-level:student-one'),15);
 const room={level:20,peakLevel:20,cats:{cow:{pet:{}}},gifts:[]};
 api.room(user,'en',room,()=>{});
 assert.match(shown.at(-1),/New cat actions unlocked/);
 assert.match(shown.at(-1),/Groom/);
 const count=shown.length;
 api.room(user,'en',room,()=>{});
 assert.equal(shown.length,count);
 api.update(user,{level:20,peakLevel:20},'en');
 // An overlapping level-up response must keep an unread room unlock visible.
 assert.match(shown.at(-1),/Groom/);
 dismiss();
 api.update(user,{level:21,peakLevel:21},'en');
 assert.doesNotMatch(shown.at(-1),/New cat actions unlocked/);
 api.reset();
 api.update({sub:'student-two'},{level:9,peakLevel:9},'en');
 api.update({sub:'student-two'},{level:10,peakLevel:10},'en',true);
 assert.match(shown.at(-1),/New cat actions unlocked/);
 assert.match(shown.at(-1),/Sit/);
});

test('Pet renders unavailable buttons as disabled with requirements, and rejects a direct locked action',async()=>{
 const status={textContent:'',classList:{toggle(){}}};
 const root={isConnected:true,innerHTML:'',querySelector(selector){return selector==='[data-pet-status]'?status:null;}};
 const context=vm.createContext({window:{WhPetActions:actions,WhCoreUtils:{load:()=>true}},document:{createElement:()=>({})},clearTimeout});
 vm.runInContext(read('student-pet.js'),context);
 const state={level:9,peakLevel:10,unlocked:true,active:'cow',coins:0,items:{},shop:{},placed:{},foodEnergy:{},cats:{cow:{pet:{energy:100,hungryIn:1,nextReward:5,earnedExp:0,meals:0,plays:0}}}};
 let calls=0;
 const pet=context.window.WhPet.mount(root,{api:async()=>{calls++;return state;},user:{sub:'student'},language:'en'});
 await pet.refresh();
 const button=id=>root.innerHTML.match(new RegExp('<button[^>]*data-pet-op="'+id+'"[^>]*>.*?</button>'))?.[0];
 for(const id of ['pet','drink','sit'])assert.doesNotMatch(button(id),/disabled/);
 for(const [id,level] of [['lie',15],['groom',20],['run',25],['jump',30]]){
  assert.match(button(id),/disabled/);
  assert.match(button(id),new RegExp('Level '+level));
 }
 await root.onclick({target:{closest:selector=>selector==='[data-pet-op]'?{dataset:{petOp:'jump',petTarget:'cow'}}:null}});
 assert.equal(status.textContent,'Unlocks at level 30');
 assert.equal(calls,1);
 state.level=state.peakLevel=30;
 await pet.refresh();
 for(const {id} of actions.entries)assert.doesNotMatch(button(id),/disabled/);
});
