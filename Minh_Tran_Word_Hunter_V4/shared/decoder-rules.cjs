'use strict';
const crypto=require('node:crypto');
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const stable=(...parts)=>hash(JSON.stringify(parts)).slice(0,32);
const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value);
function paragraphs(text){
  const out=[];let start=0;
  for(const m of text.matchAll(/\n[ \t]*\n+|$/g)){
    const end=m.index;
    if(end>start&&text.slice(start,end).trim()){
      const raw=text.slice(start,end);
      const label=raw.match(/^\s*([A-Z])(?:[.)]\s+|\s+)/)?.[1]||null;
      out.push({id:'p'+out.length,start,end,label});
    }
    start=end+m[0].length;
  }
  const labelled=out[0]?.label==='A'&&out.some(p=>p.label==='B');
  if(!labelled)for(const p of out)p.label=null;
  return out;
}
function findSpan(text,quote,within={start:0,end:text.length},occurrence=0){
  if(typeof quote!=='string'||!quote.trim()||!Number.isSafeInteger(occurrence)||occurrence<0)throw Error('Invalid quote');
  let i=within.start-1;
  for(let n=0;n<=occurrence;n++){i=text.indexOf(quote,i+1);if(i<within.start||i+quote.length>within.end)throw Error('Exact quote not found: '+quote.slice(0,100));}
  return {start:i,end:i+quote.length};
}
function segment(text){
  if(typeof text!=='string'||!text)throw Error('No passage');
  const ref=hash(text),ps=paragraphs(text),ss=[];
  const splitter=new Intl.Segmenter('en',{granularity:'sentence'});
  for(const para of ps){
    const offset=para.label?(text.slice(para.start,para.end).match(/^\s*[A-Z](?:[.)]\s+|\s+)/)?.[0].length||0):0;
    for(const part of splitter.segment(text.slice(para.start+offset,para.end))){
      const lead=part.segment.length-part.segment.trimStart().length,body=part.segment.trim();
      if(!body)continue;
      const start=para.start+offset+part.index+lead,end=start+body.length;
      ss.push({id:stable(ref,start,end),paragraphId:para.id,start,end});
    }
  }
  return {ref,paragraphs:ps,sentences:ss};
}
function range(text,x){return x&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&x.start>=0&&x.end>x.start&&x.end<=text.length;}
function contained(x,y){return x.start>=y.start&&x.end<=y.end;}
function trimSpan(text,span){
  if(!range(text,span))return null;
  let {start,end}=span;
  while(start<end&&/\s/.test(text[start]))start++;
  while(end>start&&/[\s.,;:!?]/.test(text[end-1]))end--;
  return start<end?{start,end}:null;
}
function grade(task,response,text){
  if(task.type==='translate')return {correct:null,selfCheck:true};
  if(task.type==='choice')return {correct:typeof response==='string'&&task.accepted.includes(response)};
  if(task.type==='span'){
    const span=trimSpan(text,response);
    return {correct:!!span&&task.accepted.some(x=>{const a=trimSpan(text,x);return a&&a.start===span.start&&a.end===span.end})};
  }
  throw Error('Unknown task');
}
function publicTask(task){
  return {id:task.id,skill:task.skill,type:task.type,prompt:task.prompt,range:task.range,options:task.type==='choice'?task.options.map(({id,label})=>({id,label})):[],source:task.source};
}
function score(rows){
  const scored=rows.filter(r=>r.correct!==null&&typeof r.correct==='boolean');
  const unassisted=scored.filter(r=>!r.assisted),correct=unassisted.filter(r=>r.correct).length;
  return {done:rows.length,scored:scored.length,assisted:scored.length-unassisted.length,selfChecked:rows.filter(r=>r.correct===null).length,unassisted:unassisted.length,correct,accuracy:unassisted.length?Math.round(100*correct/unassisted.length):null};
}
module.exports={hash,stable,validId,paragraphs,findSpan,segment,range,contained,grade,publicTask,score};
