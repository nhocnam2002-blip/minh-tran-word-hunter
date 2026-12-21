'use strict';
const {createHash}=require('node:crypto');
const prefix='reading-passage-';
const cache=new Map();
const hash=text=>createHash('sha256').update(text).digest('hex');
function remember(ref,text){
  if(cache.size>=64&&!cache.has(ref))cache.delete(cache.keys().next().value);
  cache.set(ref,text);
}
async function store(db,text){
  if(typeof text!=='string'||!text)throw Error('Missing passage text');
  const ref=hash(text);
  await db('wh_workspace','','POST',{id:prefix+ref,data:{text}},true);
  remember(ref,text);
  return ref;
}
async function hydrate(db,record,field,fail){
  if(!record||record[field]||!record.passageRef)return record;
  const ref=record.passageRef;
  if(!/^[a-f0-9]{64}$/.test(ref))fail('Invalid passage reference.',409);
  let text=cache.get(ref);
  if(!text){
    const [row]=await db('wh_workspace','id=eq.'+prefix+ref+'&select=data');
    text=row?.data?.text;
    if(typeof text!=='string'||hash(text)!==ref)fail('Reading passage unavailable.',409);
    remember(ref,text);
  }
  return {...record,[field]:text};
}
module.exports={store,hydrate,hash};
