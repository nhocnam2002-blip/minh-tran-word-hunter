'use strict';

// Shared DOM, encoding, IDs, storage and formatting helpers. Storage keys remain wh_*.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhCoreUtils = factory();
})(typeof window === 'object' ? window : null, () => {
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now(), clone=x=>JSON.parse(JSON.stringify(x)), shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}, store=(k,v)=>{try{localStorage.setItem('wh_'+k,JSON.stringify(v))}catch(e){console.warn('Local storage unavailable',e)}}, load=(k,d)=>{try{return JSON.parse(localStorage.getItem('wh_'+k))??d}catch{return d}}, fmt=n=>Math.round(n||0)+'%', duration=n=>Math.floor(n/60)+'m '+n%60+'s';
  return {$, esc, uid, clone, shuffle, store, load, fmt, duration};
});
