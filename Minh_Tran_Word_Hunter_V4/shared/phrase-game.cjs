'use strict';

const bank=require('./phrase-bank.json');
const titles={spot:'Spot the Mastermind',unmask:'Unmask the Mastermind'};
const size=15, total=45;
const fresh=()=>({i:0,errors:0,missed:[],solved:false,best:0});
const done=e=>e.i+Number(e.solved);
const card=(game,i)=>bank[game][Math.floor(i/size)].cards[i%size];
const hint='Thử bỏ phần bổ nghĩa. Cả cụm còn gọi tên gì?';

function view(state,game){
  const progress=Object.keys(bank).map(key=>{
    const e=state.entries[key]||fresh();
    return {key,title:titles[key],done:done(e),errors:e.errors,won:e.best===total,
      unlocked:key==='spot'||state.entries.spot?.best===total,
      missions:bank[key].map(({title,subtitle})=>({title,subtitle}))};
  });
  const result={revision:state.revision,progress};
  if(!game)return result;
  const e=state.entries[game]||fresh();
  const {i,missed,errors,solved}=e;
  const {hint:tip,finish}=bank[game][Math.floor(i/size)];
  const q=card(game,i);
  const play={game,i,missed,errors,solved,tip,done:done(e)};
  if(game==='unmask')play.name='JACKERMAN'.slice(0,Math.floor(done(e)/5)).padEnd(9,'*');
  if(errors<=5){
    Object.assign(play,{phrase:q.phrase,options:q.options,context:q.context});
    if(solved){
      play.feedback={correct:q.correct,head:q.head,meaning:q.meaning||q.options[q.correct],
        emphasis:q.emphasis,reason:q.reason,lesson:q.lesson};
      if(done(e)%size===0)play.finish=finish;
    }else if(missed.length)play.clue=q.notes?.[missed.at(-1)]||hint;
  }
  return {...result,play};
}

function review(game,id,entries){
  const i=Number(id);
  if(!Number.isInteger(i)||String(i)!==id||i<0||i>=total||i>=(entries[game]?.best||0))return;
  const q=card(game,i);
  return {prompt:q.phrase,context:q.context,vi:q.meaning,
    explanation:q.head+' · '+q.reason+' ('+q.lesson+')',
    options:q.options.map((text,j)=>({text:game==='spot'?(j+1)+'. '+text:text,correct:j===q.correct}))};
}

function create({db,fail,id,consumeBudget}){
  return async function phrase(user,{op,game,revision,choice}){
    await consumeBudget('word-phrase:'+user.sub,240,60);
    const key='word-phrase-'+user.sub,query='id=eq.'+encodeURIComponent(key);
    const row=(await db('wh_workspace',query+'&select=data'))[0];
    const state=row?.data||{userId:user.sub,revision:null,entries:{}};
    if(op==='list')return view(state);
    if(typeof game!=='string'||!Object.hasOwn(bank,game))fail('Game không hợp lệ.');
    if(game==='unmask'&&state.entries.spot?.best!==total)fail('Hãy hoàn thành Spot the Mastermind trước.',403);
    if(op==='open')return view(state,game);
    const stale=()=>fail('Tiến độ đã thay đổi. Hãy tải lại hồ sơ.',409);
    if(revision!==state.revision)stale();
    const e=state.entries[game]??=fresh();
    if(op==='restart'&&(e.errors>5||done(e)===total)){
      // Keep earned unlocks and the ability to review previously solved cards.
      state.entries[game]={...fresh(),best:e.best};
    }else if(op==='next'&&e.solved&&done(e)<total){
      e.i++;e.solved=false;e.missed=[];
    }else if(op==='pick'&&!e.solved&&e.errors<=5){
      const q=card(game,e.i);
      if(!Number.isInteger(choice)||choice<0||choice>=q.options.length)fail('Lựa chọn không hợp lệ.');
      if(e.missed.includes(choice))return view(state,game);
      if(choice===q.correct){
        e.solved=true;e.best=Math.max(e.best,done(e));
      }else{
        e.errors++;e.missed.push(choice);
      }
    }else stale();
    state.revision=id();
    const saved=row?
      await db('wh_workspace',query+'&data->>revision=eq.'+encodeURIComponent(revision),'PATCH',{data:state}):
      await db('wh_workspace','','POST',{id:key,data:state},true);
    if(!saved.length)stale();
    return view(state,game);
  };
}

module.exports={create,review,titles};
