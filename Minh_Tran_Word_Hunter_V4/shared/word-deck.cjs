'use strict';
const {randomInt}=require('node:crypto');

function shuffle(items){
  for(let i=items.length-1;i>0;i--){
    const j=randomInt(i+1);
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

// Randomise ties, then exhaust unseen items before the least recently played.
function draw(pool,count,entry){
  const history=entry.history||[];
  const chosen=shuffle(pool).sort((a,b)=>history.indexOf(a)-history.indexOf(b)).slice(0,count);
  entry.history=history.filter(id=>!chosen.includes(id)).concat(chosen);
  return chosen;
}

module.exports={draw,shuffle};
