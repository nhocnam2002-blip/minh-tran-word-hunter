'use strict';
const {foodEnergy,energyAt,petStatus}=require('./pet-energy.cjs');

const cats={cow:{level:5,cost:0},tiger:{level:50,cost:60},chubby:{level:80,cost:100}};
const shop={
  tank:{cost:5,kind:'equip'},hoodie:{cost:7,kind:'equip'},jersey:{cost:10,kind:'equip'},
  wand:{cost:15,kind:'play'},ball:{cost:12,kind:'play'},scratch:{cost:20,kind:'place'},
  house:{cost:50,kind:'place'},mouse:{cost:35,kind:'play'}
};
const owns=(record,key)=>Object.hasOwn(record,key);

// A gift is pending until the Pet room adopts it. Use this same rule for
// progress notifications, including students who bought a cat before its level.
function pendingGifts(owned,peakLevel,demo){
  return Object.keys(cats).filter(id=>!owns(owned,id)&&(demo||peakLevel>=cats[id].level));
}

module.exports=function createStudentPet({db,auth,fail,consumeBudget,progress,now=Date.now}){
  return async function studentPet(event,request){
    const user=await auth.requireUser(event,['student']);
    await consumeBudget('student-pet:'+user.sub,60,60);
    const key='student-pet-'+user.sub;
    const query='id=eq.'+encodeURIComponent(key);

    for(let attempt=0;attempt<5;attempt++){
      const current=(await db('wh_workspace',query+'&select=data'))[0]?.data;
      const state=current||{revision:0,coinsSpent:0,foodUsed:{},cats:{},items:{},placed:{},active:'cow'};
      const at=now();
      const rewards=await progress(user.sub,state.cats,at);
      let changed=false;
      if(owns(state.items,'house')&&!owns(state.placed,'house')){
        state.placed.house=true;
        changed=true;
      }
      function adopt(cat){
        state.cats[cat]={adoptedAt:at,energyAt:at,energy:100,meals:0,plays:0};
        changed=true;
      }
      const gifts=pendingGifts(state.cats,rewards.peakLevel,user.demoStudent);
      for(const id of gifts)adopt(id);
      const unlocked=owns(state.cats,'cow');
      const balance=()=>Math.max(0,rewards.coins+(user.demoStudent?200:0)-state.coinsSpent);
      const count=food=>Math.max(0,rewards.food[food]+(user.demoStudent?5:0)-(state.foodUsed[food]||0));

      if(request){
        if(!unlocked)fail('Pet unlocks at level 5.',403);
        const {operation,target}=request;
        if(typeof target!=='string')fail('Invalid Pet item.');
        const active=state.cats[state.active];
        const item=owns(shop,target)?shop[target]:null;
        const cat=owns(cats,target)?cats[target]:null;
        switch(operation){
          case 'buy':
            if(!item&&!cat)fail('Unknown Pet item.');
            if(owns(state.cats,target)||owns(state.items,target))fail('You already own this item.',409);
            if(balance()<(item||cat).cost)fail('Not enough Pet coins.',409);
            state.coinsSpent+=(item||cat).cost;
            if(cat)adopt(target);
            else {
              state.items[target]=true;
              if(target==='house')state.placed.house=true;
            }
            break;
          case 'select':
            if(!owns(state.cats,target))fail('Adopt this cat first.',403);
            state.active=target;
            break;
          case 'feed': {
            if(!owns(foodEnergy,target))fail('Unknown Pet food.');
            if(request.cat && request.cat!==state.active)fail('Your active cat changed. Refresh Pet.',409);
            if(!count(target))fail('This food is out of stock.',409);
            const snapshot=energyAt(active,at);
            if(snapshot.energy===100)fail('Your cat is full.',409);
            Object.assign(active,snapshot);
            active.energy=Math.min(100,active.energy+foodEnergy[target]);
            state.foodUsed[target]=(state.foodUsed[target]||0)+1;
            active.lastFedAt=at;
            active.meals++;
            break;
          }
          case 'equip':
          case 'play':
          case 'place':
            if(!owns(state.items,target)||!item)fail('Buy this item first.',403);
            if(item.kind!==operation&&!(operation==='play'&&item.kind==='place'&&state.placed[target]))fail('This item is unavailable for that action.');
            if(operation==='equip')active.outfit=active.outfit===target?null:target;
            if(operation==='play')active.plays++;
            if(operation==='place')state.placed[target]=!state.placed[target];
            break;
          default:
            fail('Unknown Pet action.');
        }
        changed=true;
      }
      if(changed){
        const revision=state.revision;
        state.revision++;
        const saved=current
          ?await db('wh_workspace',query+'&data->>revision=eq.'+revision,'PATCH',{data:state})
          :await db('wh_workspace','','POST',{id:key,data:state},true);
        if(!saved.length)continue;
      }
      return {
        unlocked,demo:user.demoStudent===true,level:rewards.level,peakLevel:rewards.peakLevel,coins:balance(),active:state.active,items:state.items,placed:state.placed,
        food:Object.fromEntries(Object.keys(rewards.food).map(food=>[food,count(food)])),
        cats:Object.fromEntries(Object.entries(cats).map(([id,entry])=>{
          const pet=state.cats[id];
          return [id,{...entry,pet:pet?petStatus(pet,at):null}];
        })),
        shop,gifts,foodEnergy
      };
    }
    fail('Pet changed in another tab. Please try again.',409);
  };
};

module.exports.pendingGifts=pendingGifts;
