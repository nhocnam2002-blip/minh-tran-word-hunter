'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const guide=require('../public/reading-reasoning.js');
const {parseTest,publicQuestion}=require('../shared/reading-rules.cjs');

const item=(number,expected,answer='',correct=false)=>({number,expected,answer,correct});
const render=(q,result,extra={})=>guide.render({test:{questionGroups:[]},q,item:result,language:'vi',...extra});

test('completion maps the actual grouped blank, shows grammar cues, pairs, comparison, trap and final answer',()=>{
 const q={type:'note-completion',groupId:'g1',originalNumber:1,prompt:'Question 1',limit:1,
  reasoning:{meaning:'Trông giống nhau nhưng khác nhau về số lượng trên bàn tay.',focus:'Tìm thứ được đếm trên bàn tay.'},
  paraphrases:'appear alike ↔ resemble each other\nvary in the number ↔ two … whereas … three\non their hands ↔ on each hand',
  explanation:'Hai và ba là số lượng khác nhau; thông tin nói về ngón tay.',
  distractors:'Không chọn toes vì đó là ngón chân.', choices:[]};
 const test={questionGroups:[{id:'g1',type:'note-completion',content:'Sloths\n- appear alike, but vary in the number of [[1]] on their hands\n- [[2]]'}]};
 const html=render(q,item(1,['fingers'],'toes'),{test,evidence:'However, two-toed sloths have only two fingers on each hand, whereas three-toed sloths have three.',evidenceKind:'sentence'});
 const headings=['Hiểu câu hỏi','Dự đoán loại từ','Giải mã keyword','So sánh & đối chiếu','Nhận diện bẫy','Chốt đáp án'].map(x=>html.indexOf(x)>=0?html.indexOf(x):html.indexOf(x.replaceAll('&','&amp;')));
 assert.ok(headings.every((x,i)=>x>=0&&(!i||x>headings[i-1])),headings.join(','));
 assert.match(html,/number of/);
 assert.match(html,/danh từ đếm được số nhiều/);
 assert.match(html,/tối đa 1 từ/);
 assert.match(html,/resemble each other/);
 assert.match(html,/Không chọn toes vì đó là ngón chân/);
 assert.match(html,/<mark>fingers<\/mark> on their hands/);
 assert.match(html,/rr-attempt is-wrong/);
 assert.doesNotMatch(html,/\[\[2\]\]/);
});
test('TRUE, FALSE and NOT GIVEN highlight different comparisons and never claim a missing answer is contradicted',()=>{
 for(const [answer,tone] of [['true','agree'],['false','oppose'],['not given','missing']]){
  const q={type:'tfng',prompt:'The population of honeybees in Europe has declined.',choices:[],explanation:'Đối chiếu thông tin địa điểm.',paraphrases:'in Europe ↔ in the United States',distractors:'Không đánh đồng hai địa điểm.'};
  const html=render(q,item(12,[answer],'false',answer==='false'),{evidence:'This problem has been made worse in the United States by recent epidemics.',evidenceKind:'sentence'});
  assert.match(html,new RegExp('rr-decision-card '+tone+' is-selected'));
  assert.equal((html.match(/aria-current="true"/g)||[]).length,1);
  assert.doesNotMatch(html,/Dự đoán loại từ/);
  if(answer==='not given')assert.match(html,/Thông tin liên quan \(không đủ để kết luận\)/);
 }
 const yes=render({type:'ynng',prompt:'The writer supports the proposal.'},item(13,['no']),{language:'en'});
 assert.match(yes,/Contradicts the writer/);
 assert.match(yes,/rr-decision-card oppose is-selected/);
 assert.match(yes,/Unanswered/);
});
test('legacy bank content, choice labels and imported notes stay visible without inventing a verified source',()=>{
 const q={type:'multiple-choice',prompt:'Where did the team work?',choices:[{value:'a',label:'A. A forest'},{value:'b',label:'B. A library'}],
  explanation:'Chọn B.\n\nGiải thích/Minh chứng từ tài liệu gốc:\nThe team worked in a library.',
  paraphrases:'worked ↔ conducted research\n(no verified sentence)'};
 const html=render(q,item(3,['b'],'a'));
 assert.match(html,/Chưa có vị trí minh chứng đã xác minh/);
 assert.match(html,/<details class="rr-source" open>/);
 assert.match(html,/The team worked in a library/);
 assert.match(html,/B\. A library/);
 assert.doesNotMatch(html,/rr-decision-card/);
 assert.doesNotMatch(html,/Dự đoán loại từ/);
});
test('all supported task types render, including matching and diagrams',()=>{
 const types=['tfng','ynng','multiple-choice','multiple-answers','matching-headings','matching-information','matching-names','matching-features','matching-endings','sentence-completion','summary-completion','note-completion','table-completion','flowchart-completion','diagram-label','short-answer'];
 for(const type of types){
  const html=render({type,prompt:'A question',limit:1},item(1,[['tfng','ynng'].includes(type)?'not given':'answer']));
  assert.match(html,/rr-steps/,type);
  assert.match(html,/Chốt đáp án/,type);
 }
});
test('contextual grammar guidance stays cautious and does not assign a word class from an answer key',()=>{
 assert.equal(guide.grammarClues({blank:false,prompt:'What did the group do?'},true).length,0);
 assert.match(guide.grammarClues({blank:true,prompt:'It was an ____ experience.'},true)[0].detail,/từ bổ nghĩa/);
 assert.equal(guide.grammarClues({blank:true,prompt:'The challenge was ____.'},true).length,0);
 assert.equal(guide.pairs('a ↔ b\ncontinues here\nonly ≠ mainly')[0].passage,'b continues here');
});
test('author fields are bounded, persisted for review, and stripped before submission or teacher correction',()=>{
 const fail=message=>{throw Error(message);};
 const parsed=parseTest({title:'Fixture',passage:'A city has a library.',minutes:20,questions:[{
  type:'tfng',prompt:'The city has a library.',answers:['true'],hintSentence:'A city has a library.',
  reasoning:{meaning:'Một thành phố có thư viện.',focus:'x'.repeat(2100),grammar:9,evidenceMeaning:'Nghĩa câu minh chứng',comparison:'Phân tích cụ thể',unexpected:'ignore'}
 }]},fail);
 const q=parsed.questions[0];
 assert.equal(q.reasoning.focus.length,2000);
 assert.ok(!('grammar' in q.reasoning));
 assert.ok(!('unexpected' in q.reasoning));
 assert.equal(publicQuestion(q,[],true).reasoning.meaning,'Một thành phố có thư viện.');
 assert.equal(publicQuestion(q,[],true).reasoning.comparison,'Phân tích cụ thể');
 assert.ok(!('reasoning' in publicQuestion(q,[],false)));
 assert.ok(!('answers' in publicQuestion(q,[],false)));
});
test('untrusted text is escaped throughout the reasoning guide',()=>{
 const injection='<img src=x onerror=alert(1)>';
 const html=render({type:'short-answer',prompt:injection,reasoning:{meaning:injection,focus:injection,grammar:injection,evidenceMeaning:injection},paraphrases:injection+' ↔ '+injection,explanation:injection,distractors:injection},item(1,[injection],injection),{evidence:injection});
 assert.doesNotMatch(html,/<img src=x/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('summary word bank explains grammar, preserves the option code and inserts just its wording',()=>{
 const q={type:'summary-completion',prompt:'The team hired ____.',limit:1,
   choices:[{value:'a',label:'A. helpers'},{value:'b',label:'B. tools'}],
   reasoning:{grammar:'Cần một danh từ chỉ người.',comparison:'Tác giả nhắc đến những người phụ việc.'},
   distractors:'Tools chỉ dụng cụ.'};
 const html=render(q,item(27,['a'],'b'));
 assert.match(html,/Lọc từ theo ngữ pháp và nghĩa/);
 assert.match(html,/Cần một danh từ chỉ người/);
 assert.match(html,/A\. helpers/);
 assert.match(html,/B\. tools/);
 assert.match(html,/The team hired <mark>helpers<\/mark>\./);
 assert.doesNotMatch(html,/tối đa 1 từ/);
 for(const type of ['matching-information','multiple-choice']){
   assert.doesNotMatch(render({...q,type},item(27,['a'])),/Lọc từ theo|rr-completed/);
 }
});
