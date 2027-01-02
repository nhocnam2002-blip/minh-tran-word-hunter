'use strict';

const assert=require('node:assert/strict');
const create=require('../shared/knowledge-edits.cjs');
module.exports=()=>{
  const rows=new Map();
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  let revision=0;
  const run=create({
    auth:{requireUser:async(user,roles,fresh)=>{
      if(!user)fail('Login required',401);
      if(roles.length===1)assert.equal(fresh,true);
      if(!roles.includes(user.role))fail('Permission denied',403);
      return user;
    }},
    fail,id:()=>String(++revision),consumeBudget:async()=>{},decoder:true,
    db:async (table,query,method='GET',body)=>{
      assert.equal(table,'wh_workspace');
      if(method==='GET'){
        const prefix=query.split('*')[0].slice(8);
        return [...rows.values()].filter(r=>r.id.startsWith(prefix));
      }
      if(method==='POST'){
        if(rows.has(body.id))return [];
        rows.set(body.id,body);return [body];
      }
      assert.equal(method,'PATCH');
      const [id,version]=query.slice(6).split('&data->>revision=eq.');
      if(rows.get(id)?.data.revision!==decodeURIComponent(version))return [];
      rows.set(id,{id,...body});return [body];
    }
  });
  return {run,rows};
};
