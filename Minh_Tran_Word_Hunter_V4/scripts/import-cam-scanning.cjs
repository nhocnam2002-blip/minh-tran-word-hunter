'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const downloads=process.argv[2];
const norm=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[\s\-–—]+/g,' ').trim();
const clean=text=>text.replace(/(?:[a-z]*mily\s*[-–—]\s*)?(?:các\s+)?nh[oó]m\s+t[ựu]\s+h[ọo]c\s+IELTS/giu,'').replace(/`[^`]*`/g,'').replace(/\*\*/g,'').replace(/\s+/g,' ').trim();
const app=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
const obj=name=>JSON.parse(app.match(new RegExp('const '+name+'\\s*=\\s*(\\{[\\s\\S]*?\\n\\});'))[1]);
const translations=new Map(Object.entries(obj('translatedOptionMeanings')).map(([k,v])=>[norm(k),v]));
for(const values of Object.values(obj('builtInOptionMeanings')))for(const [k,v] of Object.entries(values))if(!translations.has(norm(k)))translations.set(norm(k),v);
const lexical=require('../public/knowledge-library.json');
for(const c of lexical.chapters)for(const l of c.lessons)for(const item of l.items)if(item.vietnamese){for(const k of [item.expression,item.paraphrase])if(k)translations.set(norm(k),item.vietnamese);}
const supplements=path.join(__dirname,'scanning-meanings.json');
const additional=fs.existsSync(supplements)?require(supplements):{};
function readBooks(){
  const lessons=new Map();
  for(const filename of fs.readdirSync(downloads).filter(f=>/^boost_your_vocabulary_cam_(?:12|13|14|15|16|17|18|19|20).*\.md$/i.test(f)&&!/^boost_your_vocabulary_cam18/i.test(f))){
    const book=+filename.match(/cam_(\d+)/i)[1];let test=0,lesson=null,section='',page=null;
    for(const raw of fs.readFileSync(path.join(downloads,filename),'utf8').replace(/\r\n/g,'\n').split('\n')){
      let m;
      if((m=raw.match(/^#{1,2}\s+Test\s+(\d+)\s*$/i))){test=+m[1];section='';continue;}
      if((m=raw.match(/^##\s+Reading Passage\s+(\d+)\s*[:–—-]\s*(.+)/i))){lesson={book,test,passage:+m[1],title:m[2].trim(),pages:[],items:[]};lessons.set(`${book}-${test}-${lesson.passage}`,lesson);section='';continue;}
      if((m=raw.match(/^###\s+Source page\s+(\d+)\s+[–—-]\s+(Reading|Vocabulary)/i))){page=+m[1];section=m[2].toLowerCase();if(section==='reading'&&lesson)lesson.pages.push([]);continue;}
      if(!lesson)continue;
      if(section==='reading'&&!/^#|^---\s*$|^>/.test(raw)){lesson.pages.at(-1)?.push(raw);continue;}
      if(section==='vocabulary'&&(m=raw.match(/^\s*[-*+]\s+\*\*(.*?)\*\*\s*(?:=|:|[–—])\s*(.*)/))){
        const expression=clean(m[1]),body=clean(m[2]);const [definition,...opposites]=body.split(/\s*#\s*/);const contrast=opposites.join(', ').trim();
        if(expression&&definition.trim()&&!/nhóm tự học/i.test(expression))lesson.items.push({expression,definition:definition.replace(/\s*[.;]+$/,'').trim(),...(contrast?{contrast}:{}),page});
      }
    }
  }
  return lessons;
}
function joinReading(lesson){
  return lesson.pages.map(page=>page.join('\n').trim().replace(/\*\*/g,'').replace(/\n{3,}/g,'\n\n')).filter(Boolean).join('\n\n');
}
function findRange(text,expression){
  const base=expression.replace(/\s*\([^)]*\)\s*/g,' ').replace(/\s+/g,' ').trim();
  const regexEscape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const candidates=[base];
  if(/^[a-z]+$/i.test(base)&&base.length>=4){candidates.push(base+'s',base+'es',base+'ed',base+'ing',base.replace(/e$/,'')+'ing',base.replace(/y$/,'ies'),base.replace(/y$/,'ied'));}
  for(const candidate of candidates){
    const regex=new RegExp('(?<![\\p{L}\\p{N}])'+regexEscape(candidate).replace(/ /g,'\\s+')+'(?![\\p{L}\\p{N}])','giu');
    const matches=[...text.matchAll(regex)];
    if(matches.length)return matches.map(match=>({start:match.index,end:match.index+match[0].length,quote:match[0]}));
  }
  return [];
}
function meaning(item){
  const chunks=[item.expression,item.definition,...item.definition.split(/\s*[=;,]\s*/)].map(norm);
  return chunks.map(k=>translations.get(k)).find(Boolean)||'';
}
function targetsFor(lesson,text){
  const vocabulary=[...lesson.items];
  const extra={
    '19-2-2':[['intensity','severity or strength'],['manifest','show itself'],['coupled with','combined with'],['physiological','relating to bodily functions'],['visualisation','forming a mental image'],['recreating','reproducing'],['peers','people of similar standing'],['cope','manage a difficult situation'],['competitive','involving competition']],
    '19-4-3':[['cooperation','working together'],['egalitarianism','belief in equality'],['altruism','selfless concern for others'],['innate','inborn or natural'],['presumably','probably'],['brutal','cruel and violent'],['primates','mammals such as apes and monkeys'],['hierarchical','arranged in levels of authority'],['advent','arrival or beginning'],['individuality','distinct personal identity'],['patriarchy','male-dominated social system'],['feasible','possible and practical']]
  };
  vocabulary.push(...(extra[`${lesson.book}-${lesson.test}-${lesson.passage}`]||[]).map(([expression,definition])=>({expression,definition})));
  const oldFile=path.join(root,'public','cam'+lesson.book+'.json');
  if(fs.existsSync(oldFile)){const previous=require(oldFile).chapters.find(c=>c.id===`test-${lesson.test}`||c.title===`Test ${lesson.test}`)?.lessons.find(l=>l.id===`test-${lesson.test}-passage-${lesson.passage}`);if(previous)vocabulary.push(...previous.items);}
  const candidates=[];const seen=new Set();
  for(const item of vocabulary){
    const key=norm(item.expression);if(seen.has(key)||key.length<3||key==='rich'&&/material|resource/i.test(item.definition)||!item.definition||item.definition.length>400)continue;seen.add(key);
    const clue=item.definition.replace(/\.{2,}/g,'').trim();if(!clue||norm(clue)===key)continue;
    for(const match of findRange(text,item.expression)){
      if(norm(clue).split(/[,=;]+/).some(term=>norm(term)===norm(match.quote)))continue;
      let occurrence=1,pos=-1;while((pos=text.indexOf(match.quote,pos+1))<match.start&&pos!==-1)occurrence++;
      candidates.push({...match,key,kind:'synonym',clue,occurrence,meaningVi:meaning({...item,definition:clue}),contrast:item.contrast||''});
    }
  }
  const selected=[];const used=new Set();
  for(let i=0;i<20;i++){
    const point=(i+.5)*text.length/20;
    const possible=candidates.filter(c=>!used.has(c.key)&&!selected.some(t=>t.start<c.end&&c.start<t.end));
    possible.sort((a,b)=>(Math.abs(a.start-point)+(a.meaningVi?0:text.length*.025))-(Math.abs(b.start-point)+(b.meaningVi?0:text.length*.025)));
    if(!possible.length)break;selected.push(possible[0]);used.add(possible[0].key);
  }
  return selected.sort((a,b)=>a.start-b.start).map(({key,...item})=>({...item,meaningVi:item.meaningVi||additional[norm(item.quote)]||additional[key]||''}));
}
const lessons=readBooks(),levels=[],untranslated={};
for(const lesson of lessons.values()){
  const text=joinReading(lesson);const targets=targetsFor(lesson,text);
  const key=`${lesson.book}-${lesson.test}-${lesson.passage}`;
  if(targets.length!==20)console.log('SHORT',key,targets.length,'candidates from',lesson.items.length,'vocabulary items');
  for(const target of targets)if(!target.meaningVi)untranslated[norm(target.quote)]=target.clue;
  const hash=crypto.createHash('sha256').update('reasy-scan-cam-'+key).digest('hex');
  const uuid=hash.slice(0,8)+'-'+hash.slice(8,12)+'-4'+hash.slice(13,16)+'-8'+hash.slice(17,20)+'-'+hash.slice(20,32);
  levels.push({id:uuid,book:lesson.book,test:lesson.test,passage:lesson.passage,title:`CAM ${lesson.book} · Test ${lesson.test} · Passage ${lesson.passage} – ${lesson.title}`.slice(0,120),text,targets,count:targets.length,hintLimit:5,timeLimitMin:0,folder:`Cambridge IELTS ${lesson.book}`});
}
for(const bookNo of [18,19,20]){
  const relevant=[...lessons.values()].filter(lesson=>lesson.book===bookNo);if(relevant.length!==12)throw Error('Missing passages for CAM '+bookNo);
  const book={id:`boost-cam${bookNo}`,title:`Boost Your Vocabulary · Cambridge IELTS ${bookNo}`,chapters:[1,2,3,4].map(test=>({id:`test-${test}`,title:`Test ${test}`,lessons:relevant.filter(lesson=>lesson.test===test).map(lesson=>({id:`test-${test}-passage-${lesson.passage}`,title:`Reading Passage ${lesson.passage}`,description:lesson.title,kind:'vocabulary',items:lesson.items}))}))};
  fs.writeFileSync(path.join(root,'public',`cam${bookNo}.json`),JSON.stringify(book));
}
fs.writeFileSync(path.join(root,'shared','scanning-cam-catalog.json'),JSON.stringify(levels));
if(Object.keys(untranslated).length)console.log(untranslated);
console.log('Passages:',levels.length,'targets:',levels.reduce((n,l)=>n+l.targets.length,0),'untranslated unique terms:',Object.keys(untranslated).length);
