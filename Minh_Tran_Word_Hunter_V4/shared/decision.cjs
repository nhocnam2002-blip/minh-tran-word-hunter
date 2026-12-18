'use strict';
const bank=require('./decision-bank.json');
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim();
const wordKey=value=>normalize(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop=new Set('the a an and or of to in for on with that this these those are were was is be been by from as which at their they it its have has had can could would should may might will into than some not no'.split(' '));
const synonyms=[['reduce','decrease','cut','lower'],['moved','relocation','relocate','transferred'],['closer','nearer'],['consumers','users','customers'],['set up','established','founded'],['reach','increase to','rise to'],['largest','biggest','greatest','leading'],['employment','employer','jobs'],['difficulty','difficult','problems','challenges'],['ascertain','measure','determine'],['greater','higher','more'],['contradict','paradoxical','conflict'],['readying','preparedness','preparation'],['linked','connected','joined'],['first time','first ever'],['major','main','most important','primary'],['source of income','earnings','revenue'],['the availability of','number of','access to'],['direction','regulation','guidance'],['lack','do not have','absence of'],['developing','develop','acquire'],['impressive grades','high examination results'],['disadvantage','drawback','limitation'],['would need','would require','requires'],['not fixed','move on rails','movable'],['increase','grew','growth','rise','expand'],['rapidly','astonishing rate','quickly'],['support','agreed','backing'],['funding','finance','financial support'],['negative articles','critical articles'],['covered with','laid on top'],['build','construct','constructed'],['forests','woodland'],['fuel','firewood'],['clearing land','cleared the forests'],['go fishing','for fishing'],['food source','ate','diet'],['destroyed','did not grow back','didn’t grow back'],['power','dominance'],['great deal','a lot of','large amount'],['transporting','hauled','moving'],['personality','character','temperaments'],['change','transformation','reshape'],['traditionally believed','long held'],['easiest','less challenging'],['different','diverse','variety'],['learn','mastering'],['happiness','joy'],['improve','favorable impact','beneficial effect'],['lower staff','reducing','reduced'],['company','organizational'],['staff','employees','employee'],['important aim','motivated by'],['cannot','inability to','unable to'],['death','killed'],['rise in the deaths','number of','increased'],['available','compete','availability'],['protect','protecting','preserving'],['diseases','spread diseases'],['receive','obtain','get'],['animals','species'],['research','study','findings'],['attitude','opinion','view'],['initially','at first','originally'],['previously','formerly','in the past'],['frequently','often','regularly'],['rarely','seldom','infrequent'],['only','sole','exclusively'],['all','every','entire'],['significant','substantial','considerable'],['number','amount','quantity'],['costly','expensive'],['cheap','inexpensive'],['successful','effective'],['evidence','proof'],['detect','identify','discover'],['take place','occur','happen'],['require','need'],['aim','goal','objective'],['reason','cause','factor'],['result','outcome','effect'],['played with','started playing with'],['designed','invented','created']];
const phrasePattern=phrase=>new RegExp('(?:^|[^\\p{L}\\p{N}])('+phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')(?![\\p{L}\\p{N}])','iu');
function pairsFor(question,evidence){
  const pairs=[],seen=new Set();
  const add=(left,right)=>{const key=normalize(left);if(!seen.has(key)){pairs.push([left,right]);seen.add(key);}};
  for(const group of synonyms){
    const left=group.map(word=>question.match(phrasePattern(word))?.[1]).find(Boolean);
    const right=group.map(word=>evidence.match(phrasePattern(word))?.[1]).find(word=>word&&normalize(word)!==normalize(left));
    if(left&&right)add(left,right);
  }
  const tokens=question.match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu)||[];
  for(let size=3;size>0&&pairs.length<4;size--){
    for(let i=0;i<=tokens.length-size&&pairs.length<4;i++){
      const phrase=tokens.slice(i,i+size).join(' ');
      if(tokens.slice(i,i+size).every(token=>stop.has(normalize(token))||token.length<3))continue;
      if(pairs.some(([left])=>normalize(left).includes(normalize(phrase))||normalize(phrase).includes(normalize(left))))continue;
      const match=evidence.match(phrasePattern(phrase));if(match)add(phrase,match[1]);
    }
  }
  return pairs.slice(0,4);
}
function focus(q){
  if(!q.group)return q.question;
  const marker='['+q.original+']';
  const at=q.question.indexOf(marker);
  if(at<0)return q.question;
  const start=Math.max(q.question.lastIndexOf('. ',at)+1,q.question.lastIndexOf('\n',at)+1,0);
  const punctuation=q.question.indexOf('. ',at),line=q.question.indexOf('\n',at);
  const end=Math.min(...[punctuation<0?q.question.length:punctuation+1,line<0?q.question.length:line]);
  return q.question.slice(start,end).trim();
}
function relevantSentence(prompt,evidence){
  const words=new Set(wordKey(prompt).split(' ').filter(word=>word.length>2&&!stop.has(word)));
  const sentences=evidence.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[evidence];
  const score=sentence=>wordKey(sentence).split(' ').reduce((sum,word)=>sum+Number(words.has(word)),0);
  return sentences.reduce((best,sentence)=>score(sentence)>score(best)?sentence:best,sentences[0]).trim();
}
const specific={
  'tfng-1':{pairs:[['reduce production costs','to reduce production costs'],['moved closer','hundreds or even thousands of kilometres away'],['consumers','users']],explanation:'Bài đọc xác nhận việc di dời nhà máy nhằm giảm chi phí, nhưng các cơ sở sản xuất có thể ở cách xa người sử dụng hàng trăm hoặc hàng nghìn kilomet. Hướng di chuyển trong mệnh đề bị đảo ngược.',distractor:'Khớp mục đích giảm chi phí nhưng bỏ qua vị trí của nơi sản xuất.',strategy:'Đối chiếu cả lý do và quan hệ khoảng cách.'},
  'tfng-2':{pairs:[['30 years ago','in 30 years’ time'],['European Council','Gothenburg European Council']],explanation:'Con số 30 năm nói về thời điểm mục tiêu hệ thống giao thông bền vững sẽ được thực hiện, không nói Hội đồng được thành lập khi nào.',distractor:'Gắn một mốc thời gian đúng với sự kiện khác.',strategy:'Kiểm tra sự kiện mà mỗi mốc thời gian bổ nghĩa.'},
  'tfng-3':{pairs:[['predicted to reach 739 billion tonnes','increase by around 50% to 1,113 billion tonnes'],['739 billion tonnes','recorded in 1990']],explanation:'739 tỷ tấn là lượng phát thải năm 1990; dự báo cho năm 2020 là 1.113 tỷ tấn.',distractor:'Đánh tráo số liệu quá khứ và số liệu dự báo.',strategy:'Ghép từng số liệu với đúng thời điểm.'},
  'tfng-4':{pairs:[['largest employment figures','largest industry … including … employment'],['travel and tourism industry','travel and tourism']],explanation:'Thông tin xếp du lịch và lữ hành là ngành lớn nhất thế giới trên nhiều thước đo kinh tế, trong đó có việc làm. Mệnh đề diễn đạt lại thước đo này.',distractor:'Bị nhiễu bởi các thước đo khác như đầu tư và thuế.',strategy:'Xác định đúng tiêu chí được hỏi.'},
  'tfng-5':{pairs:[['over six per cent','over 6 per cent'],['Australian gross national product','world’s gross national product']],explanation:'Đoạn đọc nói đến hơn 6% tổng sản phẩm quốc dân của thế giới. Không có số liệu riêng về nước Úc trong thông tin được cung cấp.',distractor:'Đổi phạm vi toàn cầu thành một quốc gia.',strategy:'Kiểm tra đối tượng và phạm vi của số liệu.'},
  'tfng-7':{pairs:[['visitor spending','spending by visitors'],['residents','local residents'],['always greater','Không có so sánh mức chi tiêu']],explanation:'Đoạn trích cho biết các cơ sở phục vụ cả khách du lịch và cư dân địa phương, khiến chi tiêu của khách dễ bị đánh giá thấp. Không có khẳng định rằng khách luôn chi nhiều hơn cư dân.',distractor:'Suy ra quan hệ so sánh từ hai nhóm đối tượng được nhắc đến.',strategy:'Tìm căn cứ trực tiếp cho từ tuyệt đối và quan hệ so sánh.'},
  'tfng-8':{pairs:[['initially seem to contradict','sounds paradoxical'],['chlorophyll','light-absorbing chemical']],explanation:'Giả thuyết cho rằng sắc tố đỏ bảo vệ chlorophyll khỏi quá nhiều ánh sáng nghe có vẻ nghịch lý, vì chlorophyll vốn là chất hấp thụ ánh sáng.',distractor:'Nhầm tính nghịch lý ban đầu của giả thuyết với việc giả thuyết đã bị bác bỏ.',strategy:'Chú ý sắc thái của động từ seem và cách tác giả mô tả giả thuyết.'},
  'tfng-9':{pairs:[['little progress','high marks for making progress'],['readying itself','preparedness']],explanation:'Các chuyên gia đánh giá cao sự tiến bộ của California trong công tác chuẩn bị ứng phó cháy, trái với nhận định rằng bang này tiến bộ rất ít.',distractor:'Tập trung vào thiệt hại do cháy mà bỏ qua đánh giá về sự chuẩn bị.',strategy:'So sánh từ chỉ mức độ và hướng đánh giá.'}
};
function explain(q){
  if(specific[q.id])return specific[q.id];
  const prompt=focus(q),pairs=pairsFor(prompt,q.evidence);
  if(q.question.includes('Werner Fischer played with a spaghetti-strung racket that he designed himself'))return {pairs:[['played with','started playing with'],['spaghetti-strung racket','spaghetti-strung racket'],['designed himself','Không được đề cập']],explanation:'Bài đọc xác nhận Werner Fischer sử dụng loại vợt này nhưng không xác nhận ông là người tự thiết kế nó.',distractor:'Nhầm lẫn giữa việc sử dụng và việc phát minh.',strategy:'Kiểm tra chủ thể và từng hành động mà câu hỏi gán cho người đó.'};
  const answer=q.answer,anchor=pairs[0];
  if(q.blanks.length){
    const answerText=q.blanks.map(group=>group[0]).join(' / ');
    pairs.unshift([q.original?`Ô trống ${q.original}`:'Ô trống',answerText]);
    let blankIndex=0;
    const filled=q.group?prompt.replace(new RegExp('\\['+q.original+'\\]\\s*_+'),answerText):prompt.replace(/_+/g,()=>q.blanks[blankIndex++]?.[0]||'__________');
    return {pairs,explanation:`Điền “${answerText}” theo đáp án nguồn. ${anchor?`Cụm “${anchor[0]}” trong câu hỏi giúp định vị “${anchor[1]}” trong đoạn đọc. `:''}Đối chiếu câu sau khi điền: ${filled}`,distractor:'Có thể chọn nhầm từ gần vị trí đáp án hoặc từ đứng cạnh dù không phù hợp ngữ pháp của ô trống.',strategy:`Xác định từ loại cần điền, tìm dấu hiệu tương đương và kiểm tra giới hạn ${q.limit||'từ'} trước khi chốt.`};
  }
  const sentence=relevantSentence(prompt,q.evidence);
  const reference=(anchor?`Đối chiếu “${anchor[0]}” với “${anchor[1]}”. `:'')+`Câu định vị trong đoạn trích là “${sentence}”.`;
  if(answer==='NOT GIVEN')return {pairs,explanation:`Đáp án gốc là NOT GIVEN. ${reference} Đoạn trích gần nhất có thể chưa chứa đầy đủ thông tin để xác nhận hoặc bác bỏ mệnh đề; khi cần, hãy kiểm tra toàn bài đọc.`,distractor:'Chỉ thấy chủ đề hoặc một phần mệnh đề trùng khớp rồi suy ra phần còn thiếu.',strategy:'Tách các ý trong mệnh đề; chỉ chọn TRUE/YES hoặc FALSE/NO khi có căn cứ xác nhận hoặc bác bỏ.'};
  const agrees=answer==='TRUE'||answer==='YES';
  return {pairs,explanation:`Theo đáp án gốc, mệnh đề ${agrees?'phù hợp':'mâu thuẫn'} với ${q.type==='ynng'?'quan điểm tác giả':'thông tin bài đọc'}. ${reference}`,distractor:agrees?'Bị đánh lạc hướng bởi cách diễn đạt khác dù ý nghĩa tương ứng.':'Chú ý từ tuyệt đối, số liệu, thời điểm, chủ thể và các điều kiện bị đổi trong câu hỏi.',strategy:agrees?'Đối chiếu nội dung tương đương của toàn bộ mệnh đề.':'Xác định chính xác chi tiết trái ngược; nếu chưa có căn cứ đối lập, không vội chọn FALSE/NO.'};
}
const publicItem=q=>({id:q.id,type:q.type,source:q.source,question:q.question,evidence:q.evidence,limit:q.limit,original:q.original,blankCount:q.blanks.length});
const gamesById=new Map(bank.games.map(game=>[game.id,game]));
const attemptKey=id=>'decision-attempt-'+id;
const uuid=/^[a-f0-9-]{36}$/i;

module.exports=function createDecision({db,auth,fail,id}){
  const item=(game,index)=>bank.questions[game.questions[index]];
  const gameInfo=game=>({id:game.id,type:game.type,title:game.title,count:game.questions.length});
  const summary=attempt=>({id:attempt.id,gameId:attempt.gameId,answered:attempt.answers.length,score:attempt.answers.filter(answer=>answer.correct).length,completed:attempt.completed});
  const review=(q,answer)=>({source:q.source,question:q.question,evidence:q.evidence,answer:q.answer,chosen:answer.values,correct:answer.correct,...explain(q)});
  async function ownAttempt(b,user){
    if(typeof b.attemptId!=='string'||!uuid.test(b.attemptId))fail('Invalid attempt.');
    const [row]=await db('wh_workspace','id=eq.'+attemptKey(b.attemptId)+'&select=data');
    if(!row?.data||row.data.userId!==user.sub)fail('Attempt not found.',404);
    return row.data;
  }
  return async function decision(action,b,event){
    const user=await auth.requireUser(event,['student','teacher','admin']);
    if(action==='decisionList'){
      const completed=new Set();
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.decision-attempt-*&data->>userId=eq.'+encodeURIComponent(user.sub)+'&data->>completed=eq.true&select=gameId:data->>gameId&order=id&limit=200&offset='+offset);
        rows.forEach(row=>completed.add(row.gameId));if(rows.length<200)break;
      }
      return {types:bank.types,games:bank.games.map(g=>({...gameInfo(g),completed:completed.has(g.id)}))};
    }
    if(action==='decisionStart'){
      const game=gamesById.get(b.gameId);if(!game)fail('Activity not found.',404);
      const attempt={id:id(),userId:user.sub,gameId:game.id,answers:[],completed:false,revision:id(),createdAt:new Date().toISOString()};
      await db('wh_workspace','','POST',{id:attemptKey(attempt.id),data:attempt},true);
      return {attempt:summary(attempt),game:gameInfo(game),question:publicItem(item(game,0))};
    }
    if(!['decisionAnswer','decisionState'].includes(action))fail('Unknown action.',404);
    const attempt=await ownAttempt(b,user),game=gamesById.get(attempt.gameId),index=attempt.answers.length;
    if(action==='decisionState')return {attempt:summary(attempt),game:gameInfo(game),...(attempt.completed?{review:attempt.answers.map((answer,i)=>review(item(game,i),answer))}:{question:publicItem(item(game,index))})};
    if(!Number.isInteger(b.index)||b.index<0||b.index>=game.questions.length)fail('Invalid question.');
    if(b.index<index)return {attempt:summary(attempt),review:review(item(game,b.index),attempt.answers[b.index])};
    if(attempt.completed||b.index!==index)fail('Question changed. Reload and try again.',409);
    const q=item(game,index),count=q.blanks.length||1;
    if(!Array.isArray(b.values)||b.values.length!==count||b.values.some(value=>typeof value!=='string'||value.length>100||!value.trim()))fail('Enter an answer for each blank.');
    const values=b.values.map(value=>value.trim());
    const correct=q.blanks.length?q.blanks.every((options,i)=>options.some(option=>normalize(option)===normalize(values[i]))):normalize(q.answer)===normalize(values[0]);
    const answer={values,correct};
    const next={...attempt,revision:id(),answers:[...attempt.answers,answer],completed:index+1===game.questions.length};
    const rows=await db('wh_workspace','id=eq.'+attemptKey(attempt.id)+'&data->>revision=eq.'+attempt.revision,'PATCH',{data:next});
    if(!rows.length)fail('Answer already processed. Please retry.',409);
    return {attempt:summary(next),review:review(q,answer)};
  };
};
