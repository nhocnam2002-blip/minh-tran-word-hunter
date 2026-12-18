'use strict';
const fs=require('node:fs');
const path=require('node:path');
const explain=require('./decision-explanation.cjs');
const input=fs.readFileSync(process.argv[2],'utf8').replace(/\r\n/g,'\n');
const [body,keyText]=input.split(/^# Answer Key\s*$/m);
const keys=[...keyText.matchAll(/^## Part[^\n]+\n([\s\S]*?)(?=^## Part|$(?![\s\S]))/gm)].map(section=>new Map([...section[1].matchAll(/^\| (\d+) \| (.*?) \| (.*?) \| (.*?) \|$/gm)].map(m=>[Number(m[1]),{answer:m[2],source:m[3]}])));
const definitions=[['tfng','True / False / Not Given'],['ynng','Yes / No / Not Given'],['sentence','Sentence Completion'],['summary','Summary Completion'],['note','Note Completion']];
const parts=[...body.matchAll(/^# Part [A-E]\. [^\n]+\n([\s\S]*?)(?=^# Part [A-E]\. |$(?![\s\S]))/gm)];
const bank=[],games=[],groups={};
const clean=s=>s.trim().replace(/\n\s*\n/g,'\n').replace(/[ \t]+/g,' ');
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function answers(text){return text.split(';').map(blank=>blank.split(/\s*\/\s*/).flatMap(a=>a.includes('(')?[a.replace(/[()]/g,''),a.replace(/\([^)]*\)/g,'').trim()]:[a]).map(s=>s.trim()).filter(Boolean));}
function add(type,n,question,evidence,limit,key,group,original){
  const entry=key.get(n);
  if(!entry||!question||!evidence)throw Error(`Missing item ${type}-${n}`);
  const blanks=type==='tfng'||type==='ynng'?[]:answers(entry.answer);
  const matching=blanks.every(options=>options.some(answer=>` ${normalize(evidence)} `.includes(` ${normalize(answer)} `)));
  const item={id:`${type}-${n}`,type,source:entry.source,question:clean(question),evidence:clean(evidence),answer:entry.answer,blanks,limit,group,original};
  if(blanks.length&&!matching)item.review=true;
  bank.push(item);
  return item.id;
}
function makeGames(type,label,sets){sets.forEach((questions,i)=>games.push({id:`${type}-${i+1}`,type,title:`${label} · ${String(i+1).padStart(2,'0')}`,questions}));}
const chunks=(items,size)=>Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,i*size+size));
for(let i=0;i<parts.length;i++){
  const [type,label]=definitions[i],part=parts[i][1],key=keys[Math.min(i,2)];
  if(i<3){
    const items=[];
    for(const block of part.matchAll(/^### (\d+)\.\s*\n([\s\S]*?)(?=^### \d+\.|$(?![\s\S]))/gm)){
      const text=block[2],question=text.match(/\*\*(?:Statement|Sentence):\s*\*\*([^\n]+)/)?.[1],evidence=text.match(/\*\*Information:\s*\*\*([\s\S]*?)\n\s*\*\*Answer:/)?.[1];
      const limit=text.match(/^(?:NO MORE THAN|ONE WORD)[^\n]*/m)?.[0]||'';
      items.push(add(type,+block[1],question,evidence,limit,key));
    }
    makeGames(type,label,chunks(items,10));
  }else{
    const sets=[];
    for(const block of part.matchAll(/^## Completion (\d+)–(\d+)\s*\n([\s\S]*?)(?=^## Completion |$(?![\s\S]))/gm)){
      const start=+block[1],end=+block[2],text=block[3],limit=text.match(/^(?:NO MORE THAN|ONE WORD)[^\n]*/m)?.[0]||'';
      const groupId=`${type}-${start}-${end}`;
      const summary=clean(text.slice(text.indexOf(limit)+limit.length,text.indexOf('Corresponding information')));
      groups[groupId]={text:summary,limit,source:key.get(start).source.replace(/ · Q\d+ ·.*$/,'')};
      const items=[];
      for(const m of text.matchAll(/^\*\*\[(\d+)\]\s*\*\*([^\n]+)/gm)){
        const n=start+items.length,original=+m[1];
        items.push(add(type,n,summary,m[2],limit,key,groupId,original));
      }
      if(items.length!==end-start+1)throw Error(`Group ${groupId}: ${items.length} blanks`);
      sets.push(items);
    }
    makeGames(type,label,type==='summary'?chunks(sets,2).map(pair=>pair.flat()):chunks(sets.flat(),10));
  }
}
// Correct transcription errors verified against the original Cambridge passages.
const jackals=bank.find(q=>q.id==='summary-168');
if(jackals){jackals.answer='jackals';jackals.blanks=[['jackals']];delete jackals.review;}
const diseases=bank.find(q=>q.id==='summary-169');
if(diseases){diseases.answer='diseases';diseases.blanks=[['diseases']];diseases.evidence='Guard dogs have other ecological impacts too. They have been found to spread diseases to wild animals, including endangered Ethiopian wolves.';delete diseases.review;}
const wood=bank.find(q=>q.id==='summary-92');
if(wood){wood.evidence='Diamond thinks they laid the moai on wooden sledges, hauled over log rails, but that required both a lot of wood and a lot of people.';delete wood.review;}
const expected=[100,50,83,88,29];
definitions.forEach(([type],i)=>{const count=bank.filter(q=>q.type===type).length;if(count!==expected[i])throw Error(`${type}: expected ${expected[i]}, got ${count}`);});
for(const question of bank)question.study=explain(question);
const output={types:definitions.map(([id,label])=>({id,label})),games,questions:Object.fromEntries(bank.map(q=>[q.id,q])),groups};
fs.writeFileSync(path.join(__dirname,'../shared/decision-bank.json'),JSON.stringify(output));
console.log(`Imported ${bank.length} questions in ${games.length} games; ${bank.filter(q=>q.review).length} completion extracts need checking.`);
console.log(bank.filter(q=>q.review).map(q=>`${q.id}: ${q.answer}`).join('\n'));
