'use strict';
window.WhReading=(()=>{
  let dispose=()=>{};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const types=['tfng','ynng','multiple-choice','multiple-answers','matching-headings','matching-information','matching-names','matching-features','matching-endings','sentence-completion','summary-completion','note-completion','table-completion','flowchart-completion','diagram-label','short-answer'];
  const labels={tfng:'True / False / Not Given',ynng:'Yes / No / Not Given','multiple-choice':'Multiple Choice','multiple-answers':'Multiple Answers','matching-headings':'Matching Headings','matching-information':'Matching Information','matching-names':'Matching Names','matching-features':'Matching Features','matching-endings':'Matching Endings','sentence-completion':'Sentence Completion','summary-completion':'Summary Completion','note-completion':'Note Completion','table-completion':'Table Completion','flowchart-completion':'Flowchart Completion','diagram-label':'Diagram Label','short-answer':'Short Answer'};
  const button=(text,action,id='',cls='ghost')=>`<button type="button" class="${cls}" data-read="${action}" data-id="${esc(id)}">${esc(text)}</button>`;
  const field=(name,label,value='',type='text',extra='')=>`<label class="field"><span>${esc(label)}</span><input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const textarea=(name,label,value='',rows=4)=>`<label class="field"><span>${esc(label)}</span><textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;
  const time=seconds=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  const when=value=>value?new Date(value).toLocaleString():'—';
  const emptyQuestion=()=>({type:'short-answer',prompt:'',answers:[],limit:0,options:[],room:'',explanation:'',hintParagraphs:'',hintSentence:''});

  function marksHtml(passage,personal=[],teacher=[]){
    const marks=[...personal,...teacher.slice(0,200)].filter(mark=>!mark.scope&&mark.start>=0&&mark.end<=passage.length&&mark.end>mark.start);
    const points=[...new Set([0,passage.length,...marks.flatMap(mark=>[mark.start,mark.end])])].sort((a,b)=>a-b);
    return points.slice(0,-1).map((start,i)=>{
      const end=points[i+1],mark=marks.findLast(item=>item.start<=start&&item.end>=end),text=esc(passage.slice(start,end));
      return mark?`<mark class="read-mark read-mark-${esc(mark.color)}" title="${esc(mark.note||'')}">${text}</mark>`:text;
    }).join('');
  }
  const drawColors={yellow:'#dfb31d',blue:'#235cda',green:'#129369',pink:'#dc4b91',red:'#dc3848',purple:'#7c43ce'};
  function drawingsHtml(marks=[]){
    return marks.filter(mark=>mark.type==='draw').map(mark=>`<polyline points="${mark.points.map(([x,y])=>x+','+y).join(' ')}" fill="none" stroke="${drawColors[mark.color]||drawColors.blue}" stroke-width="5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  }
  function escapeHints(test,q){
    if(!q)return [];
    const marks=[],labels=String(q.hintParagraphs||'').toUpperCase().split(/[\s,;]+/);
    let offset=0,index=0;
    for(const match of test.passage.matchAll(/\n\s*\n|$/g)){
      const end=match.index;
      const block=test.passage.slice(offset,end);
      const label=block.match(/^\s*([A-Z])(?:[.)]\s+|\n)/)?.[1]||String.fromCharCode(65+index);
      if(block&&labels.includes(label))marks.push({start:offset,end,color:'green'});
      offset=end+match[0].length;index++;
    }
    if(q.hintSentence){
      const start=test.passage.indexOf(q.hintSentence);
      if(start>=0)marks.push({start,end:start+q.hintSentence.length,color:'blue'});
    }
    return marks;
  }

  function reviewDetails(test,q={},item){
    const marks=escapeHints(test,q);
    const mark=marks.find(m=>m.color==='blue')||marks[0];
    const evidence=mark?test.passage.slice(mark.start,mark.end):'';
    const blocks=[];
    if(evidence)blocks.push(button('🔎 Locate information','locate',item.number-1,'ghost')+'<div class="read-evidence"><mark>'+esc(evidence)+'</mark></div>');
    if(q.explanation||item.explanation)blocks.push('<section class="read-explanation"><h4>Explanation</h4><p>'+esc(q.explanation||item.explanation)+'</p></section>');
    if(q.paraphrases)blocks.push('<section class="read-paraphrases"><h4>Paraphrases &amp; synonyms</h4><p>'+esc(q.paraphrases)+'</p></section>');
    if(q.distractors)blocks.push('<section class="read-distractors"><h4>Why other answers are incorrect</h4><p>'+esc(q.distractors)+'</p></section>');
    return '<div class="read-review-details">'+blocks.join('')+'</div>';
  }

  function mount(root,{api,user,mode,roomId,attemptId,historyView=false,copy,host=false}){
    dispose();
    const controller=new AbortController(),{signal}=controller;
    let tests=[],state=null,room=null,editor=null,board=[],selectedAttempt='',poll,clock,saveTimer,saving=null,draft=null,busy=false,guestToken='',screen='',message='',editorGroups=[],drawing=false,stroke=null,contextMark=null;
    let boardCache,boardLoading=false;
    const teacher=Boolean(user&&user.role!=='student');
    const base=mode==='escape'?'/reading-escape-room':'/reading-studio';
    const visible=()=>!signal.aborted&&root.isConnected;
    const call=(action,body={})=>api(action,body,Boolean(user));
    const voice=window.WhReadingVoice.create({call,root});
    function clearTimers(){clearInterval(poll);clearInterval(clock);clearTimeout(saveTimer);}
    function route(suffix='',query=''){history.replaceState({},'',base+suffix+query);}
    function show(html){if(visible())root.innerHTML=html;}
    function enterFullscreen(){
      if(document.fullscreenElement===root||root.classList.contains('read-fullscreen-fallback'))return;
      if(root.requestFullscreen)void root.requestFullscreen().catch(()=>{if(visible())root.classList.add('read-fullscreen-fallback');});
      else root.classList.add('read-fullscreen-fallback');
    }
    function leaveFullscreen(){
      root.classList.remove('read-fullscreen-fallback');
      if(document.fullscreenElement===root)void document.exitFullscreen().catch(()=>{});
    }
    function notice(text,tone=''){message=text;const box=root.querySelector('[data-reading-status]');if(box){box.textContent=text;box.className=tone?'notice '+tone:'read-status';}}
    const statusBox=()=>'<p class="read-status" data-reading-status role="status">'+esc(message)+'</p>';
    const backButton=()=>button('← Reading Library','library');
    const ownBody=()=>({attemptId:state.attempt.id,...(guestToken?{guestToken}:{})});
    const roomLink=id=>location.origin+base+'/room/'+encodeURIComponent(id);
    function exit(){
      if(signal.aborted)return;
      leaveFullscreen();
      voice.stop();
      if(draft&&screen==='studio')void flush().catch(()=>{});
      clearTimers();controller.abort();
    }
    dispose=exit;

    async function library(){
      leaveFullscreen();
      voice.stop();clearTimers();screen='library';state=null;editor=null;message='';route();
      show('<section class="panel">Loading Reading Library…</section>');
      ({tests}=await call('readingList'));
      if(!visible())return;
      show(`<section class="panel read-intro">
        <div><h2>${mode==='studio'?'Reading Studio':'Reading Escape Room'}</h2><p>${mode==='studio'?'Complete IELTS Reading tests and track your progress.':'Solve each question to unlock the next room.'}</p></div>
        <div class="row">${button('⛶ Fullscreen','fullscreen')}${button('My Reading history','history')}${teacher?button('Online rooms','rooms')+button('+ Create test','new','','primary')+'<label class="button ghost read-import">Import JSON<input type="file" data-reading-import accept=".json,application/json"></label>':''}</div>
      </section>
      <label class="field read-search"><span>Search shared Reading Library</span><input type="search" data-reading-search placeholder="Title or source"></label>
      <div class="read-test-grid">${tests.map(test=>{
        const editable=test.id!=='sample-garden'&&(user?.role==='admin'||!test.protected&&test.owner===(user?.sub||user?.sid));
        return `<article class="panel read-test" data-read-search-text="${esc((test.title+' '+(test.source||'')).toLowerCase())}">
          ${teacher?`<div class="row"><span class="tag">${test.published?'Published':'Draft'}</span>${test.reviewRequired?'<span class="tag warn">Needs editorial review</span>':''}${test.protected?'<span class="tag purple">Admin managed</span>':''}</div>`:test.completedModes?.includes(mode)?'<div><span class="tag completed-tag">✓ Completed</span></div>':''}
          <h3>${esc(test.title)}</h3><p>${esc(test.source||'IELTS Reading')}</p><p>${test.count} questions · ${test.minutes?test.minutes+' min':'Unlimited'}</p>
          <div class="row read-actions">${button(teacher?'Preview':mode==='escape'?'Play':'Start test','start',test.id,'primary')}
            ${teacher?button('Duplicate','duplicate',test.id)+
              (editable?button('Edit','edit',test.id)+button(test.published?'Unpublish':'Publish','publish',test.id)+button('Delete','delete',test.id,'danger tiny'):'')+
              (editable&&user.role==='admin'?button(test.protected?'Unlock':'Protect','protect',test.id):'')+
              (test.published?button(mode==='studio'?'Create online room':'Create Live Room','create-room',test.id,'primary'):''):''}
          </div>
        </article>`;
      }).join('')||'<p>No tests published.</p>'}</div><p data-reading-empty hidden>No matching tests.</p>${statusBox()}`);
    }

    function editorForm(test){
      screen='editor';editor=test;editorGroups=test.questionGroups||[];
      show(`<section class="panel"><div class="sectionhead"><h2>${test.id?'Edit shared test':'Create shared test'}</h2>${backButton()}</div>
        <form data-reading-editor>
          <div class="grid">${field('title','Test title',test.title||'','text','required')}${field('source','Source / Cambridge book',test.source||'')}${field('minutes','Time limit (minutes, 0 = unlimited)',test.minutes??20,'number','min="0" max="180" required')}</div>
          ${textarea('passage','Reading passage',test.passage||'',12)}
          ${field('chestMessage','Escape Room victory message',test.chestMessage||'')}
          <h3>Questions & answer keys</h3>${test.reviewRequired?'<p class="read-hint">This imported test requires checking OCR, explanations and evidence before publishing.</p><label class="checkline"><input type="checkbox" name="reviewRequired" checked> Needs editorial review</label>':''}<p>Enter alternative correct answers separated by |. For choice questions, enter the corresponding option letters.</p>
          <div data-reading-questions>${test.questions.map(questionEditor).join('')}</div>
          <div class="row">${button('+ Add question','add-question')}${button('Download JSON','export')}</div>
          <details class="read-group-config" ${editorGroups.length?'open':''}><summary>Question groups (matching, summary, table, diagram)</summary><p>Choose a group type and use its ID in the questions below. For text and table completion, use blank markers such as [[1]].</p><div data-reading-groups>${editorGroups.map(groupEditor).join('')}</div>${button('+ Add question group','add-group')}</details>
          <p data-reading-status role="status"></p><button class="primary" type="submit">Save test</button>
        </form></section>`);
    }
    function questionEditor(q,i){
      return `<fieldset class="read-question-edit" data-reading-question><legend>Question ${i+1}</legend><div class="grid">
        <label class="field"><span>Type</span><select name="type">${types.map(type=>`<option value="${type}" ${q.type===type?'selected':''}>${labels[type]}</option>`).join('')}</select></label>
        ${field('room','Escape room name',q.room||'')}${field('limit','Word limit (0 = none)',q.limit||0,'number','min="0" max="20"')}
        ${field('groupId','Question group ID (optional)',q.groupId||'')}${field('slot','Group blank number',q.slot||0,'number','min="0" max="40"')}
      </div>${textarea('prompt','Question',q.prompt||'',2)}${textarea('options','Options (one per line)',(q.options||[]).join('\n'),3)}
      ${field('answers','Correct answer(s)',(q.answers||[]).join(' | '),'text','required')}
      ${textarea('explanation','Explanation',q.explanation||'',3)}${textarea('paraphrases','Question ↔ passage (one pair per line)',q.paraphrases||'',3)}${textarea('distractors','Why other options are incorrect',q.distractors||'',3)}<div class="grid">${field('hintParagraphs','Hint paragraph(s)',q.hintParagraphs||'')}${field('hintSentence','Key sentence copied from passage',q.hintSentence||'')}</div>
      ${button('Remove question','remove-question',i,'danger tiny')}</fieldset>`;
    }
    function groupEditor(group,index){
      return `<fieldset class="read-question-edit" data-reading-group><legend>Group ${index+1} · ${esc(group.id)}</legend>
        <div class="grid">${field('groupCode','Group ID',group.id,'text','required')}<label class="field"><span>Group type</span><select name="groupType">${types.map(type=>`<option value="${type}" ${type===group.type?'selected':''}>${labels[type]}</option>`).join('')}</select></label></div>
        ${textarea('groupOptions','Matching options (one per line)',(group.options||[]).join('\n'),3)}
        ${textarea('groupContent','Summary, notes, table or flowchart text',group.content||'',4)}
        <label class="checkline"><input type="checkbox" name="groupReuse" ${group.reuse?'checked':''}> Allow matching option reuse</label>
        <label class="field"><span>Diagram image (PNG, JPG or WebP)</span><input type="file" data-reading-diagram accept="image/png,image/jpeg,image/webp"></label>
        <input type="hidden" name="groupImage" value="${esc(group.image||'')}"><img data-diagram-preview class="read-diagram" ${group.image?'src="'+esc(group.image)+'"':'hidden'} alt="Diagram preview">
        ${button('Remove group','remove-group',index,'danger tiny')}
      </fieldset>`;
    }
    function readEditor(){
      const form=root.querySelector('[data-reading-editor]'),data=new FormData(form);
      const questionGroups=[...form.querySelectorAll('[data-reading-group]')].map(element=>{
        const value=name=>element.querySelector('[name="'+name+'"]').value;
        return {id:value('groupCode'),type:value('groupType'),options:value('groupOptions').split(/\r?\n/).map(o=>o.trim()).filter(Boolean),
          content:value('groupContent'),reuse:element.querySelector('[name="groupReuse"]').checked,image:value('groupImage')};
      });
      return {...editor,reviewRequired:data.get('reviewRequired')==='on',title:String(data.get('title')),source:String(data.get('source')),minutes:Number(data.get('minutes')),passage:String(data.get('passage')),
        chestMessage:String(data.get('chestMessage')),questionGroups,
        questions:[...form.querySelectorAll('[data-reading-question]')].map((element,index)=>{
          const value=name=>element.querySelector('[name="'+name+'"]').value;
          return {...editor.questions[index],type:value('type'),room:value('room'),limit:Number(value('limit')),
            groupId:value('groupId'),slot:Number(value('slot')),prompt:value('prompt'),options:value('options').split(/\r?\n/).map(o=>o.trim()).filter(Boolean),
            answers:value('answers').split('|').map(a=>a.trim()).filter(Boolean),explanation:value('explanation'),paraphrases:value('paraphrases'),distractors:value('distractors'),hintParagraphs:value('hintParagraphs'),hintSentence:value('hintSentence')};
        })};
    }
    async function importTest(raw){
      if(Array.isArray(raw.tests)){
        if(user?.role!=='admin')throw Error('Only Admin can import a CAM collection.');
        let created=0,existing=0;
        for(let offset=0;offset<raw.tests.length;offset+=4){
          const result=await call('readingImportCam',{tests:raw.tests.slice(offset,offset+4),publishVerified:raw.publishVerified===true});
          created+=result.results.filter(r=>r.created).length;existing+=result.results.filter(r=>r.existing).length;
          notice('Importing CAM tests: '+(offset+result.results.length)+' / '+raw.tests.length);
        }
        await library();notice('Imported '+created+' tests; '+existing+' already existed.');return;
      }
      const test=raw.test||raw.lesson||raw;
      if(!test||!Array.isArray(test.questions)||!test.questions.length)throw Error('Import a single Reading Studio or Reading Escape Room test JSON.');
      const legacy={tf:'tfng',yn:'ynng',mc:'multiple-choice',fill:'sentence-completion',info:'matching-information',heading:'matching-headings'};
      editorForm({...test,id:'',revision:'',questions:test.questions.map(q=>({...q,type:legacy[q.type]||q.type||(/^TRUE\s*\/\s*FALSE/i.test(q.prompt)?'tfng':'short-answer'),
        prompt:q.prompt||q.question,answers:Array.isArray(q.answers)?q.answers:String(q.answer||'').split('|')}))});
    }

    async function begin(testId){
      clearTimers();message='';screen='loading';
      show('<section class="panel">Opening test…</section>');
      state=await call('readingStart',{id:testId,mode});
      route('/attempt/'+state.attempt.id);
      renderState();
    }
    function answerInput(q,index,value='',locked=false){
      const choices=q.choices||[],disabled=locked?'disabled':'';
      if(choices.length){
        if(q.type.startsWith('matching-')&&state.test.questionGroups.some(g=>g.id===q.groupId&&g.options?.length)){
          return `<select class="read-match-select" name="q${index}" aria-label="Answer ${q.originalNumber||index+1}" ${disabled}><option value="">Choose answer</option>${choices.map(choice=>`<option value="${esc(choice.value)}" ${choice.value===value?'selected':''} ${choice.value===q.eliminated?'disabled':''}>${esc(choice.value.toUpperCase())}</option>`).join('')}</select>`;
        }
        const multiple=q.type==='multiple-answers';
        const selected=String(value).split(',');
        return `<div class="read-options">${choices.map(choice=>`<label class="read-option"><input type="${multiple?'checkbox':'radio'}" name="q${index}" value="${esc(choice.value)}" ${selected.includes(choice.value)?'checked':''} ${disabled||choice.value===q.eliminated?'disabled':''}><span>${markedText(choice.label,'q:'+index+':choice:'+choice.value)}</span></label>`).join('')}</div>`;
      }
      return `<input aria-label="Answer ${index+1}" name="q${index}" value="${esc(value)}" maxlength="2000" autocomplete="off" placeholder="Type your answer" ${disabled}>`;
    }
    function passagePanel(test,personal=[],teacherMarks=[]){
      return `<article class="panel read-passage-panel"><div class="sectionhead"><h3>Reading passage</h3><div class="row">
        ${screen==='monitor'?button('Draw','draw')+button('Clear marks','clear-marks'):''}
      </div></div><div class="read-paper"><div class="read-passage" data-read-passage>${marksHtml(test.passage,personal,teacherMarks)}</div><svg data-reading-draw class="read-draw-layer" viewBox="0 0 10000 10000" preserveAspectRatio="none" aria-hidden="true">${drawingsHtml(teacherMarks)}</svg></div></article>`;
    }
    function personalMarks(){return screen==='studio'?draft.annotations:screen==='escape'?state.annotations||[]:[];}
    function markedText(text,scope){
      const value=String(text||'');
      const marks=personalMarks().filter(mark=>mark.scope===scope).map(({scope,...mark})=>mark);
      return `<span data-read-text="${esc(scope)}">${marksHtml(value,marks)}</span>`;
    }
    function inlineBlank(q,index,value='',locked=false){
      return `<label class="read-inline-blank" data-question-index="${index}"><b>${q.originalNumber||index+1}</b><input name="q${index}" aria-label="Answer ${q.originalNumber||index+1}" value="${esc(value)}" maxlength="2000" autocomplete="off" ${locked?'disabled':''}></label>`;
    }
    function groupHeader(group,test,answers=[],activeIndex=null,locked=false){
      if(!group)return null;
      const members=test.questions.map((q,i)=>({q,i})).filter(({q})=>q.groupId===group.id);
      const inline=new Set();
      const segment=(text,key)=>text.split(/(\[\[\d+\]\])/g).map((part,j)=>{
        const match=part.match(/^\[\[(\d+)\]\]$/);
        if(!match)return markedText(part,'g:'+group.id+':'+key+':'+j);
        const member=members.find(({q,i})=>(q.originalNumber||i+1)===Number(match[1]));
        if(!member||activeIndex!==null&&member.i!==activeIndex||inline.has(member.i))return `<strong class="read-blank">(${match[1]}) ____</strong>`;
        inline.add(member.i);return inlineBlank(member.q,member.i,answers[member.i],locked);
      }).join('');
      let content=segment(group.content||'','content');
      if(group.type==='table-completion'&&group.content){
        inline.clear();
        content='<div class="read-table-scroll"><table class="read-group-table"><tbody>'+group.content.split('\n').filter(row=>row.trim()).map((row,r)=>'<tr>'+row.split('|').map((cell,c)=>{const tag=r===0?'th':'td';return '<'+tag+'>'+segment(cell.trim(),r+':'+c)+'</'+tag+'>';}).join('')+'</tr>').join('')+'</tbody></table></div>';
      }
      const range=members.length?members.map(({q,i})=>q.originalNumber||i+1):[];
      const options=group.options?.length?`<div class="read-group-options">${group.options.map((option,i)=>`<div>${markedText(option,'g:'+group.id+':option:'+i)}</div>`).join('')}</div>`:'';
      return {inline,html:`<section class="read-group"><h4>Questions ${range.length>1?range[0]+'–'+range.at(-1):range[0]||''} · ${esc(labels[group.type]||group.type)}</h4>${content?`<div class="read-group-content">${content}</div>`:''}${options}
        ${group.image?`<img class="read-diagram" src="${esc(group.image)}" alt="Question diagram">`:''}</section>`};
    }
    function questionPrompt(q,i,value='',locked=false){
      const prompt=String(q.prompt||'');
      const blank=(!q.choices?.length)&&/_{3,}/.test(prompt);
      if(!blank)return {html:markedText(prompt,'q:'+i+':prompt'),inline:false};
      const pieces=prompt.split(/(_{3,})/);let inserted=false;
      return {html:pieces.map((part,j)=>{
        if(/^_{3,}$/.test(part)&&!inserted){inserted=true;return inlineBlank(q,i,value,locked);}
        return markedText(part,'q:'+i+':prompt:'+j);
      }).join(''),inline:true};
    }
    function timerHead(title,detail){
      return `<div class="read-play-head"><div><h2>${esc(title)}</h2><p>${esc(detail)}</p></div><div class="row"><strong data-reading-clock></strong>${button('⛶ Fullscreen','fullscreen')}${backButton()}</div></div>`;
    }
    function renderState(){
      if(!visible())return;
      clearTimers();
      if(state.status==='waiting'){screen='waiting';show(`<section class="panel hero"><h2>${esc(state.room.title)}</h2><p>Waiting for the teacher to start.</p>${mode==='escape'?'<reasy-music phase="lobby"></reasy-music>':''}${backButton()}</section>`);poll=setInterval(()=>void refreshState(),2000);return;}
      if(state.status==='finished'){renderResult();return;}
      if(mode==='studio')renderStudio();
      else renderEscape();
      updateClock();
      clock=setInterval(updateClock,250);
    }
    function questionNavigation(test){
      const buttons=test.questions.map((question,index)=>{
        const number=question.originalNumber||index+1;
        return `<button type="button" data-reading-jump="${index}" aria-label="Question ${number}">${number}</button>`;
      }).join('');
      return `<nav class="read-question-nav" aria-label="Question navigation"><span class="read-nav-count" data-reading-answered aria-live="polite"></span><div class="read-nav-buttons">${buttons}</div></nav>`;
    }
    function updateQuestionNavigation(){
      if(screen!=='studio'||!draft)return;
      let done=0;
      for(const control of root.querySelectorAll('[data-reading-jump]')){
        const index=Number(control.dataset.readingJump);
        const answered=Boolean(String(draft.answers[index]||'').trim());
        const current=index===draft.currentQuestion;
        done+=Number(answered);
        control.classList.toggle('answered',answered);
        control.classList.toggle('current',current);
        if(current)control.setAttribute('aria-current','step');else control.removeAttribute('aria-current');
        const number=state.test.questions[index].originalNumber||index+1;
        control.setAttribute('aria-label','Question '+number+(answered?', answered':', unanswered'));
      }
      const count=root.querySelector('[data-reading-answered]');
      if(count)count.textContent=done+' / '+draft.answers.length+' answered';
    }
    function jumpToQuestion(index){
      const target=root.querySelector('[data-question-index="'+index+'"]');
      if(!target)return;
      draft.currentQuestion=index;
      updateQuestionNavigation();
      target.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
      target.querySelector('input,select,textarea')?.focus({preventScroll:true});
      scheduleSave();
    }
    function renderStudio(){
      screen='studio';
      const {test,answers,annotations,teacherMarks,teacherNote}=state;
      draft={answers:[...answers],annotations:[...annotations],notes:state.notes||'',currentQuestion:Math.max(0,answers.findIndex(a=>!String(a||'').trim()))};
      const displayedGroups=new Map();
      show(`${timerHead(test.title,'IELTS Reading · '+test.questions.length+' questions')}
        <div class="read-online-note" data-reading-note ${teacherNote?'':'hidden'}><strong>Teacher note</strong><p>${esc(teacherNote)}</p></div>
        ${state.room?'<div class="row"><button type="button" data-read="voice-play" hidden>Listen to teacher</button><button type="button" data-read="voice-request" hidden>Request microphone</button><span data-reading-voice-status role="status"></span></div>':''}
        <div class="read-workbench">${passagePanel(test,draft.annotations,teacherMarks)}
          <section class="panel read-question-panel"><h3>Questions</h3><form data-studio-form>
            ${test.questions.map((q,i)=>{
              const group=test.questionGroups.find(g=>g.id===q.groupId);
              let prefix='';
              if(group&&!displayedGroups.has(group.id)){const rendered=groupHeader(group,test,answers);displayedGroups.set(group.id,rendered.inline);prefix=rendered.html;}
              if(group&&displayedGroups.get(group.id)?.has(i))return prefix;
              const prompt=questionPrompt(q,i,answers[i]);
              return prefix+`<fieldset class="read-question" data-question-index="${i}"><legend>${q.originalNumber||i+1}</legend><p>${prompt.html}</p>${q.limit?`<small>Maximum ${q.limit} word(s)</small>`:''}${prompt.inline?'':answerInput(q,i,answers[i])}</fieldset>`;
            }).join('')}
            ${statusBox()}
            <button class="primary" type="submit">Submit test</button></form>
          </section></div>${questionNavigation(test)}`);
      updateQuestionNavigation();
      if(state.room)poll=setInterval(()=>void liveFeedback(),2200);
    }
    function renderEscape(){
      screen='escape';
      const {test,index,wrong,questionWrong,rewards,lockedUntil}=state;
      const q=test.questions[index];
      if(!q){void refreshState();return;}
      const group=test.questionGroups.find(g=>g.id===q.groupId);
      const locked=lockedUntil>Date.now();
      const header=groupHeader(group,test,[],index,locked),prompt=questionPrompt(q,index,'',locked);
      show(`${timerHead(test.title,mode==='escape'?'Reading Escape Room':'Reading Studio')}
        <reasy-music phase="play"></reasy-music>
        <div class="panel read-race-progress"><strong>🔑 ${index} / ${test.questions.length} rooms unlocked</strong><progress value="${index}" max="${test.questions.length}"></progress><span>${wrong} wrong attempts</span></div>
        <div class="read-workbench">${passagePanel(test,state.annotations||[],escapeHints(test,q))}
        <section class="panel read-escape-card"><span class="tag">Room ${index+1} / ${test.questions.length}</span><h2>🔒 ${esc(q.room||'Room '+(index+1))}</h2>
          ${q.limit?`<small>Maximum ${q.limit} word(s)</small>`:''}
          <form data-escape-form>${header?.html||''}${header?.inline.has(index)?'':`<p>${prompt.html}</p>${prompt.inline?'':answerInput(q,index,'',locked)}`}<p data-read-lock ${locked?'':'hidden'}>Try again in <strong data-read-lock-clock></strong>s.</p><button type="submit" class="primary" ${locked?'disabled':''}>Unlock room</button></form>
          ${q.hintParagraphs?`<p class="read-hint">🟩 Look at paragraph ${esc(q.hintParagraphs)}.</p>`:''}
          ${q.hintSentence?`<p class="read-hint">🔎 ${esc(q.hintSentence)}</p>`:''}
          <div class="row">${index>=3&&rewards.lens===undefined&&q.hasLens?button('🔎 Key sentence','reward','lens'):''}${index>=6&&rewards.cut===undefined&&q.choices?.length?button('Remove one wrong option','reward','cut'):''}</div>
          ${statusBox()}
        </section></div>`);
      if(state.room)poll=setInterval(()=>void liveFeedback(),2500);
    }
    function updateClock(){
      if(!visible()||!state)return;
      const element=root.querySelector('[data-reading-clock]');
      if(element){const seconds=state.deadline?Math.max(0,Math.ceil((state.deadline-Date.now())/1000)):Math.floor((Date.now()-(state.room?.startedAt||state.attempt.createdAt))/1000);element.textContent=time(Math.max(0,seconds));}
      const lock=root.querySelector('[data-read-lock]');
      if(lock&&!lock.hidden){
        const seconds=Math.max(0,Math.ceil((state.lockedUntil-Date.now())/1000));
        root.querySelector('[data-read-lock-clock]').textContent=seconds;
        if(!seconds){lock.hidden=true;root.querySelectorAll('[data-escape-form] input,[data-escape-form] select,[data-escape-form] button').forEach(input=>{if(input.value!==state.test.questions[state.index].eliminated)input.disabled=false;});}
      }
      if(state.deadline&&Date.now()>=state.deadline&&!busy){clearInterval(clock);void refreshState();}
    }
    async function refreshState(){
      if(!visible()||busy||!state)return;
      busy=true;
      try{state=await call('readingState',ownBody());if(visible())renderState();}
      catch(error){if(visible())notice(error.message,'error');}
      finally{busy=false;}
    }
    async function liveFeedback(){
      if(!visible()||busy||!state)return;
      try{
        const result=await call('readingLive',ownBody());
        if(!visible())return;
        if(result.status==='finished'){await refreshState();return;}
        if(screen==='studio'){
          const note=root.querySelector('[data-reading-note]');
          if(note){note.hidden=!result.teacherNote;note.querySelector('p').textContent=result.teacherNote;}
          if(JSON.stringify(state.teacherMarks)!==JSON.stringify(result.teacherMarks)){
            state.teacherMarks=result.teacherMarks;
            updatePassage();
          }
          void voice.receive(state.attempt.id,result.voice);
        }
      }catch(error){if(error.status===403){voice.stop();clearTimers();show(`<section class="panel"><h2>Room unavailable</h2><p>${esc(error.message)}</p>${backButton()}</section>`);}}
    }
    function readAnswers(form,questionCount){
      return Array.from({length:questionCount},(_,i)=>Array.from(form.querySelectorAll('[name="q'+i+'"]')).filter(input=>!['radio','checkbox'].includes(input.type)||input.checked).map(input=>input.value).join(','));
    }
    function scheduleSave(){
      clearTimeout(saveTimer);
      saveTimer=setTimeout(()=>void flush().catch(error=>{if(visible()&&screen==='studio')notice(error.message,'error');}),650);
    }
    async function flush(){
      clearTimeout(saveTimer);
      if(saving)await saving;
      if(!draft||!state||screen!=='studio')return;
      const current=draft,body={...ownBody(),answers:[...current.answers],annotations:[...current.annotations],notes:current.notes,currentQuestion:current.currentQuestion};
      saving=(async()=>{
        try{await call('readingDraft',body);}
        catch(error){if(error.status===409&&visible()&&screen==='studio')await call('readingDraft',body);else throw error;}
      })();
      try{await saving;}finally{saving=null;}
    }
    function selectionMark(){
      const selected=window.getSelection();
      if(!selected?.rangeCount||selected.isCollapsed)return null;
      const range=selected.getRangeAt(0);
      const origin=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
      const passage=origin?.closest(screen==='monitor'?'[data-read-passage]':'[data-read-passage],[data-read-text]');
      if(!passage||!selected?.rangeCount||selected.isCollapsed)return null;
      if(!passage.contains(range.startContainer)||!passage.contains(range.endContainer))return null;
      const before=range.cloneRange();before.selectNodeContents(passage);before.setEnd(range.startContainer,range.startOffset);
      const start=before.toString().length,end=start+range.toString().length;
      return {start,end,color:'yellow',...(passage.dataset.readText?{scope:passage.dataset.readText}:{})};
    }
    function updatePassage(){
      const passage=root.querySelector('[data-read-passage]');
      const layer=root.querySelector('[data-reading-draw]');
      if(screen==='monitor'){passage.innerHTML=marksHtml(room.monitor.test.passage,room.monitor.annotations,room.monitor.teacherMarks);layer.innerHTML=drawingsHtml(room.monitor.teacherMarks);return;}
      passage.innerHTML=marksHtml(state.test.passage,screen==='studio'?draft.annotations:state.annotations||[],screen==='escape'?escapeHints(state.test,state.test.questions[state.index]):state.teacherMarks||[]);
      layer.innerHTML=drawingsHtml(state.teacherMarks||[]);
      for(const fragment of root.querySelectorAll('[data-read-text]')){
        const marks=personalMarks().filter(mark=>mark.scope===fragment.dataset.readText).map(({scope,...mark})=>mark);
        fragment.innerHTML=marksHtml(fragment.textContent,marks);
      }
    }
    async function mark(action){
      const items=screen==='monitor'?room.monitor.teacherMarks:screen==='studio'?draft.annotations:state.annotations;
      if(action==='highlight'||action==='context-highlight'||action==='context-note'){
        const selected=action==='highlight'?selectionMark():contextMark;
        if(!selected){notice('Select text in the passage or question first.');return;}
        if(action==='context-note'){const value=prompt('Write a note for this selection');if(value===null||!value.trim())return;selected.note=value.trim().slice(0,1000);selected.color='blue';}
        if(items.length>=200){notice('Highlight limit reached.');return;}
        items.push(selected);
      }else if(action==='clear-marks')items.length=0;
      else items.pop();
      window.getSelection()?.removeAllRanges();
      updatePassage();
      if(screen==='monitor')await call('readingTeacherMark',{roomId:room.id,attemptId:selectedAttempt,marks:items});
      else if(screen==='studio')scheduleSave();
      else if(screen==='escape')await call('readingAnnotate',{...ownBody(),annotations:items});
    }

    function closeMarkMenu(){root.querySelector('[data-reading-mark-menu]')?.remove();contextMark=null;}
    function showMarkMenu(){
      if(!visible()||!['studio','escape','monitor'].includes(screen)||drawing)return;
      const selected=selectionMark();if(!selected){closeMarkMenu();return;}
      const rect=window.getSelection().getRangeAt(0).getBoundingClientRect();
      closeMarkMenu();contextMark=selected;
      const menu=document.createElement('div');menu.dataset.readingMarkMenu='';menu.className='read-mark-menu';
      menu.innerHTML=button('Highlight','context-highlight')+button('Note','context-note');
      menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-170))+'px';menu.style.top=Math.max(8,Math.min(rect.bottom+8,innerHeight-110))+'px';root.append(menu);
    }
    document.addEventListener('pointerup',event=>{
      if(event.button!==0||event.target.closest('[data-reading-mark-menu]'))return;
      requestAnimationFrame(showMarkMenu);
    },{signal});
    root.addEventListener('contextmenu',event=>{
      if(!event.target.closest('[data-read-passage],[data-read-text]')||!selectionMark())return;
      event.preventDefault();showMarkMenu();
    },{signal});
    document.addEventListener('pointerdown',event=>{if(!event.target.closest('[data-reading-mark-menu]'))closeMarkMenu();},{signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMarkMenu();},{signal});

    function renderResult(){
      voice.stop();clearTimers();screen='result';
      const {test,result,attempt}=state;
      show(`<section class="panel hero read-result"><div><span class="eyebrow">${mode==='escape'?'Escape Room':'Reading Studio'}</span><h2>${mode==='escape'&&result.score===result.total?'🏆 '+esc(test.chestMessage||'You escaped!'):'Test results'}</h2><p>${esc(test.title)} · ${time(result.seconds)} · ${result.wrong} wrong attempts</p></div><strong>${result.score} / ${result.total}</strong></section>
      ${state.room&&mode==='escape'?'<p role="status" data-reading-rank>Loading your ranking…</p>':''}<div class="row">${backButton()}${button('My Reading history','history')}</div>
      <section class="panel" data-review-passage hidden><div class="sectionhead"><h3>Reading passage</h3>${button('Close','close-review-passage')}</div><div class="read-passage" data-review-passage-text></div></section><div class="read-review">${result.items.map(item=>`<article class="panel"><span class="tag ${item.correct?'':'warn'}">${item.correct?'✓ Correct':'✕ Incorrect'}</span><h3>${test.questions[item.number-1]?.originalNumber||item.number}. ${esc(item.prompt)}</h3><p>Your answer: ${esc(item.answer||'—')}</p><p>Correct answer: <strong>${esc(item.expected.join(' / '))}</strong></p>${test.questions[item.number-1]?.pairGroup?'<small>Either order; each option can score only once.</small>':''}${reviewDetails(test,test.questions[item.number-1],item)}</article>`).join('')}</div>`);
      if(state.room&&mode==='escape')void call('readingRank',ownBody()).then(rank=>{if(visible()&&screen==='result')root.querySelector('[data-reading-rank]').textContent='Your rank: #'+rank.rank+' / '+rank.total;}).catch(()=>{});
    }
    async function myHistory(){
      voice.stop();clearTimers();screen='history';route('','?view=history');
      const {attempts}=await call('readingHistory');
      show(`<section class="panel"><div class="sectionhead"><h2>My Reading History</h2>${backButton()}</div><div class="tablewrap"><table><thead><tr><th>Test</th><th>Mode</th><th>Date</th><th>Result</th><th></th></tr></thead>
      <tbody>${attempts.map(a=>`<tr><td>${esc(a.title)}</td><td>${a.mode==='studio'?'Reading Studio':'Escape Room'}</td><td>${esc(when(a.createdAt))}</td><td>${a.submittedAt?`${a.score}/${a.count}`:'In progress'}</td><td>${button(a.submittedAt?'Review':'Continue','resume',a.mode+':'+a.id)}</td></tr>`).join('')||'<tr><td colspan="5">No Reading attempts yet.</td></tr>'}</tbody></table></div></section>`);
    }
    async function resume(id){
      state=await call('readingState',{attemptId:id,...(guestToken?{guestToken}:{})});
      route('/attempt/'+id);
      renderState();
    }
    async function rooms(){
      voice.stop();clearTimers();screen='rooms';route('','?view=rooms');
      const {rooms}=await call('readingRooms');
      show(`<section class="panel"><div class="sectionhead"><h2>${mode==='studio'?'Online Reading rooms':'Escape Race rooms'}</h2>${backButton()}</div><div class="tablewrap"><table><thead><tr><th>Test</th><th>Status</th><th>Started</th><th></th></tr></thead><tbody>
      ${rooms.filter(r=>r.mode===mode).map(r=>`<tr><td>${esc(r.title)}</td><td>${esc(r.status)}</td><td>${esc(when(r.startedAt))}</td><td>${button('Open dashboard','open-room',r.id)}</td></tr>`).join('')||'<tr><td colspan="4">No rooms yet.</td></tr>'}</tbody></table></div></section>`);
    }
    async function showBoard(id){
      voice.stop();clearTimers();screen='board';
      route('/room/'+id,'?host=1');
      boardCache=new window.ReasyBoard(mode==='escape'?(a,b)=>b.cleared-a.cleared||a.wrong-b.wrong||a.updatedAt-b.updatedAt||a.id.localeCompare(b.id):(a,b)=>a.id.localeCompare(b.id));
      const result=await call('readingBoard',{roomId:id,versions:boardCache.versions});
      room=result.room;board=boardCache.apply(result);
      show(`<section class="panel read-room-head"><div class="sectionhead"><h2>${esc(room.title)}</h2>${button('← Rooms','rooms')}</div>
        <p><span class="tag" data-room-status>${esc(room.status)}</span></p>
        <label class="field"><span>Student room link</span><input readonly value="${esc(roomLink(room.id))}"></label>
        <div class="row">${button('Copy link','copy-room')}${button('Fullscreen','fullscreen')}${button('Start','room-start','','primary')}${button('End room','room-end','','danger')}</div>
      </section>
      ${mode==='escape'&&room.status!=='finished'?'<reasy-music phase="'+(room.status==='waiting'?'lobby':'play')+'"></reasy-music>':''}
      <section class="panel"><h2>${mode==='escape'?'Leaderboard':'Student progress'}</h2><div class="tablewrap"><table class="read-live-table"><thead><tr>${mode==='studio'?'<th>Students</th><th>Status</th><th>Current question</th><th>Answered</th><th>Live answers</th><th>Score</th><th>Actions</th>':'<th>Rank</th><th>Student</th><th>Progress</th><th>Correct</th><th>Wrong</th><th>Time</th><th>Status</th>'}</tr></thead><tbody data-reading-board></tbody></table></div>${statusBox()}</section>`);
      boardRows();poll=setInterval(()=>void refreshBoard(),2000);
    }
    function boardRows(){
      if(!visible()||screen!=='board')return;
      root.querySelector('[data-room-status]').textContent=room.status;
      root.querySelector('[data-read="room-start"]').hidden=room.status!=='waiting';
      root.querySelector('[data-read="room-end"]').hidden=room.status==='finished';
      const music=root.querySelector('reasy-music');
      if(room.status==='finished')music?.remove();else music?.setAttribute('phase',room.status==='waiting'?'lobby':'play');
      root.querySelector('[data-reading-board]').innerHTML=board.map((person,i)=>mode==='studio'?`<tr><td>${button(esc(person.name),'monitor',person.id,'read-student-link')}</td><td><span class="tag ${person.submittedAt?'completed-tag':''}">${person.submittedAt?'Submitted':room.status==='waiting'?'Waiting':'In progress'}</span></td><td>${person.submittedAt||room.status==='waiting'?'—':Math.min(person.count,(person.currentQuestion??0)+1)}</td><td>${person.answered}/${person.count}</td><td><div class="read-live-answers">${Array.from({length:person.count},(_,index)=>{const status=person.statuses?.[index]||'unanswered';return `<span class="read-live-answer ${status}" title="Question ${index+1}: ${status}" aria-label="Question ${index+1}: ${status}">${index+1}</span>`;}).join('')}</div><small>${person.correct} correct · ${person.wrong} incorrect · ${person.count-person.answered} unanswered</small></td><td>${person.correct}/${person.count}</td><td><div class="read-board-actions">${button('View details','monitor',person.id,'ghost')}${button('Remove student','remove-student',person.id,'danger')}</div></td></tr>`:`<tr>${mode==='escape'?'<td>'+(i+1)+'</td>':''}<td>${esc(person.name)}</td>
        <td>${mode==='escape'?person.cleared:person.answered}/${person.count}</td><td>${person.correct}</td><td>${person.wrong}</td><td>${time(person.seconds)}</td>
        <td>${person.submittedAt?'Completed':room.status==='waiting'?'Waiting':'In progress'}</td>${mode==='studio'?'<td>'+button('Monitor','monitor',person.id,'tiny ghost')+'</td>':''}</tr>`).join('')||'<tr><td colspan="8">Waiting for students…</td></tr>';
    }
    async function refreshBoard(){
      if(!visible()||screen!=='board'||busy||boardLoading||document.hidden)return;
      boardLoading=true;
      const roomId=room.id;
      try{const result=await call('readingBoard',{roomId,versions:boardCache.versions});if(!visible()||screen!=='board'||room.id!==roomId)return;room=result.room;board=boardCache.apply(result);
        if(room.status==='active')for(const person of board)if(!person.submittedAt)person.seconds=Math.max(0,Math.floor((Date.now()-(room.startedAt||person.startedAt))/1000));
        boardRows();if(room.status==='finished')clearInterval(poll);}
      catch(error){notice(error.message,'error');}
      finally{boardLoading=false;}
    }
    async function monitor(attemptId){
      voice.stop();clearInterval(poll);screen='monitor';selectedAttempt=attemptId;drawing=false;stroke=null;
      room.monitor=await call('readingMonitor',{roomId:room.id,attemptId});
      show(`<section class="panel"><div class="sectionhead"><h2>Live · ${esc(room.monitor.attempt.name)}</h2><div class="row">${button('⛶ Fullscreen','fullscreen')}${button('← Dashboard','dashboard')}</div></div><div class="row">${button('Turn on microphone','voice')}<button type="button" data-read="voice-grant" hidden>Allow student microphone</button><span data-reading-voice-status role="status"></span></div><form data-teacher-note>${textarea('note','Send note to student',room.monitor.teacherNote,2)}<button type="submit" class="primary">Send note</button></form>${statusBox()}</section>
      <div class="read-workbench">${passagePanel(room.monitor.test,room.monitor.annotations,room.monitor.teacherMarks)}
      <section class="panel"><h3>Student answers</h3><div data-monitor-answers></div></section></div>`);
      monitorRows();poll=setInterval(()=>void refreshMonitor(),2000);
    }
    function monitorRows(){
      const monitor=room.monitor;
      root.querySelector('[data-monitor-answers]').innerHTML=monitor.test.questions.map((q,i)=>`<article class="read-monitor-question ${monitor.statuses[i]} ${monitor.currentQuestion===i?'current':''}"><strong>${i+1}. ${esc(q.prompt)}</strong><p>Student: ${esc(monitor.answers[i]||'—')}</p><small>Key: ${esc(q.answers.join(' / '))}</small></article>`).join('');
    }
    async function refreshMonitor(){
      if(!visible()||screen!=='monitor'||busy||stroke)return;
      try{
        const result=await call('readingMonitor',{roomId:room.id,attemptId:selectedAttempt});
        if(!visible()||screen!=='monitor')return;
        const changed=JSON.stringify([room.monitor.annotations,room.monitor.teacherMarks])!==JSON.stringify([result.annotations,result.teacherMarks]);
        room.monitor=result;monitorRows();
        void voice.pollHost();
        if(changed&&!window.getSelection()?.toString())updatePassage();
      }catch(error){notice(error.message,'error');}
    }
    async function joinRoom(id){
      screen='join';room=(await call('readingRoomInfo',{roomId:id})).room;
      if(room.mode!==mode)throw Error('Open the correct Reading mode.');
      const stored=sessionStorage.getItem('reasy-reading-guest-'+room.id);
      if(!user&&stored){
        try{const previous=JSON.parse(stored);guestToken=previous.token;state=await call('readingState',{attemptId:previous.id,guestToken});renderState();return;}catch{}
      }
      show(`<section class="panel hero"><div><span class="eyebrow">${mode==='studio'?'Reading Studio':'Reading Escape Room'}</span><h2>${esc(room.title)}</h2></div>
        <form data-reading-join>${user?'<p>Joining with your Reasy account.</p>':field('name','Nickname','','text','required maxlength="50"')}
        ${statusBox()}<button class="primary" type="submit">Join room</button></form>${backButton()}</section>`);
    }

    root.addEventListener('input',event=>{
      if(event.target.matches('[data-reading-search]')){
        const words=event.target.value.toLowerCase().trim().split(/\s+/);
        let count=0;
        for(const card of root.querySelectorAll('[data-read-search-text]')){card.hidden=!words.every(word=>card.dataset.readSearchText.includes(word));count+=Number(!card.hidden);}
        root.querySelector('[data-reading-empty]').hidden=Boolean(count);
      }else if(screen==='studio'&&event.target.closest('[data-studio-form]')){
        const form=root.querySelector('[data-studio-form]');
        draft.answers=readAnswers(form,state.test.questions.length);

        draft.currentQuestion=Number(event.target.closest('[data-question-index]')?.dataset.questionIndex??draft.currentQuestion);
        updateQuestionNavigation();
        scheduleSave();
      }
    },{signal});
    root.addEventListener('focusin',event=>{
      if(screen!=='studio')return;
      const question=event.target.closest('[data-question-index]');
      if(question&&draft.currentQuestion!==Number(question.dataset.questionIndex)){
        draft.currentQuestion=Number(question.dataset.questionIndex);updateQuestionNavigation();scheduleSave();
      }
    },{signal});
    root.addEventListener('change',event=>{
      if(event.target.matches('[data-reading-diagram]')&&event.target.files[0]){
        const file=event.target.files[0],group=event.target.closest('[data-reading-group]');
        if(file.size>300000||!/^image\/(png|jpeg|webp)$/.test(file.type)){notice('Choose a PNG, JPG or WebP image under 300 KB.','error');return;}
        const reader=new FileReader();reader.onload=()=>{
          group.querySelector('[name="groupImage"]').value=reader.result;
          const preview=group.querySelector('[data-diagram-preview]');preview.src=reader.result;preview.hidden=false;
        };reader.readAsDataURL(file);return;
      }
      if(event.target.matches('[data-reading-import]')&&teacher&&event.target.files[0]){
        const file=event.target.files[0];
        if(file.size>3_000_000){notice('JSON file is too large.');return;}
        void file.text().then(text=>importTest(JSON.parse(text))).catch(error=>notice(error.message,'error'));
      }
    },{signal});
    root.addEventListener('pointerdown',event=>{
      if(event.target.closest('[data-read="highlight"]'))event.preventDefault();
      const layer=event.target.closest('[data-reading-draw]');
      if(screen!=='monitor'||!drawing||!layer||busy)return;
      event.preventDefault();
      layer.setPointerCapture(event.pointerId);
      stroke={type:'draw',color:'blue',points:[drawPoint(layer,event)]};
    },{signal});
    function drawPoint(layer,event){
      const box=layer.getBoundingClientRect();
      return [Math.round(Math.max(0,Math.min(1,(event.clientX-box.left)/box.width))*10000),Math.round(Math.max(0,Math.min(1,(event.clientY-box.top)/box.height))*10000)];
    }
    root.addEventListener('pointermove',event=>{
      const layer=event.target.closest('[data-reading-draw]');
      if(!stroke||!layer||stroke.points.length>=300)return;
      stroke.points.push(drawPoint(layer,event));
      layer.innerHTML=drawingsHtml([...room.monitor.teacherMarks,stroke]);
    },{signal});
    root.addEventListener('pointercancel',()=>{stroke=null;if(screen==='monitor')updatePassage();},{signal});
    root.addEventListener('pointerup',async event=>{
      if(!stroke||!event.target.closest('[data-reading-draw]'))return;
      const mark=stroke;stroke=null;
      if(mark.points.length<2){updatePassage();return;}
      room.monitor.teacherMarks.push(mark);
      busy=true;
      try{await call('readingTeacherMark',{roomId:room.id,attemptId:selectedAttempt,marks:room.monitor.teacherMarks});}
      catch(error){room.monitor.teacherMarks.pop();notice(error.message,'error');}
      finally{busy=false;if(visible()&&screen==='monitor')updatePassage();}
    },{signal});
    root.addEventListener('submit',async event=>{
      event.preventDefault();
      if(busy)return;
      busy=true;
      const form=event.target,submit=event.submitter;
      if(submit)submit.disabled=true;
      try{
        if(form.matches('[data-reading-editor]')){
          const test=readEditor();await call('readingSave',{id:test.id||undefined,revision:test.revision,test});await library();
        }else if(form.matches('[data-reading-join]')){
          enterFullscreen();
          state=await call('readingJoin',{roomId:room.id,name:new FormData(form).get('name')});
          if(state.guestToken){guestToken=state.guestToken;sessionStorage.setItem('reasy-reading-guest-'+room.id,JSON.stringify({id:state.attempt.id,token:guestToken}));}
          renderState();
        }else if(form.matches('[data-studio-form]')){
          draft.answers=readAnswers(form,state.test.questions.length);
          await flush();
          state=await call('readingSubmit',{...ownBody(),...draft});renderState();
        }else if(form.matches('[data-escape-form]')){
          window.WhAnswerSound?.unlock();
          const answer=readAnswers(form,state.test.questions.length)[state.index];
          const result=await call('readingAnswer',{...ownBody(),index:state.index,answer,requestId:crypto.randomUUID()});
          window.WhAnswerSound?.play(result.good);message=result.good?'✓ Room unlocked! '+(result.explanation||''):'Incorrect. Use the hint and try again.';
          state=result;renderState();
        }else if(form.matches('[data-teacher-note]')){
          await call('readingTeacherNote',{roomId:room.id,attemptId:selectedAttempt,note:new FormData(form).get('note')});notice('Note sent.');
        }
      }catch(error){notice(error.message,'error');}
      finally{busy=false;if(submit?.isConnected)submit.disabled=false;}
    },{signal});
    root.addEventListener('click',async event=>{
      const jump=event.target.closest('[data-reading-jump]');
      if(jump&&screen==='studio'){jumpToQuestion(Number(jump.dataset.readingJump));return;}
      const control=event.target.closest('[data-read]');
      if(!control||busy)return;
      const action=control.dataset.read,id=control.dataset.id;
      busy=true;
      try{
        if(action==='library'){if(screen==='studio')await flush();if(!user){location.assign('/');return;}await library();}
        else if(action==='locate'&&screen==='result'){
          const panel=root.querySelector('[data-review-passage]'),text=panel.querySelector('[data-review-passage-text]');
          const q=state.test.questions[Number(id)],marks=escapeHints(state.test,q);
          text.innerHTML=marksHtml(state.test.passage,[],marks);panel.hidden=false;
          (text.querySelector('.read-mark-blue')||text.querySelector('mark')||panel).scrollIntoView({behavior:'smooth',block:'center'});
        }else if(action==='close-review-passage'&&screen==='result'){root.querySelector('[data-review-passage]').hidden=true;}
        else if(action==='history'){if(screen==='studio')await flush();await myHistory();}
        else if(action==='start'){enterFullscreen();await begin(id);}
        else if(action==='new')editorForm({title:'',passage:'',minutes:20,questions:[emptyQuestion()]});
        else if(action==='edit'){const {test}=await call('readingGet',{id});editorForm(test);}
        else if(['duplicate','publish','delete','protect'].includes(action)){
          const test=tests.find(test=>test.id===id);
          if(action==='delete'&&!confirm('Delete this shared test? Existing attempts remain available.'))return;
          await call('readingManage',{id,revision:test?.revision,operation:action,value:action==='publish'?!test.published:!test.protected});await library();
        }else if(action==='add-question'||action==='remove-question'){
          const values=readEditor();
          if(action==='add-question'){if(values.questions.length>=40)throw Error('Maximum 40 questions.');values.questions.push(emptyQuestion());}
          else if(values.questions.length>1)values.questions.splice(Number(id),1);
          editorForm(values);
        }else if(action==='add-group'||action==='remove-group'){
          const values=readEditor();
          if(action==='add-group'){
            const used=new Set(values.questionGroups.map(group=>group.id));
            let n=1;while(used.has('g'+n))n++;
            values.questionGroups.push({id:'g'+n,type:'matching-headings',options:[],content:'',reuse:false,image:''});
          }else{
            const removed=values.questionGroups[Number(id)];
            values.questionGroups.splice(Number(id),1);
            values.questions.forEach(q=>{if(q.groupId===removed.id){q.groupId='';q.slot=0;}});
          }
          editorForm(values);
        }else if(action==='export'){
          const values=readEditor(),url=URL.createObjectURL(new Blob([JSON.stringify(values,null,2)],{type:'application/json'}));
          const link=document.createElement('a');link.href=url;link.download='reading-test.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }else if(action==='create-room'){
          const result=await call('readingCreateRoom',{id,mode});await showBoard(result.room.id);
        }else if(action==='rooms')await rooms();
        else if(action==='open-room')await showBoard(id);
        else if(action==='dashboard')await showBoard(room.id);
        else if(action==='copy-room')await copy(roomLink(room.id));
        else if(action==='fullscreen'){if(document.fullscreenElement===root||root.classList.contains('read-fullscreen-fallback'))leaveFullscreen();else enterFullscreen();}
        else if(action==='room-start'||action==='room-end'){
          if(action==='room-end'&&!confirm('End this room for everyone?'))return;
          room=(await call(action==='room-start'?'readingRoomStart':'readingRoomEnd',{roomId:room.id})).room;boardRows();
        }else if(action==='monitor')await monitor(id);
        else if(action==='voice')await voice.toggleTeacher(selectedAttempt);
        else if(action==='voice-play')await voice.togglePlayback();
        else if(action==='voice-request')await voice.requestStudent();
        else if(action==='voice-grant')await voice.grantStudent();
        else if(action==='remove-student'){if(confirm('Remove this student from the room?')){const result=await call('readingRemoveStudent',{roomId:room.id,attemptId:id});if(result.ok){boardCache?.rows.delete(id);if(boardCache)delete boardCache.versions[id];board=board.filter(person=>person.id!==id);boardRows();}}}
        else if(action==='resume'){
          enterFullscreen();
          const [targetMode,attempt]=id.split(':');
          if(targetMode!==mode){location.assign((targetMode==='studio'?'/reading-studio':'/reading-escape-room')+'/attempt/'+attempt);return;}
          await resume(attempt);
        }else if(action==='highlight'||action==='undo-highlight'||action==='clear-marks'||action==='context-highlight'||action==='context-note'){await mark(action);closeMarkMenu();}
        else if(action==='draw'){
          drawing=!drawing;control.textContent=drawing?'Stop drawing':'Draw';
          root.querySelector('[data-reading-draw]').classList.toggle('drawing',drawing);
        }
        else if(action==='reward'){state=await call('readingReward',{...ownBody(),reward:id});message='Reward used.';renderState();}
      }catch(error){notice(error.message,'error');}
      finally{busy=false;}
    },{signal});

    const launch=roomId?(host?showBoard(roomId):joinRoom(roomId)):attemptId?resume(attemptId):historyView?myHistory():new URLSearchParams(location.search).get('view')==='rooms'&&teacher?rooms():library();
    void launch.catch(error=>{if(visible())show(`<section class="panel"><h2>Reading unavailable</h2><p>${esc(error.message)}</p>${backButton()}</section>`);});
  }
  return {mount,unmount:()=>dispose()};
})();


