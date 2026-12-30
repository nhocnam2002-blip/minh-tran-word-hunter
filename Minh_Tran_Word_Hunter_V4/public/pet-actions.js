(function(root){
 'use strict';
 // One progression table for the controls and the level-up announcements.
 const entries=Object.freeze([
  Object.freeze({id:'pet',level:5,vi:'Vuốt ve',en:'Pet'}),
  Object.freeze({id:'drink',level:5,vi:'Uống nước',en:'Drink'}),
  Object.freeze({id:'sit',level:10,vi:'Ngồi',en:'Sit'}),
  Object.freeze({id:'lie',level:15,vi:'Nằm',en:'Lie down'}),
  Object.freeze({id:'groom',level:20,vi:'Rửa mặt',en:'Groom'}),
  Object.freeze({id:'run',level:25,vi:'Chạy',en:'Run'}),
  Object.freeze({id:'jump',level:30,vi:'Nhảy',en:'Jump'})
 ]);
 const highestLevel=progress=>Math.max(0,...[progress?.level,progress?.peakLevel].filter(Number.isSafeInteger));
 const required=id=>entries.find(action=>action.id===id)?.level??0;
 const unlocked=(id,level)=>level>=required(id);
 const between=(before,after)=>entries.filter(action=>action.level>before&&action.level<=after);
 const api={entries,highestLevel,required,unlocked,between};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.WhPetActions=api;
})(typeof window==='undefined'?globalThis:window);
