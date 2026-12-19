'use strict';

async function boardChanges(db,kind,roomId,versions){
  if(!versions||typeof versions!=='object'||Array.isArray(versions))return null;
  const known=Object.entries(versions).filter(([key,value])=>key.length<=160&&typeof value==='string'&&value.length<=80);
  if(known.length>2000)return null;
  return db('rpc/wh_room_board_changes','','POST',{p_kind:kind,p_room:roomId,p_versions:Object.fromEntries(known)});
}

module.exports={boardChanges};
