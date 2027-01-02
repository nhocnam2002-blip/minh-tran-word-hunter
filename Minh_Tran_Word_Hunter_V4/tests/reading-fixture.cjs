'use strict';
const {randomUUID}=require('node:crypto');
const createReading=require('../shared/reading.cjs');
const assert=require('node:assert/strict');

module.exports=function fixture(){
  const rows=new Map(),tests=[];
  for(const book of ['cam18','vol9']){
    for(const i of [1,2,3]){
      const id=book+'-t1-p'+i,source=(book==='vol9'?'VOL 9':'Orange 18')+' · Test 1 · Passage '+i;
      const test={id,title:['Garden cities','Butterfly migration','A history of glass'][i-1],source,published:true,count:2,revision:'v1'};
      const data={...test,passage:'Passage '+i+' describes a journey to the city.',questionGroups:[],questions:[0,1].map(n=>({
        type:'short-answer',prompt:'Where did they go?',originalNumber:13*(i-1)+n+1,answers:['city'],explanation:'The destination was the city.'}))};
      rows.set('reading-test-'+id,{data});tests.push(test);
    }
  }
  async function db(table,query,method='GET',body){
    assert.equal(table,'wh_workspace');
    const params=new URLSearchParams(query),id=params.get('id')?.slice(3);
    if(method==='POST'){
      if(rows.has(body.id))return [];
      rows.set(body.id,structuredClone(body));return [body];
    }
    const row=rows.get(id);
    if(method==='PATCH'){
      if('eq.'+row?.data.revision!==params.get('data->>revision'))return [];
      rows.set(id,{id,data:structuredClone(body.data)});return [rows.get(id)];
    }
    if(method==='GET')return row?[structuredClone(row)]:[];
    throw Error(method);
  }
  const fail=msg=>{throw Error(msg);};
  const auth={requireUser:async()=>({role:'student',sub:'s',displayName:'Student'})};
  const reading=createReading({db,auth,fail,id:randomUUID,sign:()=>'',eq:(a,b)=>a===b,consumeBudget:async()=>{}});
  const api=(action,body)=>action==='readingList'?{tests}:reading(action,body,{headers:{authorization:'mock'}});
  return {api,tests,rows};
};
