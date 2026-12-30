'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const createPet=require('../shared/student-pet.cjs');
const createProgress=require('../shared/student-progress.cjs');
const {petStatus}=require('../shared/pet-energy.cjs');
const sixHours=6*60*60*1000;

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
  return {rewards,pet,student,rows,now:()=>now,moveTime:ms=>{now+=ms;},call:(operation,target)=>pet(student,operation?{operation,target}:null)};
}

test('student access, level gifts, hunger and feeding survive separate visits',async()=>{
  const {call,rewards,moveTime,pet}=fixture();
  await assert.rejects(pet({role:'teacher'},null),{status:403});
  assert.equal((await call()).unlocked,false);
  await assert.rejects(call('feed','kibble'),{status:403});
  rewards.peakLevel=5;
  const opened=await call();
  assert.deepEqual(opened.gifts,['cow']);
  assert.equal(opened.peakLevel,5);
  assert.equal(opened.level,4);
  assert.deepEqual((await call()).gifts,[]);
  assert.equal(opened.active,'cow');
  assert.equal(opened.cats.cow.pet.hungryIn,86_400_000);
  assert.equal(opened.cats.cow.pet.energy,100);
  await assert.rejects(call('feed','kibble'),{status:409});
  assert.equal(opened.cats.tiger.pet,null);
  moveTime(86_400_001);
  assert.equal((await call()).cats.cow.pet.hungryIn,0);
  const fed=await call('feed','kibble');
  assert.equal(fed.cats.cow.pet.meals,1);
  assert.equal(fed.cats.cow.pet.hungryIn,sixHours-1);
  assert.equal(fed.cats.cow.pet.energy,25);
  assert.equal(fed.cats.cow.pet.earnedExp,9);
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
  const {call,rewards,moveTime}=fixture();
  rewards.peakLevel=5;
  const purchases=await Promise.allSettled([call('buy','tiger'),call('buy','chubby')]);
  assert.equal(purchases.filter(result=>result.status==='fulfilled').length,1);
  const saved=await call();
  assert.equal(saved.coins,saved.cats.tiger.pet?40:0);
  moveTime(sixHours);
  const meals=await Promise.allSettled([call('feed','shrimp'),call('feed','shrimp')]);
  assert.equal(meals.filter(result=>result.status==='fulfilled').length,1);
  assert.equal((await call()).cats.cow.pet.meals,1);
  await assert.rejects(call('buy','constructor'),{status:400});
});

test('energy ticks pay at the starting energy, including the exact reward boundaries',()=>{
  const at=2_000_000_000_000;
  for(const [energy,exp] of [[0,0],[39,0],[40,1],[59,1],[60,3],[79,3],[80,3],[81,5],[100,5]]){
    const pet={energyAt:at,energy};
    const before=petStatus(pet,at+sixHours-1);
    assert.equal(before.energy,energy);
    assert.equal(before.nextTickIn,1);
    assert.equal(before.nextReward,exp);
    assert.equal(before.earnedExp,0);
    const after=petStatus(pet,at+sixHours);
    assert.equal(after.energy,Math.max(0,energy-25));
    assert.equal(after.earnedExp,exp);
  }
  const legacy=petStatus({adoptedAt:at-20*sixHours,lastFedAt:at-2*sixHours},at);
  assert.equal(legacy.energy,50);
  assert.equal(legacy.earnedExp,8);
  const dormant=petStatus({adoptedAt:100},at);
  assert.equal(dormant.energy,0);
  assert.equal(dormant.earnedExp,0);
});

test('each meal restores only the chosen cat, up to 100, with a fixed six-hour clock',async()=>{
  for(const [food,energy] of Object.entries({kibble:25,jerky:40,soup:50,pate:70,shrimp:80})){
    const {call,rewards,moveTime,pet,student}=fixture();
    rewards.peakLevel=80;
    await call();
    moveTime(300*sixHours+3000);
    await call('select','tiger');
    await assert.rejects(pet(student,{operation:'feed',target:food,cat:'cow'}),{status:409});
    const fed=await call('feed',food);
    assert.equal(fed.cats.tiger.pet.energy,energy);
    assert.equal(fed.cats.tiger.pet.earnedExp,9);
    assert.equal(fed.cats.tiger.pet.nextTickIn,sixHours-3000);
    assert.equal(fed.cats.cow.pet.energy,0);
    assert.equal(fed.food[food],0);
    moveTime(sixHours-3000);
    assert.equal((await call()).cats.tiger.pet.energy,energy-25);
    const secondFood=food==='shrimp'?'pate':'shrimp';
    const second=await call('feed',secondFood);
    assert.equal(second.cats.tiger.pet.energy,Math.min(100,energy-25+fed.foodEnergy[secondFood]));
  }
});

test('offline awards count once across reads, feeding, leaderboard and chronological battle losses',async()=>{
  const {call,rewards,moveTime,rows,now}=fixture();
  rewards.peakLevel=80;
  await call();
  const start=now();
  const user={id:'one',sub:'one',role:'student'};
  const progress=createProgress({
    now,auth:{listUsers:async()=>[user]},consumeBudget:async()=>{},
    db:async(table,query)=>{
      if(table!=='wh_workspace')return [];
      if(query.includes('student-pet-'))return [{id:'student-pet-one',cats:rows.get('student-pet-one').cats}];
      if(query.includes('like.battle-room-')&&now()>start+sixHours)return [{
        kind:'Friendly',status:'finished',finishedAt:start+sixHours+1,
        players:[{id:'one',team:1},{id:'two',team:2}],winner:2
      }];
      return [];
    }
  });
  moveTime(sixHours);
  assert.equal((await progress.progress('one')).totalExp,15);
  moveTime(sixHours);
  assert.equal((await progress.progress('one')).totalExp,9);
  const fed=await call('feed','shrimp');
  assert.equal(fed.cats.cow.pet.energy,100);
  assert.equal(fed.cats.cow.pet.earnedExp,8);
  assert.equal(fed.cats.cow.pet.energyAwards,undefined);
  assert.equal((await progress.progress('one')).totalExp,9);
  moveTime(sixHours);
  assert.equal((await progress.progress('one')).totalExp,16);
  assert.equal((await progress.rankings(user)).mine.totalExp,16);
  assert.equal((await call()).cats.cow.pet.earnedExp,13);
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
  assert.equal(reads,1);
  const result=await account({},true);
  assert.equal(result.totalExp,165);
  assert.equal(reads,2);
  assert.equal(result.level,4);
  assert.equal(result.peakLevel,5);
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

test('cat mood follows quarter bars including partial refills',()=>{
 const window={};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../public/student-pet.js'),'utf8'),{window});
 assert.deepEqual([0,1,25,26,50,51,75,76,100].map(window.WhPet.mood),
  ['hungry','exhausted','exhausted','tired','tired','relaxed','relaxed','energetic','energetic']);
});
