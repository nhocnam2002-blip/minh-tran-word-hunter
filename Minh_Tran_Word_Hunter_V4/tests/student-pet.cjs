'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const createPet=require('../shared/student-pet.cjs');
const createProgress=require('../shared/student-progress.cjs');

function fixture(){
  const rows=new Map();
  const rewards={level:4,peakLevel:4,coins:100,food:{kibble:1,jerky:1,soup:1,pate:1,shrimp:1}};
  let now=2_000_000_000_000;
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  const pet=createPet({
    auth:{requireUser:async (event,roles)=>roles.includes(event.role)?{sub:event.id}:fail('Forbidden',403)},
    fail,consumeBudget:async()=>{},progress:async()=>rewards,now:()=>now,
    db:async (table,query,method,body)=>{
      assert.equal(table,'wh_workspace');
      const params=new URLSearchParams(query);
      const key=params.get('id')?.slice(3)||body?.id;
      const old=rows.get(key);
      if(method==='PATCH'&&'eq.'+old?.revision!==params.get('data->>revision'))return [];
      if(method==='POST'&&old)return [];
      if(method)rows.set(key,structuredClone(body.data));
      return rows.has(key)?[{id:key,data:structuredClone(rows.get(key))}]:[];
    }
  });
  const student={role:'student',id:'one'};
  return {rewards,pet,student,moveTime:ms=>{now+=ms;},call:(operation,target)=>pet(student,operation?{operation,target}:null)};
}

test('student access, level gifts, hunger and feeding survive separate visits',async()=>{
  const {call,rewards,moveTime,pet}=fixture();
  await assert.rejects(pet({role:'teacher'},null),{status:403});
  assert.equal((await call()).unlocked,false);
  await assert.rejects(call('feed','kibble'),{status:403});
  rewards.peakLevel=5;
  const opened=await call();
  assert.deepEqual(opened.gifts,['cow']);
  assert.deepEqual((await call()).gifts,[]);
  assert.equal(opened.active,'cow');
  assert.equal(opened.cats.cow.pet.hungryIn,86_400_000);
  assert.equal(opened.cats.tiger.pet,null);
  moveTime(86_400_001);
  assert.equal((await call()).cats.cow.pet.hungryIn,0);
  const fed=await call('feed','kibble');
  assert.equal(fed.cats.cow.pet.meals,1);
  assert.equal(fed.cats.cow.pet.hungryIn,86_400_000);
  assert.equal(fed.food.kibble,0);
  await assert.rejects(call('feed','kibble'),{status:409});
  rewards.peakLevel=80;
  const gifted=await call();
  assert.deepEqual(gifted.gifts,['tiger','chubby']);
  assert.ok(gifted.cats.tiger.pet);
  assert.ok(gifted.cats.chubby.pet);
  assert.equal(gifted.coins,100);
  const boughtHouse=await call('buy','house');
  assert.equal(boughtHouse.placed.house,true);
  assert.equal((await call('play','house')).cats.cow.pet.plays,1);
  assert.equal((await call('place','house')).placed.house,false);
  assert.equal((await call()).placed.house,false);
  assert.equal((await pet({role:'student',id:'two'},null)).food.kibble,1);
});

test('concurrent purchases and feeding cannot overdraw a shared inventory',async()=>{
  const {call,rewards}=fixture();
  rewards.peakLevel=5;
  const purchases=await Promise.allSettled([call('buy','tiger'),call('buy','chubby')]);
  assert.equal(purchases.filter(result=>result.status==='fulfilled').length,1);
  const saved=await call();
  assert.equal(saved.coins,saved.cats.tiger.pet?40:0);
  const meals=await Promise.allSettled([call('feed','shrimp'),call('feed','shrimp')]);
  assert.equal(meals.filter(result=>result.status==='fulfilled').length,1);
  assert.equal((await call()).cats.cow.pet.meals,1);
  await assert.rejects(call('buy','constructor'),{status:400});
});

test('EXP reports pending gifts without adopting, including a peak followed by a loss',async()=>{
  const user={sub:'owner',role:'student'};
  const owned={};
  let count=12,reads=0;
  const account=createProgress({
    auth:{requireUser:async()=>user},consumeBudget:async()=>{},
    db:async(table,query)=>{
      if(table==='wh_results')return Array.from({length:count},(_,i)=>({
        userId:user.sub,gameId:String(i),total:1,accuracy:100,attempts:1,completed:true,at:i+1
      }));
      if(query.startsWith('id=eq.student-pet-')){
        assert.match(query,/^id=eq\.student-pet-owner&/);
        reads++;
        return [{cats:owned}];
      }
      if(query.includes('like.battle-room-'))return [{kind:'Friendly',status:'finished',finishedAt:1000,
        players:[{id:user.sub,team:1},{id:'other',team:2}],winner:2}];
      return [];
    }
  }).account;
  assert.equal((await account({})).petGifts,undefined);
  assert.equal(reads,0);
  const result=await account({},true);
  assert.equal(result.totalExp,165);
  assert.equal(result.level,4);
  assert.deepEqual(result.petGifts,['cow']);
  owned.cow={adoptedAt:100};
  assert.deepEqual((await account({},true)).petGifts,[]);
  user.demoStudent=true;
  owned.tiger={adoptedAt:200};
  assert.deepEqual((await account({},true)).petGifts,['chubby']);
  count=2;user.demoStudent=false;
  assert.deepEqual((await account({},true)).petGifts,[]);
});

test('Pet counts completions by source and awards one coin per Battlefield win',async()=>{
  const student='student-one';
  const row={userId:student};
  const room={kind:'Friendly',status:'finished',players:[{id:student,team:1,score:1},{id:'opponent',team:2,score:0}]};
  const db=async (table,query)=>{
    if(table==='wh_results')return [{...row,total:10,attempts:10,completed:true,gameId:'g',accuracy:100}];
    if(query.includes('like.scan-progress-'))return [{...row,wrong:0}];
    if(query.includes('like.decoder-attempt-'))return [{id:'decoder-attempt-1'}];
    if(query.includes('like.reading-attempt-'))return [
      {...row,mode:'studio',score:1,count:1,answers:['answer']},
      {...row,mode:'escape',index:1,count:1,wrong:2},
      {...row,mode:'escape',index:0,count:1}
    ];
    if(query.includes('like.battle-room-'))return [room,{...room,kind:'Tournament',winner:1},{...room,winner:2},{...room,winner:0}];
    return [];
  };
  const result=await createProgress({db}).petProgress(student);
  assert.deepEqual(result.food,{kibble:1,jerky:1,soup:1,pate:1,shrimp:1});
  assert.equal(result.coins,2);
});
