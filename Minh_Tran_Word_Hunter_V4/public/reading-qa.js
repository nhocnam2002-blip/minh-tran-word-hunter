'use strict';
const test={"id":"sample-garden","revision":"sample-1","title":"The Rooftop Garden","source":"Sample test · IELTS Academic Reading","minutes":12,"published":true,"protected":true,"owner":"system","questionGroups":[],"passage":"In 2018, the residents of a six-storey apartment building in Bristol turned an unused roof into a small garden. The project began when two neighbours noticed that the roof received sunlight for most of the day. Before planting, they asked an engineer to check how much weight the roof could carry. He recommended lightweight containers rather than deep beds filled with soil.\n\nAt first, the gardeners watered the plants with tap water. During their second summer, they installed a tank to collect rainwater from a nearby section of roof. The tank reduced the amount of tap water they used, although it was sometimes empty during long dry periods. Volunteers took turns checking the plants in the early morning.\n\nThe group initially expected the garden to be most useful as a source of fresh vegetables. In a survey after three years, however, most participants said the main benefit was meeting neighbours they had rarely spoken to. The residents now hold a monthly workshop for other buildings interested in starting similar projects.","questions":[{"limit":0,"options":[],"room":"Room 1","type":"tfng","prompt":"The building is in Bristol.","choices":[{"value":"true","label":"TRUE"},{"value":"false","label":"FALSE"},{"value":"not given","label":"NOT GIVEN"}],"hasLens":true,"answers":["true"],"explanation":"The location is given in paragraph A.","hintSentence":"In 2018, the residents of a six-storey apartment building in Bristol turned an unused roof into a small garden.","hintParagraphs":"A"},{"limit":0,"options":[],"room":"Room 2","type":"tfng","prompt":"The engineer advised the residents to use deep beds.","choices":[{"value":"true","label":"TRUE"},{"value":"false","label":"FALSE"},{"value":"not given","label":"NOT GIVEN"}],"hasLens":true,"answers":["false"],"explanation":"He recommended lightweight containers.","hintSentence":"He recommended lightweight containers rather than deep beds filled with soil.","hintParagraphs":"A"},{"limit":0,"options":[],"room":"Room 3","type":"tfng","prompt":"The engineer lived in the building.","choices":[{"value":"true","label":"TRUE"},{"value":"false","label":"FALSE"},{"value":"not given","label":"NOT GIVEN"}],"hasLens":false,"answers":["not given"],"explanation":"The passage does not state where the engineer lived.","hintParagraphs":"A"},{"limit":1,"options":[],"room":"Room 4","type":"sentence-completion","prompt":"The tank was installed to collect ____.","choices":[],"hasLens":true,"answers":["rainwater"],"explanation":"The tank collected rainwater.","hintSentence":"During their second summer, they installed a tank to collect rainwater from a nearby section of roof.","hintParagraphs":"B"},{"limit":1,"options":[],"room":"Room 5","type":"sentence-completion","prompt":"The residents now run a monthly ____.","choices":[],"hasLens":true,"answers":["workshop"],"explanation":"They hold a monthly workshop.","hintSentence":"The residents now hold a monthly workshop for other buildings interested in starting similar projects.","hintParagraphs":"C"}],"chestMessage":"You escaped the rooftop garden!"};
const statuses=Array.from({length:10},(_,i)=>[i<6?'incorrect':'correct',i<7?'incorrect':'correct',i<3?'incorrect':'correct','correct',i===0?'unanswered':'correct']);
const students=statuses.map((statuses,i)=>({id:'mock-'+i,name:'Demo Student '+(i+1),statuses,score:statuses.filter(s=>s==='correct').length,seconds:100+i*10})).sort((a,b)=>b.score-a.score||a.seconds-b.seconds);
students.forEach((s,i)=>s.rank=i&&s.score===students[i-1].score?students[i-1].rank:i+1);
const questions=test.questions.map((q,index)=>{const incorrect=statuses.filter(s=>s[index]==='incorrect').length,unanswered=statuses.filter(s=>s[index]==='unanswered').length,wrong=incorrect+unanswered,rate=wrong*10;return {index,number:index+1,total:10,incorrect,unanswered,wrong,rate,severity:rate>60?'high':rate>30?'medium':rate>0?'low':'none'}});
const mockReviewTest={...test,questions:test.questions.map(({answers,explanation,paraphrases,distractors,...q})=>q)};
const commonAnswers=['FALSE','TRUE','TRUE','',''];questions.forEach((q,i)=>{q.commonWrong=commonAnswers[i]?[{answer:commonAnswers[i],count:q.incorrect}]:[];q.otherTiedWrong=0});
let room,revision,notes,copied;
function reset(){room={id:'qa-mock-room',title:test.title,mode:'studio',status:'active',count:5,minutes:12,startedAt:Date.now()};revision='mock-1';notes=[];copied='';history.replaceState({},'', '/reading-qa.html');mount();}
window.WhReadingVoice={create:()=>({stop(){}})};
window.ReasyBoard=class{constructor(){this.versions={}}apply(r){return r.board}};
const root=document.querySelector('#readingApp'),out=document.querySelector('#checks');
const api=async(action,body)=>{switch(action){
case 'readingBoard':return {room,board:students.map(s=>({...s,count:5,correct:s.score,wrong:s.statuses.filter(x=>x==='incorrect').length,answered:s.statuses.filter(x=>x!=='unanswered').length,submittedAt:0}))};
case 'readingRoomEnd':room.status='finished';return {room};
case 'readingRooms':return {rooms:[room]};
case 'readingRoomAnalysis':if(room.status!=='finished')throw Error('Room active');return {room,test:mockReviewTest,questions,students,notes:structuredClone(notes),revision};
case 'readingSaveReviewNotes':if(body.revision!==revision)throw Error('Conflict');notes=structuredClone(body.notes);revision+='x';return {notes:structuredClone(notes),revision};
default:throw Error('Mock action not allowed: '+action);
}};
function mount(){window.WhReading.mount(root,{api,user:{role:'teacher',sub:'mock-teacher'},mode:'studio',roomId:room.id,host:true,copy:async url=>{copied=url;out.textContent+='\nCopied: '+url;}});}
const qs=s=>root.querySelector(s);const pause=()=>new Promise(r=>setTimeout(r,180));
const check=(b,m)=>{if(!b)throw Error(m);out.textContent+='\nPASS · '+m;};
const click=async selector=>{const el=qs(selector);if(!el)throw Error('Missing '+selector);el.click();await pause();};
function select(scope,word){const el=qs('[data-class-source="'+scope+'"]'), walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){const offset=n.textContent.indexOf(word);if(offset>=0){const r=document.createRange();r.setStart(n,offset);r.setEnd(n,offset+word.length);const s=getSelection();s.removeAllRanges();s.addRange(r);return;}}throw Error('Missing phrase '+word);}
document.querySelector('#reset').onclick=()=>{out.textContent='';reset()};
document.querySelector('#reopen').onclick=mount;
document.querySelector('#run').onclick=async()=>{out.textContent='';reset();await pause();try{
 const origConfirm=window.confirm;window.confirm=()=>true;
 try{await click('[data-read="room-end"]')}finally{window.confirm=origConfirm;}
 check(root.textContent.includes('Class analysis'),'End room opens class analysis');
 check(root.textContent.includes('10 students in this room'),'Analysis includes all 10 students');
 const rows=[...root.querySelectorAll('.read-class-table')][0].querySelectorAll('tbody tr');
 check(rows[0].textContent.includes('Q2')&&rows[0].textContent.includes('70%'),'Question table sorts by wrong rate');
 check([...rows].some(r=>r.textContent.includes('Q5')&&r.textContent.includes('1/10')&&r.textContent.includes('10%')),'Blank answer counts as wrong');
 check(root.querySelectorAll('.rate-high.read-class-rate').length===1,'70% red severity');
 const ranking=[...root.querySelectorAll('.read-class-table')][1].querySelectorAll('tbody tr');check(ranking[0].textContent.includes('5/5')&&ranking[9].textContent.includes('1/5'),'Ranking high to low');
 await click('[data-read="class-correction"]');check(root.textContent.includes('Class correction'),'Correction link opens review');
 check(root.querySelectorAll('[data-class-question]').length===5,'All questions appear');
 check(!qs('.class-option-key')&&!qs('.read-class-answer')&&!root.textContent.includes('✓'),'No marked correct option or answer key');
 check([...root.querySelectorAll('[data-class-mistakes]')].every(el=>el.hidden),'Common wrong answers are hidden initially');
 await click('[data-class-question="0"] [data-read="class-toggle-mistake"]');
 check(!qs('#class-mistake-0').hidden&&qs('#class-mistake-0').textContent.includes('FALSE')&&qs('#class-mistake-0').textContent.includes('6 students')&&qs('#class-mistake-1').hidden,'Reveal only this question’s top wrong answer and count');
 await click('[data-class-question="0"] [data-read="class-toggle-mistake"]');check(qs('#class-mistake-0').hidden,'Common wrong answer can be hidden again');
 check(!qs('[data-class-question="4"] [data-read="class-toggle-mistake"]'),'Blank-only question has no wrong response to reveal');
 check(qs('[data-class-question="0"]').classList.contains('rate-medium')&&qs('[data-class-question="2"]').classList.contains('rate-low')&&qs('[data-class-question="3"]').classList.contains('rate-none'),'60% yellow, 30% green, 0% white');
 await click('[data-class-question="1"] [data-read="class-locate"]');check([...root.querySelectorAll('.class-evidence')].some(mark=>mark.textContent.includes('recommended')),'Locate info highlights source');
 check(!root.textContent.includes('He recommended lightweight containers.')&&!qs('[data-class-explanation]'),'Locate info does not show written solution');
 await click('[data-class-question="1"] [data-read="class-locate"]');check(!qs('.class-evidence'),'Clear location removes highlight');
 select('q:1:prompt','advised');await click('.read-class-toolbar [data-read="class-add-note"]');check(root.textContent.includes('Step 2'),'First phrase captured');
 select('passage','recommended');await click('.read-class-toolbar [data-read="class-add-note"]');
 check(notes.length===1&&notes[0].question.text==='advised'&&notes[0].passage.text==='recommended','Matching phrases saved');
 check(qs('[data-class-source="q:1:prompt"] .pair-color-0')&&qs('[data-class-source="passage"] .pair-color-0'),'Same color highlights');
 qs('[name="vi"]').value='khuyên / đề xuất';await click('[data-class-gloss] button[type="submit"]');check(notes[0].vi==='khuyên / đề xuất','Vietnamese meaning saved');
 await click('[data-read="copy-class-review"]');check(copied.endsWith('?host=1&view=correction'),'Correction deep link copied');
 mount();await pause();check(qs('[name="vi"]')?.value==='khuyên / đề xuất','Reopening correction restores notes');
 await click('[data-class-notes] summary');check(!qs('[data-class-notes]').open,'Notes can collapse');
 await click('[data-class-notes] summary');
 const before=out.textContent;out.textContent=before+'\nALL UI CHECKS PASSED · click Export Excel manually to verify browser download.';
 }catch(e){out.textContent+='\nFAIL · '+e.message;}};
reset();
