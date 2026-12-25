'use strict';
// The same matching logic is used by the browser preview, highlights and server grading.
(function(root,factory){
  const rules=factory();
  if(typeof module==='object'&&module.exports)module.exports=rules;
  else root.WhScanningMatch=rules;
})(typeof window==='undefined'?null:window,()=>{
  const word='[\\p{L}\\p{N}\\p{M}_]';
  const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function rangesFor(text,target){
    if(typeof text!=='string'||!target||!Number.isInteger(target.start)||!Number.isInteger(target.end)||
      target.start<0||target.start>=target.end||target.end>text.length)return [];
    // The authoritative answer is the actual passage text at the saved range, not client input.
    const answer=text.slice(target.start,target.end);
    if(!answer.trim())return [];
    const pattern=answer.split(/(\s+)/u).map(part=>/^\s+$/u.test(part)?'\\s+':escapeRegex(part)).join('');
    const left=new RegExp('^'+word,'u').test(answer)?'(?<!'+word+')':'';
    const right=new RegExp(word+'$','u').test(answer)?'(?!'+word+')':'';
    // Lookahead also finds overlapping phrases without losing their true UTF-16 offsets.
    const matcher=new RegExp(left+'(?=('+pattern+')'+right+')','giu');
    const ranges=Array.from(text.matchAll(matcher),match=>({start:match.index,end:match.index+match[1].length}));
    // Preserve deliberately selected legacy fragments at the exact authored location.
    if(!ranges.some(range=>range.start===target.start&&range.end===target.end))ranges.push({start:target.start,end:target.end});
    return ranges.sort((a,b)=>a.start-b.start||a.end-b.end);
  }
  function matchesSelection(text,target,start,end){
    return rangesFor(text,target).some(range=>range.start===start&&range.end===end);
  }
  return {rangesFor,matchesSelection};
});
