'use strict';

// Question construction, validation and practice mode rules (no DOM or network).
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/utils.js'));
  else root.WhQuestionModel = factory(root.WhCoreUtils);
})(typeof window === 'object' ? window : null, (utils) => {
const {uid, shuffle} = utils;
const kinds={synonym:'Synonym Hunter',antonym:'Antonym Hunter',paraphrase:'Paraphrase Hunter',mixed:'Mixed Hunt'}, defaults={title:'',topic:'Academic English',level:'B2',type:'mixed',difficulty:'Medium',count:10,distractors:3,minutes:0,attempts:4,lives:0,points:100,penalty:20,bonus:50,scoring:true,rewards:true,hints:true,mascot:true,sound:false,vietnamese:true,multiple:false,studentChoice:true,folder:''};
function makeQ(type,prompt,context,correct,wrong,explanation,hint,vi='',source='Original demo') {return {id:uid(),type,prompt,context,options:[{id:uid(),text:correct,correct:true,trap:'',explanation},...wrong.map(w=>({id:uid(),text:w[0],correct:false,trap:w[1],explanation:w[2]}))],explanation,hint,vi,example:context,source,generated:false};}
function validQ(q){return q&&['synonym','antonym','paraphrase'].includes(q.type)&&typeof q.prompt==='string'&&q.prompt.trim()&&Array.isArray(q.options)&&q.options.length>=2&&q.options.every(o=>typeof o.text==='string'&&o.text.trim())&&new Set(q.options.map(o=>o.text.trim().toLowerCase())).size===q.options.length&&q.options.some(o=>o.correct)&&q.options.some(o=>!o.correct)}
function normalize(q,source,generated=true){return {id:uid(),type:q.type,prompt:String(q.prompt||''),context:String(q.context||''),options:(q.options||[]).map(o=>({id:uid(),text:String(o.text||''),correct:o.correct===true,trap:String(o.trap||''),explanation:String(o.explanation||''),vi:String(o.vi||''),example:String(o.example||'')})),study:q.study,explanation:String(q.explanation||''),hint:String(q.hint||''),vi:String(q.vi||''),example:String(q.example||''),source,generated};}
const practiceLabels={mixed:'All available questions',synonym:'Synonyms only',antonym:'Antonyms only',paraphrase:'Paraphrased sentences only'};
const typeCounts=g=>g.typeCounts||Object.fromEntries(['synonym','antonym','paraphrase'].map(t=>[t,(g.questions||[]).filter(q=>q.type===t).length]));
const allowedModes=g=>{const c=typeCounts(g),types=Object.keys(c).filter(t=>c[t]>0);return types.length<=1?types:(g.studentChoice===false?['mixed']:['mixed',...types])};
const modeCount=(g,t)=>t==='mixed'?Object.values(typeCounts(g)).reduce((a,b)=>a+b,0):typeCounts(g)[t]||0;
function publicQ(q){return {id:q.id,type:q.type,prompt:q.prompt,context:q.context,options:shuffle(q.options.map(o=>({id:o.id,text:o.text})))}}
  return {kinds, defaults, makeQ, validQ, normalize, practiceLabels, typeCounts, allowedModes, modeCount, publicQ};
});
