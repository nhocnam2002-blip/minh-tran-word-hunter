'use strict';
const {validImage}=require('./security.cjs');

const types = ['tfng','ynng','multiple-choice','multiple-answers','matching-headings','matching-information','matching-names','matching-features','matching-endings','sentence-completion','summary-completion','note-completion','table-completion','flowchart-completion','diagram-label','short-answer'];
const legacyTypes = {tf:'tfng',yn:'ynng',mc:'multiple-choice',fill:'sentence-completion',info:'matching-information',heading:'matching-headings'};
const fixed = {tfng:['true','false','not given'],ynng:['yes','no','not given']};
const roman = ['i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii','xiii','xiv','xv','xvi','xvii','xviii','xix','xx'];
const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[‘’]/g,"'");
const string = (value,max) => String(value ?? '').trim().slice(0,max);
const optionCode = (option,index,isRoman=false) => normalize(String(option).match(/^([A-Za-z]+|\d+)[.)\-:]\s+/)?.[1] || (isRoman?roman[index]:String.fromCharCode(97+index)));
const optionText = (option,index,isRoman=false) => ({value:optionCode(option,index,isRoman),label:String(option).match(/^([A-Za-z]+|\d+)[.)\-:]\s+/)?String(option):optionCode(option,index,isRoman).toUpperCase()+'. '+option});

function optionsFor(question,groups=[]){
  if(fixed[question.type])return fixed[question.type].map(value=>({value,label:value.toUpperCase()}));
  const group=groups.find(item=>item.id===question.groupId);
  const source=(question.type.startsWith('matching-')||question.type==='summary-completion')&&group?.options?.length?group.options:question.options||[];
  return source.map((option,index)=>optionText(option,index,question.type==='matching-headings'));
}

function answerValue(question,value,groups=[]){
  const options=optionsFor(question,groups);
  const one=item=>{
    const text=normalize(item);
    return options.find(option=>option.value===text||normalize(option.label)===text||normalize(option.label.replace(/^[A-Za-z0-9]+\.\s+/,''))===text)?.value||text;
  };
  return question.type==='multiple-answers'?String(value??'').split(',').map(one).filter(Boolean).sort().join(','):one(value);
}

function correct(question,value,groups=[]){
  const answer=answerValue(question,value,groups);
  return Boolean(answer)&&(!question.limit||answer.split(/\s+/).length<=question.limit)&&question.answers.includes(answer);
}

function parseTest(input,fail){
  const title=string(input?.title,150),passage=string(input?.passage,65000);
  const minutes=Number(input?.minutes??20);
  if(!title||!passage||!Number.isInteger(minutes)||minutes<0||minutes>180)fail('Enter a title, passage and time limit (0–180 minutes).');
  if(!Array.isArray(input.questions)||!input.questions.length||input.questions.length>40)fail('Add between 1 and 40 questions.');
  const questionGroups=(Array.isArray(input.questionGroups)?input.questionGroups:[]).slice(0,40).map((group,index)=>{
    if(!group||!types.includes(group.type))fail('Invalid question group.');
    const image=String(group.image||'');
    if(image&&!validImage(image,300000))fail('Invalid diagram image.');
    return {id:string(group.id||'g'+(index+1),40),type:group.type,options:(Array.isArray(group.options)?group.options:[]).slice(0,20).map(o=>string(o,500)).filter(Boolean),content:string(group.content,12000),image,reuse:Boolean(group.reuse)};
  });
  if(new Set(questionGroups.map(group=>group.id)).size!==questionGroups.length||questionGroups.reduce((n,g)=>n+g.image.length,0)>800000)fail('Invalid or oversized question groups.');
  const questions=input.questions.map((raw,index)=>{
    if(!raw||typeof raw!=='object')fail('Invalid question '+(index+1)+'.');
    const type=legacyTypes[raw.type]||raw.type||(/^TRUE\s*\/\s*FALSE/i.test(raw.prompt)?'tfng':'short-answer');
    if(!types.includes(type))fail('Unsupported type at question '+(index+1)+'.');
    const prompt=string(raw.prompt||raw.question,2000),limit=Number(raw.limit||0);
    const groupId=string(raw.groupId,40),slot=Number(raw.slot||0);
    const group=questionGroups.find(g=>g.id===groupId);
    if(groupId&&(!group||group.type!==type))fail('Invalid question group at question '+(index+1)+'.');
    const options=(Array.isArray(raw.options)?raw.options:[]).slice(0,20).map(o=>string(o,500)).filter(Boolean);
    const originalNumber=Number(raw.originalNumber||index+1);
    if(!Number.isInteger(originalNumber)||originalNumber<1||originalNumber>40)fail('Invalid original question number.');
    const pairGroup=string(raw.pairGroup,40);
    const question={type,prompt,limit,groupId,slot,options,originalNumber,pairGroup,reviewStatus:string(raw.reviewStatus,40),room:string(raw.room,100)||'Room '+(index+1),
      explanation:string(raw.explanation,4000),paraphrases:string(raw.paraphrases,3000),distractors:string(raw.distractors,4000),hintParagraphs:string(raw.hintParagraphs,100),hintSentence:string(raw.hintSentence,2000)};
    if(raw.reasoning&&typeof raw.reasoning==='object'&&!Array.isArray(raw.reasoning)){
      const reasoning=Object.fromEntries(['meaning','focus','grammar','evidenceMeaning','comparison'].map(key=>[key,typeof raw.reasoning[key]==='string'?string(raw.reasoning[key],2000):'']).filter(([,value])=>value));
      if(Object.keys(reasoning).length)question.reasoning=reasoning;
    }
    const provided=Array.isArray(raw.answers)?raw.answers:String(raw.answer??'').split('|');
    const answers=[...new Set(provided.slice(0,20).map(value=>answerValue(question,value,questionGroups)).filter(Boolean))];
    if(!prompt||!answers.length||!Number.isInteger(limit)||limit<0||limit>20)fail('Complete question '+(index+1)+' and its answer key.');
    const choices=optionsFor(question,questionGroups);
    const needsChoices=type.startsWith('matching-')||type==='multiple-choice'||type==='multiple-answers';
    if(needsChoices&&choices.length<2)fail('Add at least two options to question '+(index+1)+'.');
    if(choices.length&&answers.some(answer=>answer.split(',').some(part=>!choices.some(choice=>choice.value===part))))fail('Invalid option key for question '+(index+1)+'.');
    if(limit&&answers.some(answer=>answer.split(/\s+/).length>limit))fail('Answer exceeds the word limit at question '+(index+1)+'.');
    if(question.hintSentence&&!passage.includes(question.hintSentence))fail('The key sentence for question '+(index+1)+' must appear in the passage.');
    if(group?.type==='diagram-label'&&Number.isFinite(raw.x)&&Number.isFinite(raw.y)&&raw.x>=0&&raw.x<=100&&raw.y>=0&&raw.y<=100){question.x=raw.x;question.y=raw.y;}
    return {...question,answers};
  });
  const pairs=new Map();
  for(const question of questions.filter(q=>q.pairGroup)){
    const group=pairs.get(question.pairGroup)||[];group.push(question);pairs.set(question.pairGroup,group);
  }
  for(const group of pairs.values()){
    const first=group[0],accepted=[...first.answers].sort().join(',');
    const supported=['multiple-choice','note-completion','sentence-completion','summary-completion','flowchart-completion'];
    if(![2,3].includes(group.length)||!supported.includes(first.type)||
      group.some(q=>q.type!==first.type||q.answers.length!==group.length||[...q.answers].sort().join(',')!==accepted)){
      fail('An order-independent group needs two or three slots with the same set of distinct accepted answers.');
    }
  }
  return {title,passage,minutes,reviewRequired:input.reviewRequired===true,source:string(input.source,160),questionGroups,questions,count:questions.length,chestMessage:string(input.chestMessage,400)||'You escaped! Well done.'};
}

function publicQuestion(question,groups,allowAnswer=false){
  const {answers,explanation,paraphrases,distractors,hintSentence,hintParagraphs,reviewStatus,reasoning,...rest}=question;
  return {...rest,choices:optionsFor(question,groups),hasLens:Boolean(hintSentence),
    ...(allowAnswer?{answers,explanation,paraphrases,distractors,hintSentence,hintParagraphs,reviewStatus,...(reasoning?{reasoning}:{})}:{})};
}

function correctAt(test,answers,index){
  const question=test.questions[index];
  if(!correct(question,answers[index],test.questionGroups))return false;
  const group=test.questionGroups.find(g=>g.id===question.groupId);
  const unique=group&&(group.type==='matching-headings'||group.options?.length&&(/summary-completion/.test(group.type)||/complete the summary/i.test(group.content)));
  if(unique){const value=answerValue(question,answers[index],test.questionGroups);if(test.questions.slice(0,index).some((q,i)=>q.groupId===question.groupId&&answerValue(q,answers[i],test.questionGroups)===value))return false;}
  if(!question.pairGroup)return true;
  const value=answerValue(question,answers[index],test.questionGroups);
  return !test.questions.slice(0,index).some((previous,i)=>previous.pairGroup===question.pairGroup&&
    answerValue(previous,answers[i],test.questionGroups)===value);
}
module.exports={types,normalize,parseTest,correct,correctAt,publicQuestion,optionsFor,answerValue};
