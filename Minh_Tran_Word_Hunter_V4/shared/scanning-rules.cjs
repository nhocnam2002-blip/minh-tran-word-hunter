'use strict';
const {matchesSelection}=require('../public/scanning-match.js');
const sentenceHintLimit=5;
const answerHintLimit=2;
function sentenceRange(text,target){
  const sentences=[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(text)];
  const first=sentences.findLastIndex(sentence=>sentence.index<=target.start);
  const last=sentences.findLastIndex(sentence=>sentence.index<target.end);
  return {
    start:sentences[first]?.index??0,
    end:sentences[last+1]?.index??text.length,
  };
}
function revealedTarget(target,index){
  return {start:target.start,end:target.end,index,meaningVi:target.meaningVi||'',contrast:target.contrast||''};
}
const answerRange=(_text,target)=>({start:target.start,end:target.end});
const timedOut=(deadline,now=Date.now())=>Boolean(deadline)&&now>=deadline;
module.exports={sentenceHintLimit,answerHintLimit,sentenceRange,answerRange,revealedTarget,timedOut,matchesSelection};

