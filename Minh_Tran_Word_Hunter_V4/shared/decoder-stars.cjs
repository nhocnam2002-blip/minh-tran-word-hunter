'use strict';

// Store the same question shape and owner keys as Starred Zone. Never trust
// a client-supplied answer, explanation, or account ID.
const {createHash}=require('node:crypto');
const evidence=require('./word-evidence.json');
const escape=require('./word-escape.json');
const vault=require('./word-vault.json').flat();
const {shuffle}=require('./word-deck.cjs');
const phrase=require('./phrase-game.cjs');
const titles={...phrase.titles,evidence:'Steal the Evidence',vault:'Crack the Vault',escape:'The Escape'};
const digest=s=>createHash('sha256').update(s).digest('hex');
const clean=s=>s.replaceAll('*','');
const classes=['Noun','Verb','Adjective','Adverb','Pronoun','Preposition','Conjunction','Article','Interjection'];

function reviewQuestion(game,id,entries){
  if(Object.hasOwn(phrase.titles,game))return phrase.review(game,id,entries);
  if(game==='evidence'){
    const card=Object.hasOwn(evidence,id)&&evidence[id];
    if(!card||!Object.values(entries).some(e=>e.run?.first[id]||
      e.last?.feedback?.card?.key===id||e.last?.mistakes.some(c=>c.key===id)))return;
    const choices=/^(P1-|M01-)/.test(id)?classes.slice(0,4):classes;
    return {prompt:card.target,context:clean(card.text),explanation:clean(card.why),
      options:choices.map(text=>({text,correct:text===card.answer}))};
  }
  if(game==='vault'){
    const group=vault.find(g=>g.id===id);
    if(!group||!Object.values(entries).some(e=>e.run?.matched.includes(id)||
      e.last?.matched?.includes(id)||e.last?.errors.some(([key])=>key===id)))return;
    const [prompt,...family]=group.words;
    const distractors=shuffle(vault.filter(g=>g.id!==id)).map(g=>g.words[1]).filter(w=>!group.words.includes(w));
    const choices=shuffle([...family,...new Set(distractors.slice(0,3))]);
    return {prompt,explanation:'Họ từ gồm '+group.words.join(' · ')+'.',
      options:choices.map(text=>({text,correct:family.includes(text)}))};
  }
  const match=/^(0[1-5]|05B)-([0-9])$/.exec(id);
  if(!match)return;
  const [,mission,i]=match;
  if(!Object.hasOwn(entries[mission]?.first||{},i))return;
  const card=escape[mission][i];
  return {prompt:clean(card.text),vi:clean(card.vi),explanation:clean(card.why),
    options:shuffle(card.options.map((text,index)=>({text:clean(text),correct:index===card.correct})))};
}

module.exports=({db,fail,consumeBudget})=>async(user,{op,ref})=>{
  await consumeBudget('decoder-stars:'+user.sub,160,60);
  const prefix='star-'+digest(user.sub)+'-';
  if(op==='list'){
    const items=[];
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.'+prefix+'*&data->>mode=eq.decoder&select=data&order=id&limit=200&offset='+offset);
      items.push(...rows.map(r=>r.data));
      if(rows.length<200)return {items};
    }
  }
  if(!['save','remove'].includes(op)||typeof ref!=='string'||!/^(evidence|vault|escape|spot|unmask):[A-Za-z0-9-]{1,24}$/.test(ref))fail('Câu hỏi không hợp lệ.');
  const [game,id]=ref.split(':'),gameId='decoder-'+game;
  const key=digest(JSON.stringify([gameId,id]));
  if(op==='remove'){
    await db('wh_workspace','id=eq.'+prefix+key,'DELETE');
    return {saved:false};
  }
  const source=Object.hasOwn(phrase.titles,game)?'phrase':game;
  const row=(await db('wh_workspace','id=eq.'+encodeURIComponent('word-'+source+'-'+user.sub)+'&select=data'))[0];
  const card=reviewQuestion(game,id,row?.data?.entries||{});
  if(!card)fail('Hãy làm câu này trước khi lưu vào Starred Zone.',403);
  const item={key,gameId,mode:'decoder',title:titles[game],date:new Date().toISOString(),
    question:{id,type:game,...card}};
  await db('wh_workspace','','POST',{id:prefix+key,data:item},true);
  return {saved:true,item};
};
