'use strict';
// Use the real bookmark service, with the same isolated attempt as the game.
module.exports=state=>{
  const saved=new Map();
  const service=require('../shared/decoder-stars.cjs')({
    consumeBudget:async()=>{},fail:message=>{throw Error(message);},
    db:async(_,query,method='GET',body)=>{
      if(method==='POST'){saved.set(body.id,body);return [body];}
      if(method==='DELETE'){saved.delete(query.slice(6));return [];}
      if(query.startsWith('id=like.'))return [...saved.values()];
      return [{data:state()}];
    }
  });
  return b=>service({sub:'test'},b);
};
