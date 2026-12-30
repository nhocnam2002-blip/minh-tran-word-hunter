(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.WhReadingReasoning=api;
})(typeof window==='object'?window:null,()=>{
  'use strict';
  const text=value=>String(value??'').trim();
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const norm=value=>text(value).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/[‘’]/g,"'");
  const judgment=q=>['tfng','ynng'].includes(q.type);
  const completion=q=>['sentence-completion','summary-completion','note-completion','table-completion','flowchart-completion','diagram-label','short-answer'].includes(q.type)&&(q.type==='summary-completion'||!q.choices?.length);
  const splitSource=value=>{
    const s=text(value),match=s.match(/(?:^|\n)\s*(?:Giải thích\/Minh chứng từ tài liệu gốc|Minh chứng từ tài liệu gốc|Source explanation|Source evidence)\s*:\s*/i);
    return match?{analysis:s.slice(0,match.index).trim(),source:s.slice(match.index+match[0].length).trim()}:{analysis:s,source:''};
  };
  function pairs(value){
    const rows=[];
    let current=null;
    for(const line of text(value).split(/\r?\n/).map(text).filter(Boolean)){
      const match=line.match(/^(.+?)\s*(↔|⇔|≠|≈|~|→|=>|\s=\s)\s*(.+)$/u);
      if(match){
        current={question:match[1].replace(/^[•\-]\s*/,''),passage:match[3],symbol:match[2].trim()};
        rows.push(current);
      }else if(current){
        current.passage+=' '+line;
      }else rows.push({note:line});
    }
    return rows;
  }
  // Read the exact blank in a grouped summary, note, table, or flowchart.
  // Do not accidentally use another question's blank as a grammar clue.
  function contextFor(q,item,test){
    const prompt=text(q.prompt||item.prompt);
    const number=q.originalNumber||item.number;
    const marker='[['+number+']]';
    const group=test.questionGroups?.find(g=>g.id===q.groupId);
    const content=text(group?.content);
    if(content.includes(marker)){
      const lines=content.split(/\r?\n/);
      const line=lines.findIndex(s=>s.includes(marker));
      let context=lines[line];
      if(q.type==='table-completion'&&context.includes('|'))context=context.split('|').find(cell=>cell.includes(marker))||context;
      // For OCR-wrapped lines use only the immediate neighboring context.
      if(q.type!=='table-completion'&&context.trim()===marker)context=[lines[line-1],context,lines[line+1]].filter(Boolean).join(' ');
      return {prompt:context.replace(marker,'____').replace(/\[\[\d+\]\]/g,'…'),blank:true};
    }
    return {prompt,blank:/_{2,}|\.{4,}/.test(prompt)};
  }
  function grammarClues(context,vi){
    const t=(a,b)=>vi?a:b;
    if(!context.blank)return [];
    const match=context.prompt.match(/_{2,}|\.{4,}/);
    if(!match)return [];
    const before=context.prompt.slice(0,match.index),after=context.prompt.slice(match.index+match[0].length);
    if(/\b(?:the\s+)?number of\s*$/i.test(before)){
      return [{cue:'number of',detail:t('Sau “number of” thường là cụm danh từ đếm được số nhiều. Nhìn thêm các từ sau chỗ trống để biết thứ gì được đếm.','“Number of” normally introduces a plural countable noun phrase. Check the words after the blank to identify what is being counted.')}];
    }
    const article=before.match(/\b(a|an)\s*$/i);
    if(article)return [{cue:article[1],detail:t('“a/an” mở đầu cụm danh từ đếm được số ít. Chỗ trống có thể là danh từ hoặc từ bổ nghĩa cho danh từ phía sau.','“A/an” introduces a singular countable noun phrase. The blank may be the noun or a modifier before a following noun.')}];
    const quantity=before.match(/\b(how many|many|several|a few|both)\s*$/i);
    if(quantity)return [{cue:quantity[1],detail:t('Đây là dấu hiệu của cụm danh từ đếm được số nhiều. Hãy xem từ phía sau chỗ trống trước khi quyết định dạng từ.','This signals a plural countable noun phrase. Check the following words before deciding the word form.')}];
    const modal=before.match(/\b(can|could|must|should|may|might|will|would)\s*$/i);
    if(modal)return [{cue:modal[1],detail:t('Sau động từ khuyết thiếu thường là động từ nguyên mẫu. Kiểm tra xem chỗ trống có phải vị trí động từ hay đứng trước một từ khác.','A modal normally takes a base-form verb. Check whether the blank is the verb or comes before another word.')}];
    const unit=after.match(/^\s*(%|percent\b|per cent\b|years?\b|months?\b|days?\b|kilometres?\b|kilometers?\b|metres?\b|meters?\b|kg\b|kilograms?\b)/i);
    if(unit)return [{cue:unit[1],detail:t('Đơn vị sau chỗ trống là dấu hiệu cần kiểm tra số lượng. Đối chiếu đúng con số và đúng đơn vị trong bài.','The unit following the blank is a clue to a quantity. Check both the number and the unit against the passage.')}];
    return [];
  }
  function emphasis(value){
    const raw=text(value),pattern=/\b(?:not given|no longer|at least|at most|more than|less than|only|all|always|never|none|every|both|most|mainly|some|many|few|more|less|first|last|before|after|during|increase[sd]?|decrease[sd]?|decline[sd]?|same|different|\d+(?:\.\d+)?)\b/gi;
    let html='',end=0;
    for(const m of raw.matchAll(pattern)){
      html+=esc(raw.slice(end,m.index))+'<mark class="rr-signal">'+esc(m[0])+'</mark>';
      end=m.index+m[0].length;
    }
    return html+esc(raw.slice(end));
  }
  function guidance(q,vi){
    const t=(a,b)=>vi?a:b;
    if(judgment(q))return t('Tách câu thành đối tượng + điều được khẳng định. Để ý nơi chốn, thời gian, số lượng và các từ giới hạn.','Separate the subject from the claim. Check place, time, quantity and limiting words.');
    if(q.type==='summary-completion'&&q.choices?.length)return t('Đọc cả câu tóm tắt. Loại các từ sai ngữ pháp trước, rồi đối chiếu nghĩa của những từ còn lại với bài đọc.','Read the whole summary sentence. Filter the word bank by grammar, then check the remaining meanings against the passage.');
    if(completion(q))return q.type==='short-answer'?t('Tìm đúng loại thông tin câu hỏi cần: người, nơi, số lượng, lý do hay sự vật.','Identify the information required: a person, place, quantity, reason or thing.'):t('Đọc cả phần trước và sau chỗ trống để hiểu câu đang thiếu ý gì.','Read both sides of the blank to identify the missing information.');
    if(q.type==='matching-headings')return t('Xác định chủ đề và ý chính của cả đoạn, không chỉ một câu ví dụ.','Identify the topic and main idea of the whole paragraph, not just one example.');
    if(q.type==='matching-information')return t('Tìm đúng chi tiết được hỏi; không cần đó là ý chính của đoạn.','Find the specific detail requested; it need not be the paragraph’s main idea.');
    if(q.type==='matching-names'||q.type==='matching-features')return t('Xác định người/nhóm được nhắc đến và thông tin thực sự thuộc về họ.','Identify the person or group and the information actually attributed to them.');
    if(q.type==='matching-endings')return t('Ghép phần đầu và phần cuối thành một câu đúng cả ngữ pháp lẫn nội dung bài.','Join the beginning and ending so the whole sentence is grammatical and supported.');
    return t('Xác định điều đề hỏi rồi so sánh từng phương án với thông tin trong bài.','Identify what is being asked and compare each option with the passage.');
  }
  function trapGuide(q,vi){
    const t=(a,b)=>vi?a:b;
    if(judgment(q))return t('Không nhầm “không được đề cập” với “bị phủ nhận”. Từ giống nhau chưa đủ: phải so sánh cả ý.','Do not confuse missing information with a contradiction. Shared words alone do not establish the same claim.');
    if(completion(q))return t('Đừng chọn từ chỉ vì đứng gần keyword. Kiểm tra nghĩa, dạng từ, chính tả và giới hạn từ.','Do not choose a word just because it is near a keyword. Check meaning, form, spelling and the word limit.');
    if(q.type==='matching-headings')return t('Một heading có từ giống bài nhưng chỉ tóm tắt chi tiết nhỏ vẫn có thể sai.','A heading that shares words with the paragraph but summarizes only a minor detail can be wrong.');
    if(q.type==='matching-information')return t('Đừng chọn đoạn chỉ nhắc đến chủ đề chung mà không chứa chi tiết đề hỏi.','Avoid a paragraph that merely mentions the general topic without the requested detail.');
    return t('Một phương án có từ giống bài vẫn có thể sai về chủ thể, quan hệ, điều kiện hoặc phạm vi.','An option can share vocabulary with the passage but misstate the subject, relationship, condition or scope.');
  }
  function verdict(q,expected,vi){
    if(!judgment(q))return null;
    const t=(a,b)=>vi?a:b,answer=norm(expected[0]);
    const yes=q.type==='ynng';
    const cards=[
      {key:yes?'yes':'true',label:yes?'YES':'TRUE',detail:t(yes?'Trùng với quan điểm tác giả':'Cùng ý với bài đọc',yes?'Agrees with the writer':'Same meaning as the passage'),tone:'agree'},
      {key:yes?'no':'false',label:yes?'NO':'FALSE',detail:t(yes?'Trái với quan điểm tác giả':'Bài nêu ý trái ngược',yes?'Contradicts the writer':'The passage contradicts it'),tone:'oppose'},
      {key:'not given',label:'NOT GIVEN',detail:t('Chưa đủ thông tin để kết luận','Insufficient information to decide'),tone:'missing'}
    ];
    return {cards,selected:cards.find(card=>card.key===answer)};
  }
  function choiceLabel(q,value){
    return String(value??'').split(',').map(part=>{
      const key=norm(part);
      return q.choices?.find(c=>norm(c.value)===key)?.label||(judgment(q)?key.toUpperCase():part.trim());
    }).filter(Boolean).join(', ');
  }
  function render({test,q,item,evidence='',evidenceKind='',language='vi'}){
    if(!q||!item)return '';
    const vi=language==='vi',t=(a,b)=>vi?a:b;
    const context=contextFor(q,item,test),authored=q.reasoning||{};
    const expected=Array.isArray(item.expected)?item.expected:[],answers=expected.map(value=>choiceLabel(q,value));
    const wordBank=q.type==='summary-completion'&&q.choices?.length>0;
    const inserted=wordBank?text(answers[0]).replace(/^[A-Za-z0-9]+[.):\-]\s+/,''):answers[0];
    const correct=answers.join(' / ');
    const given=choiceLabel(q,item.answer);
    const decision=verdict(q,expected,vi);
    const {analysis,source}=splitSource(q.explanation||item.explanation);
    const mapping=pairs(q.paraphrases);
    const steps=[];
    function step(title,body,kind=''){
      steps.push('<li class="rr-step '+kind+'"><span class="rr-step-index" aria-hidden="true">'+(steps.length+1)+'</span><div class="rr-step-body"><h4>'+title+'</h4>'+body+'</div></li>');
    }
    const para=(value,cls='rr-copy')=>text(value)?'<p class="'+cls+'">'+esc(value)+'</p>':'';
    step(t('Hiểu câu hỏi','Understand the question'),
      '<div class="rr-question" lang="en">'+emphasis(context.prompt)+'</div>'+
      para(authored.meaning,'rr-meaning')+para(authored.focus||guidance(q,vi)));
    if(completion(q)){
      const clues=grammarClues(context,vi);
      const limit=wordBank?'<span class="rr-limit">'+t('Chọn từ hoặc cụm từ trong danh sách','Choose from the word bank')+'</span>':Number(q.limit)>0?'<span class="rr-limit">'+t('Giới hạn chấm: tối đa ','Grading limit: up to ')+Number(q.limit)+t(' từ',' word(s)')+'</span>':'';
      step(wordBank?t('Lọc từ theo ngữ pháp và nghĩa','Filter by grammar and meaning'):t(q.type==='short-answer'?'Xác định thông tin cần tìm':'Dự đoán loại từ','Predict the required information / word form'),
        limit+(text(authored.grammar)?para(authored.grammar):clues.length?clues.map(clue=>'<div class="rr-clue"><b lang="en">'+esc(clue.cue)+'</b>'+para(clue.detail)+'</div>').join(''):para(q.type==='short-answer'?t('Chú ý từ để hỏi: who (ai), where (ở đâu), when (khi nào), how many (bao nhiêu), why (vì sao).','Check the question word: who, where, when, how many or why.'):t('Nhìn từ đứng trước và sau vị trí cần điền để đoán ý và dạng từ; sau đó xác nhận trong bài.','Use the surrounding words to predict the meaning and word form, then verify them in the passage.'))));
    }
    step(t('Giải mã keyword & paraphrase','Decode keywords & paraphrases'),
      mapping.length?'<div class="rr-pairs"><div class="rr-pair-head"><span>'+t('Trong câu hỏi','Question')+'</span><span>'+t('Trong bài / nhận xét','Passage / notes')+'</span></div>'+
      mapping.map(row=>row.note?para(row.note,'rr-pair-note'):'<div class="rr-pair"><div>'+esc(row.question)+'</div><span class="rr-pair-arrow" aria-hidden="true">'+esc(row.symbol)+'</span><div>'+esc(row.passage)+'</div></div>').join('')+'</div>':
      para(t('Chưa có cặp paraphrase riêng cho câu này. Đối chiếu ý của từ khóa với phần thông tin bên dưới.','No separate paraphrase pairs are saved for this question. Compare the meaning of its keywords with the information below.')));
    const evidenceLabel=decision?.selected?.key==='not given'?t('Thông tin liên quan (không đủ để kết luận)','Related information (not conclusive)'):
      evidenceKind==='sentence'?t('Câu chứa thông tin','Evidence sentence'):t('Đoạn thông tin đã lưu','Saved passage location');
    const quote=evidence?'<div class="rr-evidence"><span>'+evidenceLabel+'</span><blockquote lang="en">'+esc(evidence)+'</blockquote></div>':
      para(t('Chưa có vị trí minh chứng đã xác minh cho câu này.','No verified passage location is saved for this question.'),'rr-missing');
    const sourceNote=source?'<details class="rr-source"'+(!evidence?' open':'')+'><summary>'+t('Ghi chú từ tài liệu nguồn (tham khảo)','Source notes (reference)')+'</summary>'+para(source)+'</details>':'';
    const logic=decision?'<div class="rr-decision" aria-label="'+t('Đối chiếu ba khả năng','Compare the three outcomes')+'">'+decision.cards.map(card=>{
      const active=card.key===decision.selected?.key;
      return '<div class="rr-decision-card '+card.tone+(active?' is-selected':'')+'"'+(active?' aria-current="true"':'')+'><b>'+card.label+(active?' <span aria-label="'+t('Đáp án đúng','Correct answer')+'">✓</span>':'')+'</b><span>'+card.detail+'</span></div>';
    }).join('')+'</div>':'';
    step(t('So sánh & đối chiếu','Compare the evidence'),
      quote+para(authored.evidenceMeaning,'rr-meaning')+para(authored.comparison||analysis)+logic+sourceNote,'rr-compare');
    const traps=text(q.distractors);
    const resultContext=completion(q)&&context.blank&&!q.pairGroup&&answers.length===1?
      context.prompt.split(/(_{2,}|\.{4,})/,3):null;
    step(t('Nhận diện bẫy','Spot the trap'),para(traps||trapGuide(q,vi)),'rr-trap');
    step(t('Chốt đáp án','Final answer'),
      '<div class="rr-final"><div class="rr-final-top"><span>'+t('Đáp án đúng','Correct answer')+'</span><strong>'+esc(correct||'—')+'</strong></div>'+
      '<div class="rr-attempt '+(item.correct?'is-correct':given?'is-wrong':'is-empty')+'"><span>'+t('Bạn đã trả lời','Your answer')+'</span><b>'+esc(given||t('Bỏ trống','Unanswered'))+'</b></div>'+
      (resultContext?'<p class="rr-completed" lang="en">'+esc(resultContext[0])+'<mark>'+esc(inserted)+'</mark>'+esc(resultContext[2]||'')+'</p>':'')+
      (q.pairGroup?para(t('Các đáp án trong nhóm có thể đổi thứ tự, mỗi đáp án chỉ dùng một lần.','Answers in this group may be in any order; use each once.')):'')+'</div>','rr-conclusion');
    return '<div class="rr-guide" lang="'+(vi?'vi':'en')+'"><div class="rr-guide-heading"><span class="rr-guide-icon" aria-hidden="true">↳</span><div><strong>'+t('Bản đồ tư duy lời giải','Reasoning map')+'</strong><small>'+t('Theo từng bước từ câu hỏi đến đáp án','Follow the reasoning from question to answer')+'</small></div></div><ol class="rr-steps">'+steps.join('')+'</ol></div>';
  }
  return {render,contextFor,grammarClues,pairs,splitSource,verdict};
});
