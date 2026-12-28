'use strict';

// Shared DOM, encoding, IDs, storage and formatting helpers. Storage keys remain wh_*.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhCoreUtils = factory();
})(typeof window === 'object' ? window : null, () => {
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now(), clone=x=>JSON.parse(JSON.stringify(x)), shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}, store=(k,v)=>{try{localStorage.setItem('wh_'+k,JSON.stringify(v))}catch(e){console.warn('Local storage unavailable',e)}}, load=(k,d)=>{try{return JSON.parse(localStorage.getItem('wh_'+k))??d}catch{return d}}, fmt=n=>Math.round(n||0)+'%', duration=n=>Math.floor(n/60)+'m '+n%60+'s';
  function catalogText(value){
    return String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
      .replace(/&amp;/g,'&').replace(/cambridge(?:\s+ielts)?|\bcam(?=\s*\d)/g,'orange')
      .replace(/\bvol(?:ume)?[\s._-]*(\d+)/g,(_,n)=>'vol '+Number(n))
      .replace(/\b(test|passage|orange)[\s._-]*(\d+)/g,(_,key,n)=>key+' '+Number(n))
      .replace(/[^a-z0-9]+/g,' ').trim();
  }
  function matchesCatalog(value,query){
    let wanted=catalogText(query),text=catalogText(value);
    if(!wanted)return true;
    const field=/\b(vol|orange|test|passage)\s+(\d+)\b/g;
    for(const [,key,n] of wanted.matchAll(field)){
      if(!new RegExp('(?:^| )'+key+' '+n+'(?: |$)').test(text))return false;
    }
    wanted=wanted.replace(field,' ');
    const tokens=text.split(/\s+/);
    return wanted.trim().split(/\s+/).filter(Boolean).every(word=>
      /^\d+$/.test(word)?tokens.includes(word):tokens.some(token=>token.includes(word)));
  }
  return {$, esc, uid, clone, shuffle, store, load, fmt, duration, matchesCatalog};
});
