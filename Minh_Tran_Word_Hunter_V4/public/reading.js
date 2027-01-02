'use strict';
window.WhReading=(()=>{
  let dispose=()=>{};
  const displayPassage=text=>window.WhPassageLayout?.format(text)??text;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const passageView=text=>window.WhPassageLayout?.project?.(text,esc)??{
    text,render:(start,end)=>esc(text.slice(start,end)),plain:(start,end)=>text.slice(start,end)
  };
  const selectionText=range=>window.WhPassageLayout?.sourceSelectionText?.(range)??range.toString();
  const types=['tfng','ynng','multiple-choice','multiple-answers','matching-headings','matching-information','matching-names','matching-features','matching-endings','sentence-completion','summary-completion','note-completion','table-completion','flowchart-completion','diagram-label','short-answer'];
  const labels={tfng:'True / False / Not Given',ynng:'Yes / No / Not Given','multiple-choice':'Multiple Choice','multiple-answers':'Multiple Answers','matching-headings':'Matching Headings','matching-information':'Matching Information','matching-names':'Matching Names','matching-features':'Matching Features','matching-endings':'Matching Endings','sentence-completion':'Sentence Completion','summary-completion':'Summary Completion','note-completion':'Note Completion','table-completion':'Table Completion','flowchart-completion':'Flowchart Completion','diagram-label':'Diagram Label','short-answer':'Short Answer'};
  const button=(text,action,id='',cls='ghost')=>`<button type="button" class="${cls}" data-read="${action}" data-id="${esc(id)}">${esc(text)}</button>`;
  const field=(name,label,value='',type='text',extra='')=>`<label class="field"><span>${esc(label)}</span><input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const textarea=(name,label,value='',rows=4)=>`<label class="field"><span>${esc(label)}</span><textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;
  const time=seconds=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  const when=value=>value?new Date(value).toLocaleString():'—';
  const emptyQuestion=()=>({type:'short-answer',prompt:'',answers:[],limit:0,options:[],room:'',explanation:'',hintParagraphs:'',hintSentence:''});

  function marksHtml(passage,personal=[],teacher=[],render=(start,end)=>esc(passage.slice(start,end))){
    const marks=[...personal,...teacher.slice(0,200)].filter(mark=>!mark.scope&&mark.start>=0&&mark.end<=passage.length&&mark.end>mark.start);
    const points=[...new Set([0,passage.length,...marks.flatMap(mark=>[mark.start,mark.end])])].sort((a,b)=>a-b);
    return points.slice(0,-1).map((start,i)=>{
      const end=points[i+1],mark=marks.findLast(item=>item.start<=start&&item.end>=end),text=render(start,end);
      // Keep a student's own highlight visible inside a temporary Escape hint.
      if(mark?.escapeHint){
        const own=personal.findLast(item=>!item.scope&&item.start<=start&&item.end>=end);
        if(own)return `<mark class="read-mark read-mark-${esc(mark.color)}"><mark class="read-mark read-mark-${esc(own.color)}" title="${esc(own.note||'')}">${text}</mark></mark>`;
      }
      return mark?`<mark class="read-mark read-mark-${esc(mark.color)}" title="${esc(mark.note||'')}">${text}</mark>`:text;
    }).join('');
  }
  function passageMarks(passage,personal,teacher){
    const view=passageView(passage);
    return marksHtml(view.text,personal,teacher,view.render);
  }
  const drawColors={yellow:'#dfb31d',blue:'#235cda',green:'#129369',pink:'#dc4b91',red:'#dc3848',purple:'#7c43ce'};
  function drawingsHtml(marks=[]){
    return marks.filter(mark=>mark.type==='draw').map(mark=>`<polyline points="${mark.points.map(([x,y])=>x+','+y).join(' ')}" fill="none" stroke="${drawColors[mark.color]||drawColors.blue}" stroke-width="5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  }
  function escapeHints(test,q){
    if(!q)return [];
    const marks=[],labels=String(q.hintParagraphs||'').toUpperCase().split(/[\s,;]+/);
    const bareLabels=/(?:^|\n\s*\n)[ \t]*[B-Z][ \t]+\S/.test(test.passage);
    let offset=0,index=0;
    for(const match of test.passage.matchAll(/\n\s*\n|$/g)){
      const end=match.index;
      const block=test.passage.slice(offset,end);
      const explicit=block.match(/^\s*([A-Z])(?:[.)]\s+|\n)/)?.[1]||
        (bareLabels?block.match(/^\s*([A-Z])[ \t]+\S/)?.[1]:null);
      const label=explicit||String.fromCharCode(65+index);
      if(block&&(labels.includes(label)||labels.includes(String(index+1))||q.hintBlock===index))marks.push({start:offset,end,color:'green'});
      offset=end+match[0].length;index++;
    }
    if(q.hintSentence){
      const start=test.passage.indexOf(q.hintSentence);
      if(start>=0)marks.push({start,end:start+q.hintSentence.length,color:'blue'});
    }
    return marks;
  }

  function reviewDetails(test,q={},item,language='vi'){
    const marks=escapeHints(test,q);
    const sentence=marks.find(m=>m.color==='blue'),mark=sentence||marks[0];
    return window.WhReadingReasoning.render({test,q,item,language,
      evidence:mark?passageView(test.passage).plain(mark.start,mark.end):'',evidenceKind:sentence?'sentence':mark?'paragraph':''});
  }

  // Capitalize each word for display while preserving acronyms and word interiors.
  const displayTitle = title => String(title ?? '').replace(/(^|[^\p{L}\p{M}\p{N}'’])\p{L}/gu, word => word.toUpperCase());

  function mount(root,{api,user,mode,roomId,attemptId,historyView=false,copy,host=false,adventure=user?.adventure?.active===true}){
    dispose();
    const controller=new AbortController(),{signal}=controller;
    let tests=[],state=null,room=null,editor=null,board=[],selectedAttempt='',poll,clock,saveTimer,saving=null,draft=null,busy=false,guestToken='',screen='',message='',editorGroups=[],drawing=false,stroke=null,contextMark=null;
    let boardCache,boardLoading=false,libraryCategory='orange',boardQuestionNumbers=[];
    let classData=null,classPending=null,classSelected=null,classEvidence=[],classEvidenceIndex=null,classSourceText=new Map(),classIndex=0;
    const classTeacherAnswers=new Map();
    const teacher=Boolean(user&&user.role!=='student');
    const reviewLanguage=user?.experience?.language==='en'?'en':'vi';
    const reviewText=(vi,en)=>reviewLanguage==='vi'?vi:en;
    const adventureEscape=mode==='escape'&&adventure;
    const illustratedLibrary=!teacher||mode==='escape';
    const base=mode==='escape'?'/reading-escape-room':'/reading-studio';
    let escapeSync=0,escapeCountdownEnd=0,liveChecking=false;
    const escapeNow=()=>escapeSync?escapeSync+performance.now():Date.now();
    const lockSeconds=()=>Math.max(0,Math.ceil((escapeCountdownEnd-performance.now())/1000));
    const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(adventureEscape&&!document.querySelector('link[data-escape-theme]')){
      const theme=document.createElement('link');
      theme.rel='stylesheet';theme.href='/reading-escape.css?v=correction-3';theme.dataset.escapeTheme='';
      document.head.append(theme);
    }
    root.classList.toggle('escape-theme',adventureEscape);
    root.classList.toggle('escape-classic',mode==='escape'&&!adventureEscape);
    const visible=()=>!signal.aborted&&root.isConnected;
    const call=(action,body={})=>api(action,body,Boolean(user));
    const voice=window.WhReadingVoice.create({call,root});
    function clearTimers(){clearInterval(poll);clearInterval(clock);clearTimeout(saveTimer);}
    function route(suffix='',query=''){if(!visible())return;history.replaceState({},'',base+suffix+query);}
    function show(html){
      if(!visible())return;
      if(mode==='escape'){
        root.dataset.escapeScreen=screen;
        if(screen!=='escape'&&screen!=='class-review')root.classList.remove('escape-light');
      }
      root.innerHTML=html;
    }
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
      root.classList.remove('escape-theme','escape-light','escape-classic');
      delete root.dataset.escapeScreen;
    }
    dispose=exit;
    let paper=null,fullMode=false;
    const fullUI=mode==='studio'&&window.WhReadingFull?.({root,esc,button,readingCover,displayTitle,time,call,notice});

    function readingCover(test){
      const cover=window.WhReadingCovers?.get(test)||window.WhReadingCovers?.get({id:'cam10-t2-p2'});
      const artwork=cover?`<img src="${esc(cover.src)}" alt="" loading="lazy" decoding="async" style="width:${cover.cols*100}%;height:${cover.rows*100}%;left:-${cover.col*100}%;top:-${cover.row*100}%">`:'';
      return `<div class="read-cover" aria-hidden="true"><span class="read-cover-placeholder">📖</span>${artwork}</div>`;
    }
    function readingStudentCard(test,attrs){
      const source=test.source||'IELTS Reading';
      const prefix=source+' – ';
      const title=String(test.title||'Reading test');
      const shortTitle=title.startsWith(prefix)?title.slice(prefix.length):title;
      const passage=source.match(/Passage\s+(\d+)/i);
      const badge=test.id==='sample-garden'?'Sample test':passage?'Passage '+passage[1]:'Reading test';
      return `<article class="panel read-test read-illustrated-test" ${attrs}>
        ${readingCover(test)}
        <div class="read-illustrated-content"><div class="read-card-badges"><span class="tag read-passage-badge">${esc(badge)}</span>${test.completedModes?.includes(mode)?'<span class="tag completed-tag">✓ Completed</span>':''}</div>
          <h3 title="${esc(displayTitle(title))}">${esc(displayTitle(shortTitle))}</h3><p class="read-card-source">${esc(source)}</p>
          <p class="read-card-metadata"><span>${esc(test.count)} questions</span><span>${esc(test.minutes?test.minutes+' min':'Unlimited')}</span></p>
          <div class="row read-actions">${button(mode==='escape'?'Play':'Start test','start',test.id,'primary')}</div>
        </div></article>`;
    }
    async function library(){
      leaveFullscreen();
      voice.stop();clearTimers();screen='library';state=null;paper=null;draft=null;editor=null;message='';route();
      show('<section class="panel">Loading Reading Library…</section>');
      const catalog=await call('readingList');
      tests=catalog.tests;
      if(!visible())return;
      show(`<section class="panel read-intro">
        <div><h2>${mode==='studio'?'Reading Studio':'Escape Room'}</h2><p>${mode==='studio'?'Complete IELTS Reading tests and track your progress.':'Solve each question to unlock the next room.'}</p></div>
        <div class="row">${button('⛶ Fullscreen','fullscreen')}${button('My Reading history','history')}${teacher?button('Online rooms','rooms')+button('+ Create test','new','','primary')+'<label class="button ghost read-import">Import JSON<input type="file" data-reading-import accept=".json,application/json"></label>':''}</div>
      </section>
      <div class="rf-toolbar">${fullUI?`<div role="group" class="rf-format" aria-label="Practice format">${button('Individual Passage','format','single')}${button('Full Test','format','full')}</div>`:''}
      <div class="read-library-tabs" role="group" aria-label="Reading collections">${button('ORANGE','collection','orange',libraryCategory==='orange'?'primary':'ghost')}${button('VOL','collection','vol',libraryCategory==='vol'?'primary':'ghost')}</div></div>
      <label class="field read-search"><span>Search shared Reading Library</span><input type="search" data-reading-search placeholder="Title or source"></label>
      <div data-rf-grid="single" class="read-test-grid${illustratedLibrary?' read-illustrated-grid':''}">${tests.map(test=>{
        const editable=test.id!=='sample-garden'&&(user?.role==='admin'||!test.protected&&test.owner===(user?.sub||user?.sid));
        const category=/^VOL\s/i.test(test.source||test.title)?'vol':'orange';
        const attrs=`data-read-category="${category}" ${libraryCategory!==category?'hidden':''} data-read-search-text="${esc((test.title+' '+(test.source||'')+' '+(test.source||'').replace(/^Orange /i,'CAM ')).toLowerCase())}"`;
        if(!teacher)return readingStudentCard(test,attrs);
        return `<article class="panel read-test${illustratedLibrary?' read-illustrated-test read-staff-test':''}" ${attrs}>
          ${illustratedLibrary?readingCover(test):''}<div class="${illustratedLibrary?'read-illustrated-content':''}">
          ${teacher?`<div class="row"><span class="tag">${test.published?'Published':'Draft'}</span>${test.reviewRequired?'<span class="tag warn">Needs editorial review</span>':''}${test.protected?'<span class="tag purple">Admin managed</span>':''}</div>`:test.completedModes?.includes(mode)?'<div><span class="tag completed-tag">✓ Completed</span></div>':''}
          <h3>${esc(displayTitle(test.title))}</h3><p>${esc(test.source||'IELTS Reading')}</p><p>${test.count} questions · ${test.minutes?test.minutes+' min':'Unlimited'}</p>
          <div class="row read-actions">${button(teacher?'Preview':mode==='escape'?'Play':'Start test','start',test.id,'primary')}
            ${teacher?button('Duplicate','duplicate',test.id)+
              (editable?button('Edit','edit',test.id)+button(test.published?'Unpublish':'Publish','publish',test.id)+button('Delete','delete',test.id,'danger tiny'):'')+
              (editable&&user.role==='admin'?button(test.protected?'Unlock':'Protect','protect',test.id):'')+
              (test.published?button(mode==='studio'?'Create online room':'Create Live Room','create-room',test.id,'primary'):''):''}
          </div>
        </div></article>`;
      }).join('')||'<p>No tests published.</p>'}</div>
      ${fullUI?`<div class="read-test-grid" data-rf-grid="full" hidden>${fullUI.catalog(tests,catalog.completedPapers)}</div>`:''}<p data-reading-empty hidden>No matching tests.</p>${statusBox()}`);
      filterReadingLibrary();
    }

    function filterReadingLibrary(){
      const words=(root.querySelector('[data-reading-search]')?.value||'').toLowerCase().trim().split(/\s+/);
      const query=words.join(' ');
      const explicitCollection=/\bvol(?:ume)?[\s._-]*\d/i.test(query)?'vol':
        /\b(?:orange|cambridge|cam)[\s._-]*\d/i.test(query)?'orange':null;
      if(explicitCollection&&libraryCategory!==explicitCollection){
        libraryCategory=explicitCollection;
        for(const tab of root.querySelectorAll('[data-read="collection"]')){
          tab.classList.toggle('primary',tab.dataset.id===libraryCategory);
          tab.classList.toggle('ghost',tab.dataset.id!==libraryCategory);
        }
      }
      let count=0;
      const format=fullMode?'full':'single';
      for(const tab of root.querySelectorAll('[data-read="format"]')){
        tab.className=tab.dataset.id===format?'primary':'ghost';
        tab.setAttribute('aria-pressed',String(tab.dataset.id===format));
      }
      for(const grid of root.querySelectorAll('[data-rf-grid]'))grid.hidden=grid.dataset.rfGrid!==format;
      for(const card of root.querySelectorAll('[data-rf-grid="'+format+'"] [data-read-search-text]')){card.hidden=card.dataset.readCategory!==(explicitCollection||libraryCategory)||!window.WhCoreUtils.matchesCatalog(card.dataset.readSearchText,query);count+=Number(!card.hidden);}
      root.querySelector('[data-reading-empty]').hidden=Boolean(count);
    }
    function editorForm(test){
      screen='editor';editor=test;editorGroups=test.questionGroups||[];
      show(`<section class="panel"><div class="sectionhead"><h2>${test.id?'Edit shared test':'Create shared test'}</h2>${backButton()}</div>
        <form data-reading-editor>
          <div class="grid">${field('title','Test title',test.title||'','text','required')}${field('source','Source / Orange book',test.source||'')}${field('minutes','Time limit (minutes, 0 = unlimited)',test.minutes??20,'number','min="0" max="180" required')}</div>
          ${textarea('passage','Reading passage',test.passage||'',12)}
          <label class="field"><span>Escape Room · Treasure message (up to 400 characters)</span><textarea name="chestMessage" rows="3" maxlength="400" placeholder="Write a reward or a secret message for students who unlock every room.">${esc(test.chestMessage||'')}</textarea></label>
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
      <details class="read-reasoning-edit" ${q.reasoning&&Object.values(q.reasoning).some(Boolean)?'open':''}><summary>Reasoning map · additional guidance / hướng dẫn tư duy</summary>
      <p class="read-hint">Optional. Keep language simple. Explain the exact claim or missing information, grammar cues (completion only), and translate verified evidence if useful. The existing paraphrases, explanation and distractors form the remaining steps.</p>
      ${textarea('reasoningMeaning','Question meaning / Nghĩa câu hỏi (Vietnamese)',q.reasoning?.meaning||'',2)}
      ${textarea('reasoningFocus','What to look for / Cần tìm thông tin gì',q.reasoning?.focus||'',2)}
      ${textarea('reasoningGrammar','Grammar clues / Dấu hiệu xác định dạng từ',q.reasoning?.grammar||'',2)}
      ${textarea('reasoningEvidenceMeaning','Evidence translation / Nghĩa câu minh chứng',q.reasoning?.evidenceMeaning||'',3)}
      ${textarea('reasoningComparison','Detailed comparison / Phân tích cụ thể vì sao chọn đáp án (optional)',q.reasoning?.comparison||'',4)}</details>
      ${textarea('explanation','Short explanation / Giải thích ngắn (also used in Escape Room)',q.explanation||'',3)}${textarea('paraphrases','Question ↔ passage (one pair per line)',q.paraphrases||'',3)}${textarea('distractors','Why other options are incorrect',q.distractors||'',3)}<div class="grid">${field('hintParagraphs','Hint paragraph(s)',q.hintParagraphs||'')}${field('hintSentence','Key sentence copied from passage',q.hintSentence||'')}</div>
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
            answers:value('answers').split('|').map(a=>a.trim()).filter(Boolean),reasoning:{meaning:value('reasoningMeaning'),focus:value('reasoningFocus'),grammar:value('reasoningGrammar'),evidenceMeaning:value('reasoningEvidenceMeaning'),comparison:value('reasoningComparison')},explanation:value('explanation'),paraphrases:value('paraphrases'),distractors:value('distractors'),hintParagraphs:value('hintParagraphs'),hintSentence:value('hintSentence')};
        })};
    }
    async function importTest(raw){
      if(Array.isArray(raw.tests)){
        if(user?.role!=='admin')throw Error('Only Admin can import a Reading collection.');
        let created=0,existing=0,updated=0;
        for(let offset=0;offset<raw.tests.length;offset+=4){
          const batch=raw.tests.slice(offset,offset+4);
          const isVol=batch.every(t=>/^vol\d+-t\d+-p[123]$/.test(t.id));
          const result=await call(isVol?'readingImportVol':'readingImportCam',{tests:batch,publishVerified:raw.publishVerified===true,replaceReviewedDrafts:raw.replaceReviewedDrafts===true});
          if(isVol)libraryCategory='vol';
          updated+=result.results.filter(r=>r.updated).length;
          created+=result.results.filter(r=>r.created).length;existing+=result.results.filter(r=>r.existing).length;
          notice('Importing Reading tests: '+(offset+result.results.length)+' / '+raw.tests.length);
        }
        await library();notice('Imported '+created+' tests; updated '+updated+' drafts; '+existing+' already existed.');return;
      }
      const test=raw.test||raw.lesson||raw;
      if(!test||!Array.isArray(test.questions)||!test.questions.length)throw Error('Import a single Reading Studio or Escape Room test JSON.');
      const legacy={tf:'tfng',yn:'ynng',mc:'multiple-choice',fill:'sentence-completion',info:'matching-information',heading:'matching-headings'};
      editorForm({...test,id:'',revision:'',questions:test.questions.map(q=>({...q,type:legacy[q.type]||q.type||(/^TRUE\s*\/\s*FALSE/i.test(q.prompt)?'tfng':'short-answer'),
        prompt:q.prompt||q.question,answers:Array.isArray(q.answers)?q.answers:String(q.answer||'').split('|')}))});
    }

    async function begin(testId,assignmentId){
      clearTimers();message='';screen='loading';
      show('<section class="panel">Opening test…</section>');
      state=await call('readingStart',{id:testId,mode,...(assignmentId?{classAssignmentId:assignmentId}:{})});
      route('/attempt/'+state.attempt.id);
      renderState();
    }
    function answerInput(q,index,value='',locked=false){
      const choices=q.choices||[],disabled=locked?'disabled':'';
      if(choices.length){
        if(q.type.startsWith('matching-')&&(screen==='class-review'?classData.test:state.test).questionGroups.some(g=>g.id===q.groupId&&g.options?.length)){
          return `<select class="read-match-select" name="q${index}" aria-label="Answer ${q.originalNumber||index+1}" ${disabled}><option value="">Choose answer</option>${choices.map(choice=>`<option value="${esc(choice.value)}" ${choice.value===value?'selected':''} ${choice.value===q.eliminated?'disabled':''}>${esc(choice.value.toUpperCase())}</option>`).join('')}</select>`;
        }
        const multiple=q.type==='multiple-answers';
        const selected=String(value).split(',');
        return `<div class="read-options">${choices.map(choice=>`<label class="read-option"><input type="${multiple?'checkbox':'radio'}" name="q${index}" value="${esc(choice.value)}" ${selected.includes(choice.value)?'checked':''} ${disabled||choice.value===q.eliminated?'disabled':''}><span>${markedText(choice.label,'q:'+index+':choice:'+choice.value)}</span></label>`).join('')}</div>`;
      }
      return `<input aria-label="Answer ${index+1}" name="q${index}" value="${esc(value)}" maxlength="2000" autocomplete="off" placeholder="Type your answer" ${disabled}>`;
    }
    function uniqueGroup(group){return group.type==='matching-headings'||group.options?.length&&(group.type==='summary-completion'||/complete the summary/i.test(group.content));}
    function cardGroup(group){return group?.options?.length&&group.type!=='matching-information'&&(group.type.startsWith('matching-')||group.type==='summary-completion');}
    function headingPositions(test){
      const headings=test.questions.map((q,i)=>({q,i})).filter(({q})=>q.type==='matching-headings');
      const result=new Map();
      if(!headings.length)return result;
      const blocks=[...displayPassage(test.passage).matchAll(/(?:^|\n\s*\n)([^\n][\s\S]*?)(?=\n\s*\n|$)/g)].map(m=>({start:m.index+m[0].indexOf(m[1]),text:m[1]})).filter(b=>!/^\s*(?:>|\*\s*\w+\s*:)/.test(b.text));
      const labelled=blocks.filter(b=>/^[A-Z](?:[.)])?\s/.test(b.text));
      if(labelled.length>=headings.length){
        for(const {q,i} of headings){const label=q.prompt.match(/(?:paragraph|section)\s+([A-Z])/i)?.[1];const block=label&&labelled.find(b=>b.text[0].toUpperCase()===label.toUpperCase());if(block)result.set(block.start,i);}
      }else if(blocks.length===headings.length||blocks.length===headings.length+1){
        headings.forEach(({i},n)=>result.set(blocks[n+blocks.length-headings.length].start,i));
      }
      return result;
    }
    const correctionStudio=()=>screen==='class-review'&&mode==='studio';
    const classAnswers=()=>classData.test.questions.map((q,i)=>classTeacherAnswers.get(classAnswerKey(i))||'');
    function dropSlot(q,i,value='',locked=false){
      const choice=q.choices?.find(c=>c.value===value);
      return `<button type="button" class="read-drop-slot" data-reading-drop="${i}" data-question-index="${i}" aria-label="Question ${q.originalNumber||i+1}: ${esc(choice?.label||'empty')}" ${locked?'disabled':''}><b>${q.originalNumber||i+1}</b><span>${esc(choice?.label||'Drop or select')}</span></button>${correctionStudio()?classTools(i):''}`;
    }
    function structuredPassage(test,personal,teacherMarks){
      const {text,render}=passageView(test.passage);
      const slots=screen==='studio'||correctionStudio()?headingPositions(test):new Map();
      if(!slots.size)return screen==='class-review'?classSource('passage',text,'span','',0,text.length,render):marksHtml(text,personal,teacherMarks,render);
      const points=[...new Set([0,...slots.keys(),text.length])].sort((a,b)=>a-b);
      const scoped=(marks,start,end)=>marks.filter(m=>!m.scope&&m.start<end&&m.end>start).map(m=>({...m,start:Math.max(0,m.start-start),end:Math.min(end-start,m.end-start)}));
      return points.slice(0,-1).map((start,n)=>{const end=points[n+1],i=slots.get(start);return (i===undefined?'':dropSlot(test.questions[i],i,correctionStudio()?classAnswers()[i]:draft.answers[i]))+`<span data-read-passage-fragment="${start}">${screen==='class-review'?classSource('passage',text,'span','',start,end,render):marksHtml(text.slice(start,end),scoped(personal,start,end),scoped(teacherMarks,start,end),(a,b)=>render(start+a,start+b))}</span>`;}).join('');
    }
    function specialGroup(group,test,answers){
      const members=test.questions.map((q,i)=>({q,i})).filter(({q})=>q.groupId===group.id),range=members.map(({q,i})=>q.originalNumber||i+1);
      const choices=members[0].q.choices||[];
      const embedded=new Set();
      const instruction=String(group.content||'').split(/(\[\[\d+\]\])/g).map((part,j)=>{
        const match=part.match(/^\[\[(\d+)\]\]$/);
        const member=match&&members.find(({q,i})=>(q.originalNumber||i+1)===Number(match[1]));
        if(!member||group.type==='matching-information')return markedText(part,'g:'+group.id+':content:'+j);
        if(embedded.has(member.i))return esc(part);
        embedded.add(member.i);return dropSlot(member.q,member.i,answers[member.i]);
      }).join('');
      const head=`<section class="read-group"><h4>Questions ${range[0]}–${range.at(-1)} · ${esc(labels[group.type])}</h4><div class="read-group-content">${instruction}</div>`;
      if(group.type==='matching-information'){
        const table=`<div class="read-table-scroll"><table class="read-match-matrix"><thead><tr><th scope="col">Statement</th>${choices.map(c=>`<th scope="col">${esc(c.value.toUpperCase())}</th>`).join('')}</tr></thead><tbody>${members.map(({q,i})=>`<tr data-question-index="${i}"><th scope="row"><b>${q.originalNumber||i+1}</b> ${markedText(q.prompt,'q:'+i+':prompt')}${correctionStudio()?classTools(i):''}</th>${choices.map(c=>`<td><input type="radio" name="q${i}" value="${esc(c.value)}" aria-label="Question ${q.originalNumber||i+1}, ${esc(c.value.toUpperCase())}" ${answers[i]===c.value?'checked':''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        return head+table+'</section>';
      }
      const positions=new Set(headingPositions(test).values());
      const rows=members.map(({q,i})=>{
        const hidden=`<input type="hidden" name="q${i}" value="${esc(answers[i]||'')}">`;
        if(embedded.has(i)||group.type==='matching-headings'&&positions.has(i))return hidden;
        const prompt=String(q.prompt||'');const blank=/_{3,}/.test(prompt);
        if(blank){const parts=prompt.split(/(_{3,})/);let found=false;return hidden+'<div class="read-drop-row inline">'+parts.map((part,j)=>{if(/^_{3,}$/.test(part)&&!found){found=true;return dropSlot(q,i,answers[i]);}return markedText(part,'q:'+i+':prompt:'+j);}).join('')+'</div>';}
        return hidden+`<div class="read-drop-row">${dropSlot(q,i,answers[i])}<span>${markedText(prompt,'q:'+i+':prompt')}</span></div>`;
      }).join('');
      const cards=`<div class="read-card-bank" data-reading-bank="${esc(group.id)}"><strong>${group.type==='matching-headings'?'List of Headings':'List of options'}</strong><p>Drag a card or select it, then select an answer box. ${uniqueGroup(group)?'Each card can be used once.':'Cards can be reused.'}</p><div class="read-card-list">${choices.map((choice,j)=>`<button type="button" class="read-choice-card" draggable="true" data-reading-card="${esc(choice.value)}" data-reading-card-group="${esc(group.id)}">${markedText(choice.label,'g:'+group.id+':option:'+j)}</button>`).join('')}</div></div>`;
      return head+rows+cards+'</section>';
    }
    let selectedCard=null;
    function refreshCardGroups(){
      const test=correctionStudio()?classData.test:state.test,answers=correctionStudio()?classAnswers():draft.answers;
      for(const slot of root.querySelectorAll('[data-reading-drop]')){
        const i=Number(slot.dataset.readingDrop),q=test.questions[i],value=answers[i],choice=q.choices.find(c=>c.value===value);
        slot.querySelector('span').textContent=choice?.label||'Drop or select';
        slot.classList.toggle('filled',Boolean(choice));slot.setAttribute('aria-label','Question '+(q.originalNumber||i+1)+': '+(choice?.label||'empty'));
      }
      for(const card of root.querySelectorAll('[data-reading-card]')){
        const group=test.questionGroups.find(g=>g.id===card.dataset.readingCardGroup);
        const used=uniqueGroup(group)&&test.questions.some((q,i)=>q.groupId===group.id&&answers[i]===card.dataset.readingCard);
        card.classList.toggle('used',used);card.classList.toggle('selected',selectedCard?.group===group.id&&selectedCard.value===card.dataset.readingCard);
        card.setAttribute('aria-pressed',String(selectedCard?.group===group.id&&selectedCard.value===card.dataset.readingCard));
      }
    }
    function assignCard(index,card){
      if(screen!=='studio'&&!correctionStudio())return;
      const test=correctionStudio()?classData.test:state.test,answers=correctionStudio()?classAnswers():draft.answers;
      const q=test.questions[index],group=test.questionGroups.find(g=>g.id===q?.groupId);
      if(!group||!cardGroup(group)||card&&card.group!==group.id||card&&!q.choices.some(c=>c.value===card.value))return;
      const value=card?.value||'';
      if(value&&uniqueGroup(group)){
        test.questions.forEach((other,i)=>{if(i!==index&&other.groupId===group.id&&answers[i]===value){answers[i]='';if(correctionStudio())classTeacherAnswers.delete(classAnswerKey(i));root.querySelector('input[type=hidden][name="q'+i+'"]').value='';}});
      }
      answers[index]=value;if(correctionStudio())classTeacherAnswers.set(classAnswerKey(index),value);
      root.querySelector('input[type=hidden][name="q'+index+'"]').value=value;
      selectedCard=null;refreshCardGroups();if(correctionStudio())return;draft.currentQuestion=index;updateQuestionNavigation();scheduleSave();
    }
    function passagePanel(test,personal=[],teacherMarks=[]){
      return `<article class="panel read-passage-panel"><div class="sectionhead"><h3>Reading passage</h3><div class="row">
        ${screen==='monitor'?button('Draw','draw')+button('Clear marks','clear-marks'):''}
      </div></div><div class="read-paper"><div class="read-passage" data-read-passage>${structuredPassage(test,personal,teacherMarks)}</div><svg data-reading-draw class="read-draw-layer" viewBox="0 0 10000 10000" preserveAspectRatio="none" aria-hidden="true">${drawingsHtml(teacherMarks)}</svg></div></article>`;
    }
    function personalMarks(){return screen==='studio'?draft.annotations:screen==='escape'?state.annotations||[]:[];}
    function markedText(text,scope){
      const value=String(text||'');
      if(screen==='class-review')return classMarkedText(value,scope);
      const marks=personalMarks().filter(mark=>mark.scope===scope).map(({scope,...mark})=>mark);
      return `<span data-read-text="${esc(scope)}">${marksHtml(value,marks)}</span>`;
    }
    function inlineBlank(q,index,value='',locked=false){
      return `<label class="read-inline-blank" data-question-index="${index}"><b>${q.originalNumber||index+1}</b><input name="q${index}" aria-label="Answer ${q.originalNumber||index+1}" value="${esc(value)}" maxlength="2000" autocomplete="off" ${locked?'disabled':''}></label>${correctionStudio()?classTools(index):''}`;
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
    const paperLabel=()=>root.classList.contains('escape-light')?'Dark mode':'Light mode';
    function timerHead(title,detail){
      return `<div class="read-play-head"><div><h2>${esc(displayTitle(title))}</h2><p>${esc(detail)}</p></div><div class="row"><strong data-reading-clock></strong>${adventureEscape&&screen==='escape'?button(paperLabel(),'escape-paper'):''}${button('⛶ Fullscreen','fullscreen')}${backButton()}</div></div>`;
    }
    function renderState(){
      if(!visible())return;
      clearTimers();
      paper=null;
      if(state.full){
        const id=state.attempt.id;
        paper=fullUI.session(state,{
          active:()=>visible()&&screen==='studio'&&state?.attempt.id===id,
          paint:(test,sectionDraft)=>{state={...state,test};draft=sectionDraft;drawing=false;drawStudio();},
          finish:response=>{state=response;renderState();},
          now:escapeNow,sync:serverNow=>{escapeSync=serverNow-performance.now();}
        });
      }
      if(state.status==='waiting'){screen='waiting';show(`<section class="panel hero"><h2>${esc(state.room.title)}</h2><p>Waiting for the teacher to start.</p>${mode==='escape'?'<reasy-music phase="lobby"></reasy-music>':''}${backButton()}</section>`);poll=setInterval(()=>void refreshState(),2000);return;}
      if(state.status==='finished'){renderResult();return;}
      if(mode==='studio'){escapeSync=(state.serverNow??Date.now())-performance.now();renderStudio();}
      else{
        // A device may have a different wall clock. Count down the server's remaining time.
        const received=performance.now(),serverNow=state.serverNow??Date.now();
        escapeSync=serverNow-received;
        escapeCountdownEnd=received+Math.max(0,(state.lockedUntil||0)-serverNow);
        renderEscape();
      }
      updateClock();
      clock=setInterval(updateClock,250);
    }
    function questionNavigation(test){
      const buttons=test.questions.map((question,index)=>{
        const number=question.originalNumber||index+1;
        return `<button type="button" data-reading-jump="${index}" aria-label="Question ${number}">${number}</button>`;
      }).join('');
      if(paper)return paper.navigation(buttons);
      return `<nav class="read-question-nav" aria-label="Question navigation"><span class="read-nav-count" data-reading-answered aria-live="polite"></span><div class="read-nav-buttons">${buttons}</div><button type="submit" class="primary read-submit" form="read-studio-answers">Submit</button></nav>`;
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
      paper?.counts();
      const count=root.querySelector('[data-reading-answered]');
      if(count)count.textContent=done+' / '+draft.answers.length+' answered';
    }
    function jumpToQuestion(index){
      const target=root.querySelector('[data-question-index="'+index+'"]');
      if(!target)return;
      draft.currentQuestion=index;
      updateQuestionNavigation();
      target.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
      (target.matches('button')?target:target.querySelector('input,select,textarea,button'))?.focus({preventScroll:true});
      scheduleSave();
    }
    function studioQuestions(test,answers){
      const displayedGroups=new Map();return test.questions.map((q,i)=>{
              const group=test.questionGroups.find(g=>g.id===q.groupId);
              let prefix='';
              if(group&&(group.type==='matching-information'&&group.options?.length||cardGroup(group))&&q.choices?.length){
                if(displayedGroups.has(group.id))return '';
                displayedGroups.set(group.id,new Set());return specialGroup(group,test,answers);
              }
              if(group&&!displayedGroups.has(group.id)){const rendered=groupHeader(group,test,answers);displayedGroups.set(group.id,rendered.inline);prefix=rendered.html;}
              if(group&&displayedGroups.get(group.id)?.has(i))return prefix;
              const prompt=questionPrompt(q,i,answers[i]);
              return prefix+`<fieldset class="read-question" data-question-index="${i}"><legend>${q.originalNumber||i+1}</legend><p>${prompt.html}</p>${q.limit?`<small>Maximum ${q.limit} word(s)</small>`:''}${prompt.inline?'':answerInput(q,i,answers[i])}${correctionStudio()&&!prompt.inline?classTools(i):''}</fieldset>`;
            }).join('');
    }
    function renderStudio(){
      if(!visible())return;
      screen='studio';
      if(paper){paper.open();return;}
      const {test}=state;
      let answers=state.answers,annotations=state.annotations;
      draft={answers:[...answers],annotations:[...annotations],notes:state.notes||'',currentQuestion:state.currentQuestion??Math.max(0,answers.findIndex(a=>!String(a||'').trim()))};
      const pending=readPending();
      if(pending&&pending.base===state.attempt.updatedAt&&pending.draft.answers.length===test.questions.length){
        draft=pending.draft;answers=draft.answers;annotations=draft.annotations;message='Recovered unsaved progress.';
        scheduleSave();
      }
      drawStudio();
    }
    function drawStudio(){
      const {test,teacherMarks,teacherNote}=state,{answers}=draft;
      selectedCard=null;
      show(`${paper?paper.header():timerHead(test.title,'IELTS Reading · '+test.questions.length+' questions')}
        <div class="read-online-note" data-reading-note ${teacherNote?'':'hidden'}><strong>Teacher note</strong><p>${esc(teacherNote)}</p></div>
        ${state.room?'<div class="row"><button type="button" data-read="voice-play" hidden>Listen to teacher</button><button type="button" data-read="voice-request" hidden>Request microphone</button><span data-reading-voice-status role="status"></span></div>':''}
        <div class="read-workbench">${passagePanel(test,draft.annotations,teacherMarks)}
          <section class="panel read-question-panel"><h3>Questions</h3><form id="read-studio-answers" data-studio-form>
            ${studioQuestions(test,answers)}
            ${statusBox()}
          </form>
          </section></div>${questionNavigation(test)}`);
      updateQuestionNavigation();refreshCardGroups();
      if(state.room&&draft.currentQuestion)root.querySelector('[data-question-index="'+draft.currentQuestion+'"]')?.scrollIntoView({block:'center'});
      if(state.room)poll=setInterval(()=>void liveFeedback(),2200);
    }
    function currentEscapeHints(){
      const q=state.test.questions[state.index];
      if(!q||state.questionWrong<2)return [];
      const marks=escapeHints(state.test,q);
      const sentence=marks.filter(mark=>mark.color==='blue');
      return (state.questionWrong>=3&&sentence.length?sentence:marks.filter(mark=>mark.color==='green')).map(mark=>({...mark,escapeHint:true}));
    }
    function renderEscape(){
      if(!visible())return;
      const previousPanel=screen==='escape'?root.querySelector('.read-passage-panel'):null;
      const position=previousPanel?{top:previousPanel.scrollTop,left:previousPanel.scrollLeft,windowX:window.scrollX,windowY:window.scrollY}:null;
      screen='escape';
      const {test,index,wrong,questionWrong,rewards}=state;
      const q=test.questions[index];
      if(!q){void refreshState();return;}
      const group=test.questionGroups.find(g=>g.id===q.groupId);
      const locked=lockSeconds()>0;
      const header=groupHeader(group,test,[],index),prompt=questionPrompt(q,index);
      const hints=currentEscapeHints();
      const sentence=hints.some(mark=>mark.color==='blue');
      const hint=sentence?'Key sentence highlighted in the passage.':hints.length?
        'Look at the highlighted paragraph'+(q.hintParagraphs?' · '+q.hintParagraphs:'')+'.':'';
      const roomName=q.room&&q.room!=='Room '+(index+1)?q.room:'Room '+(index+1);
      show(`<div class="escape-mast">${timerHead(test.title,'Escape Room')}</div>
        <reasy-music phase="play"></reasy-music>
        <div class="panel read-race-progress"><strong>${index} / ${test.questions.length} rooms unlocked</strong><progress aria-label="Rooms unlocked" value="${index}" max="${test.questions.length}"></progress><span>${wrong} wrong ${wrong===1?'attempt':'attempts'}</span></div>
        <div class="read-workbench">${passagePanel(test,state.annotations||[],hints)}
        <section class="panel read-escape-card">
          <div class="escape-room-title"><span class="escape-lock" aria-hidden="true">${adventureEscape?'':'🔒'}</span><div><span>${esc(labels[q.type]||'Reading')} · ${index+1} / ${test.questions.length}</span><h2 tabindex="-1">${esc(roomName)}</h2></div></div>
          ${q.limit?`<small>Maximum ${q.limit} ${q.limit===1?'word':'words'}</small>`:''}
          <form data-escape-form><fieldset class="escape-controls" ${locked?'disabled':''}>
            ${header?.html||''}${header?.inline.has(index)?'':`<p>${prompt.html}</p>${prompt.inline?'':answerInput(q,index)}`}
            <button type="submit" class="primary">Unlock room</button>
          </fieldset>
          <p data-read-lock ${locked?'':'hidden'}>Try again in <strong data-read-lock-clock></strong>s</p></form>
          ${hint?`<p class="read-hint">${esc(hint)}</p>`:''}
          ${index>=6&&rewards.cut===undefined&&q.choices?.length?button('Remove one wrong option','reward','cut'):''}
          ${statusBox()}
        </section></div>`);
      if(position){
        const panel=root.querySelector('.read-passage-panel');
        panel.scrollTop=position.top;panel.scrollLeft=position.left;
        window.scrollTo({left:position.windowX,top:position.windowY,behavior:'instant'});
      }
      if(state.room)poll=setInterval(()=>void liveFeedback(),2500);
    }
    function openEscapeDoor(){
      if(!adventureEscape||!visible()||reducedMotion())return;
      const overlay=document.createElement('div');
      overlay.className='escape-gate';
      overlay.setAttribute('aria-hidden','true');
      overlay.innerHTML='<div class="escape-gate-half"></div><div class="escape-gate-half"></div>';
      root.append(overlay);
      overlay.addEventListener('animationend',event=>{if(event.target===overlay)overlay.remove();},{signal});
      setTimeout(()=>overlay.remove(),1800);
    }
    function updateClock(){
      if(!visible()||!state)return;
      if(paper){paper.tick();return;}
      const now=escapeNow();
      const element=root.querySelector('[data-reading-clock]');
      if(element){const seconds=state.deadline?Math.max(0,Math.ceil((state.deadline-now)/1000)):Math.floor((now-(state.room?.startedAt||state.attempt.createdAt))/1000);element.textContent=time(Math.max(0,seconds));}
      const lock=root.querySelector('[data-read-lock]');
      if(lock&&!lock.hidden){
        const seconds=lockSeconds();
        root.querySelector('[data-read-lock-clock]').textContent=seconds;
        if(!seconds){
          lock.hidden=true;
          // The fieldset owns the temporary lock. Eliminated options stay individually disabled.
          root.querySelector('[data-escape-form] fieldset').disabled=false;
          notice('You can try again now.');
        }
      }
      if(state.deadline&&now>=state.deadline&&!busy&&!state.room){clearInterval(clock);void refreshState();}
    }
    async function refreshState(){
      if(!visible()||busy||!state)return;
      busy=true;
      try{state=await call('readingState',ownBody());if(visible())renderState();}
      catch(error){
        if(visible()&&error.status===403&&state.room)renderRoomUnavailable(error.message);
        else if(visible())notice(error.message,'error');
      }
      finally{busy=false;}
    }
    function renderRoomUnavailable(message){
      voice.stop();clearTimers();
      show(`<section class="panel"><h2>Room unavailable</h2><p role="status">${esc(message)}</p>${backButton()}</section>`);
    }
    async function liveFeedback(){
      if(!visible()||busy||!state||liveChecking)return;
      liveChecking=true;
      const id=state.attempt.id;
      try{
        const result=await call('readingLive',ownBody());
        if(!visible()||state?.attempt.id!==id||!['studio','escape'].includes(screen))return;
        if(result.status==='finished'){await refreshState();return;}
        if(Number.isFinite(result.deadline)){
          state.deadline=result.deadline;
          if(state.room)state.room.deadline=result.deadline;
        }
        if(Number.isFinite(result.serverNow))escapeSync=result.serverNow-performance.now();
        updateClock();
        if(screen==='studio'){
          const note=root.querySelector('[data-reading-note]');
          if(note){note.hidden=!result.teacherNote;note.querySelector('p').textContent=result.teacherNote;}
          if(JSON.stringify(state.teacherMarks)!==JSON.stringify(result.teacherMarks)){
            state.teacherMarks=result.teacherMarks;
            updatePassage();
          }
          void voice.receive(state.attempt.id,result.voice);
        }
      }catch(error){if(visible()&&state?.attempt.id===id&&error.status===403)renderRoomUnavailable(error.message);}
      finally{liveChecking=false;}
    }
    function readAnswers(form,questionCount){
      return Array.from({length:questionCount},(_,i)=>Array.from(form.querySelectorAll('[name="q'+i+'"]')).filter(input=>!['radio','checkbox'].includes(input.type)||input.checked).map(input=>input.value).join(','));
    }
    function pendingKey(){return user&&state?.room&&mode==='studio'?'reasy-reading-draft-'+state.attempt.id:null;}
    function readPending(){try{const key=pendingKey();return key?JSON.parse(localStorage.getItem(key)):null;}catch{return null;}}
    function storePending(value){try{const key=pendingKey();if(key){if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);}}catch{}}
    function scheduleSave(){
      if(paper)return paper.schedule();
      if(draft&&state)storePending({base:state.attempt.updatedAt,draft});
      clearTimeout(saveTimer);
      saveTimer=setTimeout(()=>void flush().catch(error=>{if(visible()&&screen==='studio')notice(error.message,'error');}),650);
    }
    async function flush(){
      if(paper&&screen==='studio')return paper.save();
      clearTimeout(saveTimer);
      if(saving)await saving;
      if(!draft||!state||screen!=='studio')return;
      const current=draft,body={...ownBody(),answers:[...current.answers],annotations:[...current.annotations],notes:current.notes,currentQuestion:current.currentQuestion};
      saving=(async()=>{
        let result;
        try{result=await call('readingDraft',body);}
        catch(error){if(error.status===409&&visible()&&screen==='studio')result=await call('readingDraft',body);else throw error;}
        if(state?.attempt.id===body.attemptId){
          state.attempt=result.attempt;
          const changed=JSON.stringify([draft.answers,draft.annotations,draft.notes,draft.currentQuestion])!==JSON.stringify([body.answers,body.annotations,body.notes,body.currentQuestion]);
          storePending(changed?{base:result.attempt.updatedAt,draft}:null);
        }
      })();
      try{await saving;}finally{saving=null;}
    }
    function selectionMark(){
      const selected=window.getSelection();
      if(!selected?.rangeCount||selected.isCollapsed)return null;
      const range=selected.getRangeAt(0);
      const origin=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
      const passage=origin?.closest(screen==='monitor'?'[data-read-passage]':'[data-read-passage-fragment],[data-read-text],[data-read-passage]');
      if(!passage||!selected?.rangeCount||selected.isCollapsed)return null;
      if(!passage.contains(range.startContainer)||!passage.contains(range.endContainer))return null;
      const before=range.cloneRange();before.selectNodeContents(passage);before.setEnd(range.startContainer,range.startOffset);
      const start=selectionText(before).length+Number(passage.dataset.readPassageFragment||0),end=start+selectionText(range).length;
      if(end<=start)return null;
      return {start,end,color:'yellow',...(passage.dataset.readText?{scope:passage.dataset.readText}:{})};
    }
    function updatePassage(){
      const passage=root.querySelector('[data-read-passage]');
      const layer=root.querySelector('[data-reading-draw]');
      if(screen==='monitor'){passage.innerHTML=passageMarks(room.monitor.test.passage,room.monitor.annotations,room.monitor.teacherMarks);layer.innerHTML=drawingsHtml(room.monitor.teacherMarks);return;}
      passage.innerHTML=structuredPassage(state.test,screen==='studio'?draft.annotations:state.annotations||[],screen==='escape'?currentEscapeHints():state.teacherMarks||[]);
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
      if(screen==='class-review'){showClassNoteMenu();return;}
      if(!visible()||!['studio','escape','monitor','review'].includes(screen)||drawing)return;
      const selected=screen==='review'?null:selectionMark();
      const selection=window.getSelection();
      const range=selection?.rangeCount&&!selection.isCollapsed?selection.getRangeAt(0):null;
      const start=range&&(range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement);
      const source=user?.role==='student'&&window.WhVocabulary?.readingSelector&&!root.querySelector('[data-vocab-toolbar]')&&start?.closest(window.WhVocabulary.readingSelector);
      const saveWord=source&&root.contains(source)&&source.contains(range.endContainer)&&selection.toString().trim().length>0&&selection.toString().trim().length<=250;
      if(!range||(!selected&&!saveWord)){closeMarkMenu();return;}
      const rect=range.getBoundingClientRect();
      closeMarkMenu();contextMark=selected;
      const menu=document.createElement('div');menu.dataset.readingMarkMenu='';menu.className='read-mark-menu';
      if(selected)menu.innerHTML=button('Highlight','context-highlight')+button('Note','context-note');
      if(selected&&screen==='escape'&&personalMarks().length)menu.innerHTML+=button('Undo highlight','undo-highlight');
      if(saveWord){
        menu.innerHTML+='<button type="button" class="ghost" data-vocab-select>☆ Save selected word</button>';
      }
      placeMarkMenu(menu,rect);
    }
    document.addEventListener('pointerup',event=>{
      if(event.button!==0||event.target.closest('[data-reading-mark-menu]'))return;
      requestAnimationFrame(showMarkMenu);
    },{signal});
    root.addEventListener('contextmenu',event=>{
      if(screen==='class-review'){
        if(!classSelectionMark())return;
      }else if(!event.target.closest('[data-read-passage],[data-read-text]')||!selectionMark())return;
      event.preventDefault();showMarkMenu();
    },{signal});
    document.addEventListener('pointerdown',event=>{if(!event.target.closest('[data-reading-mark-menu]'))closeMarkMenu();},{signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMarkMenu();},{signal});

    function treasurePanel(){
      return `<section class="panel escape-prize">
        <span class="eyebrow">Escape Room</span>
        <h2>All rooms unlocked!</h2>
        <button type="button" class="escape-chest" data-read="open-treasure" aria-expanded="false" aria-controls="escape-prize-message">
          ${adventureEscape?'<span class="escape-chest-closed" aria-hidden="true"></span><span class="escape-chest-open" aria-hidden="true"></span>':''}
          <span class="escape-chest-label">Open treasure chest</span>
        </button>
        <div id="escape-prize-message" role="status" hidden></div>
      </section>`;
    }
    function revealTreasure(control){
      if(mode!=='escape'||screen!=='result'||!state.test.chestMessage)return;
      const prize=root.querySelector('#escape-prize-message');
      prize.textContent=state.test.chestMessage;
      prize.hidden=false;
      control.setAttribute('aria-expanded','true');
      control.querySelector('.escape-chest-label').textContent='Treasure unlocked';
      control.disabled=true;
    }
    function renderResult(){
      voice.stop();clearTimers();screen='result';
      if(paper)state=paper.data;
      const {test,result}=state;
      const count=result.items.length,skipped=result.items.filter(item=>!String(item.answer||'').trim()).length;
      const wrong=count-result.score-skipped,correctAngle=count?result.score/count*360:0,wrongAngle=count?(result.score+wrong)/count*360:0;
      const success=result.score===count;
      const treasure=mode==='escape'&&success&&state.index===count&&test.chestMessage;
      show(`<div class="read-result-summary">${treasure?treasurePanel():`<section class="panel read-result-banner"><span class="eyebrow">${mode==='escape'?'Escape Room':'Reading Studio'}</span><h2>${success?'Great work!':'Practice complete'}</h2><p>${esc(displayTitle(test.title))}</p><div class="read-score-orbit" aria-hidden="true"><span>${result.accuracy}%</span></div><p>${success?'You answered every question correctly.':'Review your answers and learn from the evidence.'}</p></section>`}
        <section class="panel read-result-overview"><header class="read-result-top"><h2>Test results</h2><div><small>Time taken</small><strong>${time(result.seconds)}</strong></div></header>
        <div class="read-result-stats"><div class="read-result-donut" style="--correct-angle:${correctAngle}deg;--wrong-angle:${wrongAngle}deg" role="img" aria-label="${result.score} correct, ${wrong} incorrect, ${skipped} unanswered"><div><strong>${result.score}/${count}</strong><span>Correct answers</span></div></div>
        <dl class="read-result-legend"><div><dt><i class="is-correct"></i>Correct</dt><dd>${result.score}</dd></div><div><dt><i class="is-wrong"></i>Incorrect</dt><dd>${wrong}</dd></div><div><dt><i class="is-skipped"></i>Unanswered</dt><dd>${skipped}</dd></div></dl></div>
        ${state.room&&mode==='escape'?'<p role="status" data-reading-rank>Loading your ranking…</p>':''}
        ${paper?paper.reviewNav():''}
        <div class="read-result-actions">${button('View details','view-details','','primary')}${backButton()}${button('My Reading history','history')}</div></section></div>`);
      if(state.room&&mode==='escape')void call('readingRank',ownBody()).then(rank=>{const status=root.querySelector('[data-reading-rank]');if(visible()&&screen==='result'&&status)status.textContent='Your rank: #'+rank.rank+' / '+rank.total;}).catch(()=>{});
    }
    function displayReviewAnswer(q,value){
      return String(value??'').split(',').filter(Boolean).map(part=>q.choices?.find(choice=>choice.value===part)?.label||part).join(', ');
    }
    function reviewAnswer(item,q,index){
      const given=displayReviewAnswer(q,item.answer),expected=item.expected.map(value=>displayReviewAnswer(q,value)).join(' / ');
      const status=item.correct?'correct':given?'incorrect':'unanswered';
      // A teacher may add a solution later without changing the imported review status.
      const showDetails=q.reviewStatus!=='answer-only'||q.explanation||q.paraphrases||q.distractors||
        q.hintSentence||q.hintParagraphs||Object.values(q.reasoning||{}).some(Boolean);
      const explain=showDetails?`<button type="button" class="ghost tiny read-locate" data-read="locate" data-id="${index}" aria-label="${reviewText('Giải thích và định vị câu ','Explain and locate question ')}${q.originalNumber||item.number}" title="${reviewText('Giải thích và định vị thông tin','Explain and locate evidence')}">${reviewText('Giải thích','Explain')}</button>`:'';
      return `<span class="read-review-answer ${status}" data-review-question="${index}"><b class="read-review-number">${q.originalNumber||item.number}</b>
        ${given?`<span class="read-review-given">${esc(given)}</span>`:'<span class="read-review-empty">Unanswered</span>'}
        ${item.correct?'':`<span aria-hidden="true">→</span><strong class="read-review-expected">${esc(expected)}</strong>`}
        ${explain}</span>`;
    }
    // Persist the split on this device; both Reading Studio and Escape Room use the same review.
    function mountReviewDivider(){
      const grid=root.querySelector('.read-review-resizable'),handle=grid?.querySelector('[data-review-divider]');
      if(!handle)return;
      const storageKey='reasy-reading-review-split';
      const clamp=value=>Math.min(75,Math.max(25,value));
      let ratio=50,drag=null;
      try{const saved=localStorage.getItem(storageKey);if(saved!==null&&Number.isFinite(Number(saved)))ratio=clamp(Number(saved));}catch{}
      function apply(value,save=false){
        ratio=clamp(Math.round(value));
        grid.style.setProperty('--review-left',ratio+'fr');
        grid.style.setProperty('--review-right',(100-ratio)+'fr');
        handle.setAttribute('aria-valuenow',String(ratio));
        handle.setAttribute('aria-valuetext',ratio+'% passage, '+(100-ratio)+'% questions');
        if(save)try{localStorage.setItem(storageKey,String(ratio));}catch{}
      }
      apply(ratio);
      handle.addEventListener('pointerdown',event=>{
        if(!event.isPrimary||event.button!==0)return;
        event.preventDefault();handle.focus({preventScroll:true});
        const rect=handle.getBoundingClientRect();
        drag={id:event.pointerId,offset:event.clientX-(rect.left+rect.width/2)};
        handle.setPointerCapture(drag.id);grid.classList.add('read-review-dragging');
      });
      handle.addEventListener('pointermove',event=>{
        if(!drag||event.pointerId!==drag.id)return;
        const bounds=grid.getBoundingClientRect(),width=handle.getBoundingClientRect().width,gap=parseFloat(getComputedStyle(grid).columnGap)||0;
        const available=bounds.width-width-2*gap;
        if(available>0)apply((event.clientX-drag.offset-bounds.left-width/2-gap)/available*100);
      });
      function stop(event){
        if(!drag||event.pointerId!==drag.id)return;
        const id=drag.id;drag=null;grid.classList.remove('read-review-dragging');apply(ratio,true);
        if(handle.hasPointerCapture(id))handle.releasePointerCapture(id);
      }
      for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,stop);
      handle.addEventListener('dblclick',()=>apply(50,true));
      handle.addEventListener('keydown',event=>{
        const value={ArrowLeft:ratio-5,ArrowRight:ratio+5,Home:25,End:75,Enter:50}[event.key];
        if(value===undefined)return;event.preventDefault();apply(value,true);
      });
    }
    function renderReview(section=0){
      screen='review';
      if(paper)state=paper.section(section);
      const {test,result}=state,groups=new Set(),embedded=new Set();
      const items=result.items.map((item,i)=>{
        const q=test.questions[i],group=test.questionGroups.find(g=>g.id===q.groupId);let prefix='';
        if(group&&!groups.has(group.id)){
          groups.add(group.id);
          const renderText=text=>esc(text).replace(/\[\[(\d+)\]\]/g,(raw,number)=>{
            const index=test.questions.findIndex((question,n)=>question.groupId===group.id&&(question.originalNumber||n+1)===Number(number));
            if(index<0||embedded.has(index))return esc(raw);
            embedded.add(index);return reviewAnswer(result.items[index],test.questions[index],index);
          });
          let content=renderText(group.content||'');
          if(group.type==='table-completion'){
            embedded.clear();content='<div class="read-table-scroll"><table class="read-group-table"><tbody>'+String(group.content).split('\n').filter(row=>row.trim()).map((row,r)=>'<tr>'+row.split('|').map(cell=>{const tag=r===0?'th':'td';return '<'+tag+'>'+renderText(cell.trim())+'</'+tag+'>';}).join('')+'</tr>').join('')+'</tbody></table></div>';
          }
          const members=test.questions.map((q,n)=>({q,n})).filter(({q})=>q.groupId===group.id);
          const nums=members.map(({q,n})=>q.originalNumber||n+1);
          prefix=`<section class="read-review-group"><h4>Questions ${nums[0]}${nums.length>1?'–'+nums.at(-1):''} · ${esc(labels[group.type]||group.type)}</h4><div class="read-review-group-content">${content}</div>${group.options?.length?`<div class="read-review-option-list">${group.options.map(option=>`<span>${esc(option)}</span>`).join('')}</div>`:''}${group.image?`<img class="read-diagram" src="${esc(group.image)}" alt="Question diagram">`:''}</section>`;
        }
        if(embedded.has(i))return prefix;
        const answer=reviewAnswer(item,q,i),prompt=String(item.prompt||q.prompt||'');
        const inline=(!q.choices?.length||group?.type==='summary-completion')&&/_{3,}/.test(prompt);
        const text=inline?esc(prompt).replace(/_{3,}/,()=>answer):esc(prompt);
        const options=q.type==='multiple-choice'&&!q.pairGroup?q.choices?.map(choice=>{
          const chosen=choice.value===item.answer,correct=item.expected.includes(choice.value);
          return `<div class="read-review-choice ${correct?'correct':chosen?'incorrect':''}">${esc(choice.label)}${correct?' ✓':chosen?' ✕':''}</div>`;
        }).join(''):'';
        return prefix+`<article class="read-review-item" ${inline?'':`data-review-row="${i}"`}><p>${inline?'':`<b>${q.originalNumber||item.number}.</b> `}${text}</p>${options?`<div class="read-review-choices">${options}</div>`:''}${inline?'':answer}${q.pairGroup?'<small>Use each answer once. Any order is accepted.</small>':''}</article>`;
      }).join('');
      show(`<div class="read-review-heading"><div><h2>${esc(displayTitle(test.title))}</h2><p>${result.score}/${result.total} correct · ${time(result.seconds)}</p></div><div class="row">${button('← Results','result-summary')}${button('⛶ Fullscreen','fullscreen')}${backButton()}</div></div>
        ${paper?paper.reviewNav(section):''}<span data-vocab-status role="status"></span><div class="read-review-workbench read-review-resizable"><article class="panel read-review-reading" id="review-passage-pane"><h3>Reading passage</h3><div class="read-passage" data-review-passage-text>${passageMarks(test.passage,state.annotations||[],[])}</div></article>
        <div class="read-review-divider" data-review-divider role="separator" tabindex="0" aria-orientation="vertical" aria-label="Adjust passage and questions width" aria-controls="review-passage-pane review-questions-pane" aria-valuemin="25" aria-valuemax="75" aria-valuenow="50" title="Drag to resize · Double-click to reset"></div>
        <div class="read-review-right" id="review-questions-pane"><section class="panel read-review-questions" data-review-questions><h3>Review answers</h3>${items}</section>
        <section class="panel read-review-explanation" data-review-explanation hidden><div class="sectionhead"><h3 data-review-explanation-title></h3>${button(reviewText('Đóng','Close'),'close-review-passage')}</div><div data-review-explanation-body></div></section></div></div>
        <nav class="read-review-nav" aria-label="Review question navigation">${result.items.map((item,i)=>`<button type="button" data-read="review-jump" data-id="${i}" class="${item.correct?'correct':item.answer?'incorrect':'unanswered'}" aria-label="Question ${test.questions[i].originalNumber||item.number}">${test.questions[i].originalNumber||item.number}</button>`).join('')}</nav>`);
      mountReviewDivider();
    }
    function locateReview(index){
      const {test,result}=state,q=test.questions[index],item=result.items[index];
      if(!q||!item)return;
      const text=root.querySelector('[data-review-passage-text]'),panel=root.querySelector('[data-review-explanation]');
      const locations=escapeHints(test,q),sentence=locations.find(mark=>mark.color==='blue');
      const hints=(sentence?[sentence]:locations).map(mark=>({...mark,color:'evidence'}));
      text.innerHTML=passageMarks(test.passage,state.annotations||[],hints);
      panel.querySelector('[data-review-explanation-title]').textContent=reviewText('Câu ','Question ')+(q.originalNumber||item.number)+' · '+reviewText('Giải thích đáp án','Answer explanation');
      panel.querySelector('[data-review-explanation-body]').innerHTML=reviewDetails(test,q,item,reviewLanguage);
      panel.hidden=!root.querySelector('[data-read="locate"][data-id="'+index+'"]');panel.scrollTop=0;
      for(const answer of root.querySelectorAll('[data-review-question]'))answer.classList.toggle('active',Number(answer.dataset.reviewQuestion)===index);
      for(const nav of root.querySelectorAll('[data-read="review-jump"]')){
        if(Number(nav.dataset.id)===index)nav.setAttribute('aria-current','true');else nav.removeAttribute('aria-current');
      }
      const evidence=text.querySelector('.read-mark-evidence');
      if(evidence)evidence.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
      const question=root.querySelector('[data-review-question="'+index+'"]');
      if(question)question.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'});
      if(!panel.hidden&&window.matchMedia('(max-width:900px)').matches)panel.scrollIntoView({behavior:'smooth',block:'start'});
    }
    async function myHistory(){
      voice.stop();clearTimers();screen='history';route('','?view=history');
      const {attempts}=await call('readingHistory');
      show(`<section class="panel"><div class="sectionhead"><h2>My Reading History</h2>${backButton()}</div><div class="tablewrap"><table><thead><tr><th>Test</th><th>Mode</th><th>Date</th><th>Result</th><th></th></tr></thead>
      <tbody>${attempts.map(a=>`<tr><td>${esc(displayTitle(a.title))}</td><td>${a.mode==='studio'?'Reading Studio':'Escape Room'}</td><td>${esc(when(a.createdAt))}</td><td>${a.submittedAt?`${a.score}/${a.count}`:'In progress'}</td><td>${button(a.submittedAt?'Review':'Continue','resume',a.mode+':'+a.id)}</td></tr>`).join('')||'<tr><td colspan="5">No Reading attempts yet.</td></tr>'}</tbody></table></div></section>`);
    }
    async function resume(id){
      state=await call('readingState',{attemptId:id,...(guestToken?{guestToken}:{})});
      route('/attempt/'+id);
      renderState();
    }
    const classReviewLink=id=>roomLink(id)+'?host=1&view=correction';
    const correctionLinks=id=>`<a class="primary read-class-link" data-read="class-correction" data-id="${esc(id)}" href="${esc(classReviewLink(id))}">Open class correction</a>${button('Copy correction link','copy-class-review',id)}`;
    const classNumber=index=>classData.questions[index].number;
    const classRate=q=>q.rate===null?'—':q.rate+'%';
    const classBadge=q=>`<span class="read-class-rate rate-${q.severity}" title="${q.wrong} of ${q.total} wrong">${classRate(q)}</span>`;
    const classLegend=()=>'<div class="read-class-legend" aria-label="Wrong rate"><span class="rate-low">0–&lt;20%</span><span class="rate-medium">20–&lt;50%</span><span class="rate-orange">50–&lt;80%</span><span class="rate-high">80–100%</span><span class="rate-empty">No students</span></div>';
    function classQuestionList(person,status){
      return person.statuses.map((value,i)=>(status==='wrong'?value!=='correct':value===status)?classNumber(i):null).filter(n=>n!==null).join(', ')||'—';
    }
    async function showClassRoom(id,correction=false){
      voice.stop();clearTimers();closeMarkMenu();
      const result=await call('readingRoomAnalysis',{roomId:id});
      if(!visible())return;
      room=result.room;classData=result;classPending=null;classSelected=null;classEvidence=[];classEvidenceIndex=null;classIndex=0;message='';
      if(correction)renderClassCorrection();else renderClassAnalysis();
    }
    function renderClassAnalysis(){
      screen='class-analysis';route('/room/'+room.id,'?host=1&view=analysis');
      const {students,questions,test}=classData,count=students.length,max=questions.length;
      const mean=count?Math.round(students.reduce((n,student)=>n+student.score,0)/count*10)/10:0;
      show(`<section class="panel read-class-header"><div class="sectionhead"><div><h2>Class analysis</h2><p>${esc(displayTitle(test.title))} · Live Room finished</p></div>${button('← Rooms','rooms')}</div>
        <div class="read-class-metrics"><div><span>Students</span><strong>${count}</strong></div><div><span>Average score</span><strong>${count?mean+'/'+max:'—'}</strong></div><div><span>Questions</span><strong>${max}</strong></div></div>
        <div class="row">${correctionLinks(room.id)}${button('⛶ Fullscreen','fullscreen')}</div>${statusBox()}</section>
        <section class="panel"><div class="sectionhead"><h2>Question analysis</h2>${classLegend()}</div><p>${mode==='escape'?'Wrong rate includes students who made at least one mistake or left the room unanswered.':'Wrong rate includes unanswered questions.'} ${count?count+' students in this room.':'No students joined this room.'}</p><div class="tablewrap"><table class="read-class-table"><thead><tr><th>Question</th><th>Wrong (incl. blank)</th><th>Incorrect answers</th><th>Unanswered</th><th>Wrong rate</th><th>Review</th></tr></thead><tbody>${[...questions].sort((a,b)=>b.wrong-a.wrong||a.index-b.index).map(q=>`<tr><td><strong>Q${q.number}</strong></td><td>${q.wrong}/${q.total}</td><td>${q.incorrect}</td><td>${q.unanswered}</td><td>${classBadge(q)}${q.commonWrong?.length?`<details><summary>Common mistake</summary>${q.commonWrong.map(item=>`<div>${esc(item.answer)} · ${item.count} students</div>`).join('')}</details>`:''}</td><td>${button('Review','class-question',q.index,'ghost tiny')}</td></tr>`).join('')}</tbody></table></div></section>
        <section class="panel"><h2>Student ranking</h2><div class="tablewrap"><table class="read-class-table"><thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Wrong questions</th><th>Of which unanswered</th><th>Time</th></tr></thead><tbody>${students.map(student=>`<tr><td>#${student.rank}</td><td>${esc(student.name)}</td><td><strong>${student.score}/${max}</strong></td><td>${esc(classQuestionList(student,'wrong'))}</td><td>${esc(classQuestionList(student,'unanswered'))}</td><td>${time(student.seconds)}</td></tr>`).join('')||'<tr><td colspan="6">No students joined.</td></tr>'}</tbody></table></div></section>`);
    }
    function classMarksHtml(source,scope,offset=0,render){
      const pairs=[...classData.notes,...(classPending?[classPending]:[])].map(note=>{
        const range=scope==='passage'?note.passage:note.question?.scope===scope?note.question:null;
        return range?{...range,color:note.color}:null;
      }).filter(Boolean);
      const highlights=(classData.highlights||[]).filter(mark=>mark.scope===scope);
      const evidence=scope==='passage'?classEvidence:[];
      const shift=mark=>({...mark,start:Math.max(0,mark.start-offset),end:Math.min(source.length,mark.end-offset)});
      const ranges=[...pairs,...evidence,...highlights].map(shift).filter(mark=>mark.end>mark.start);
      const points=[...new Set([0,source.length,...ranges.flatMap(mark=>[mark.start,mark.end])])].sort((a,b)=>a-b);
      return points.slice(0,-1).map((start,i)=>{
        const end=points[i+1],covers=mark=>mark.start<=start+offset&&mark.end>=end+offset;
        const pair=pairs.findLast(covers),found=evidence.some(covers),highlight=highlights.some(covers);
        const text=(render?render(start+offset,end+offset):esc(source.slice(start,end))).replace(/\r/g,'&#13;');
        return pair||found||highlight?`<mark class="read-class-mark${pair?' pair-color-'+pair.color:''}${found?' class-evidence':''}${highlight?' class-highlight':''}">${text}</mark>`:text;
      }).join('');
    }
    function classSource(scope,source,tag='span',cls='',start=0,end=String(source??'').length,render){
      const text=String(source??'');classSourceText.set(scope,text);
      return `<${tag} class="${cls}" data-class-source="${esc(scope)}" data-class-offset="${start}" data-class-end="${end}">${classMarksHtml(text.slice(start,end),scope,start,render)}</${tag}>`;
    }
    // Preserve persisted vocabulary-note offsets while using the student's split prompts/table cells.
    function classMarkedText(text,scope){
      const test=classData.test;
      const prompt=scope.match(/^q:(\d+):prompt(?::(\d+))?$/);
      if(prompt){
        const i=Number(prompt[1]),raw=test.questions[i].prompt,part=prompt[2];
        const start=part===undefined?0:raw.split(/(_{3,})/).slice(0,Number(part)).join('').length;
        return classSource('q:'+i+':prompt',raw,'span','',start,start+text.length);
      }
      const choice=scope.match(/^q:(\d+):choice:(.*)$/);
      if(choice){const i=Number(choice[1]),j=test.questions[i].choices.findIndex(c=>c.value===choice[2]);if(j>=0)return classSource('q:'+i+':option:'+j,text);}
      const gi=test.questionGroups.findIndex(g=>scope.startsWith('g:'+g.id+':'));
      if(gi>=0){
        const g=test.questionGroups[gi],suffix=scope.slice(('g:'+g.id+':').length),raw=String(g.content||'');
        const option=suffix.match(/^option:(\d+)$/);
        if(option){const j=Number(option[1]),source=g.options[j];if(source===text)return classSource('g:'+gi+':option:'+j,source);const qi=test.questions.findIndex(q=>q.groupId===g.id);const ci=test.questions[qi]?.choices.findIndex(c=>c.label===text);if(ci>=0)return classSource('q:'+qi+':option:'+ci,text);}
        const content=suffix.match(/^content:(\d+)$/),cell=suffix.match(/^(\d+):(\d+):(\d+)$/);
        let offset=0,segment=raw,part;
        if(content)part=Number(content[1]);
        else if(cell){
          const lines=raw.split('\n');const row=lines.map((line,i)=>({line,i})).filter(x=>x.line.trim())[Number(cell[1])];
          if(!row)return esc(text);
          offset=lines.slice(0,row.i).reduce((sum,line)=>sum+line.length+1,0);
          const cells=row.line.split('|'),value=cells[Number(cell[2])]||'';
          offset+=cells.slice(0,Number(cell[2])).reduce((sum,c)=>sum+c.length+1,0)+value.length-value.trimStart().length;
          segment=value.trim();part=Number(cell[3]);
        }
        if(part!==undefined){offset+=segment.split(/(\[\[\d+\]\])/g).slice(0,part).join('').length;return classSource('g:'+gi+':content',raw,'span','',offset,offset+text.length);}
      }
      return esc(text);
    }
    function classAnswerKey(index){return room.id+':'+index;}
    function classTools(i){
      const stat=classData.questions[i];if(!stat)return '';
      return `<span class="read-class-inline-tools rate-${stat.severity}" data-class-question="${i}">${classBadge(stat)}<button type="button" class="ghost tiny" data-read="class-locate" data-id="${i}" aria-pressed="${classEvidenceIndex===i}">${classEvidenceIndex===i?'Clear location':'Locate info'}</button></span>`;
    }
    function rememberClassAnswers(){
      if(screen!=='class-review')return;
      const form=root.querySelector('[data-class-form]');if(!form)return;
      const answers=readAnswers(form,classData.test.questions.length);
      const indexes=mode==='escape'?[classIndex]:answers.map((_,i)=>i);
      indexes.forEach(i=>classTeacherAnswers.set(classAnswerKey(i),answers[i]||''));
    }
    function renderClassCorrection(keepLocation=false){
      const continuing=screen==='class-review';
      screen='class-review';route('/room/'+room.id,'?host=1&view=correction');
      if(!keepLocation){classEvidence=[];classEvidenceIndex=null;}classSourceText=new Map();
      const {test,questions,students}=classData,answers=classAnswers();
      selectedCard=null;
      const head=`<div class="read-play-head"><div><h2>${esc(displayTitle(test.title))}</h2><p>Teacher correction · ${students.length} students</p></div><div class="row">${adventureEscape?button(paperLabel(),'escape-paper'):''}${button('← Analysis','class-analysis')}${button('Undo highlight','class-undo-highlight')}${button('Copy correction link','copy-class-review')}${button('⛶ Fullscreen','fullscreen')}</div></div>`;
      const noteOpen=continuing&&root.querySelector('[data-class-notes]')?.open;
      const notes=`<details class="panel read-class-notes" data-class-notes ${noteOpen?'open':''}><summary>Vocabulary · Synonyms &amp; paraphrases <span data-class-note-count></span></summary><div class="read-class-toolbar"><div><strong data-class-note-instruction></strong></div><div class="row"><label data-class-meaning hidden>Vietnamese meaning <input maxlength="500" data-class-word-meaning placeholder="Nghĩa tiếng Việt"></label>${button('Save word','class-save-word','','primary')}${button('Cancel','class-cancel-note')}</div></div><div data-class-notes-list></div><div class="row">${button('Export Excel','class-export','','primary')}</div></details>`;
      let right;
      if(mode==='studio')right=`<section class="panel read-question-panel"><h3>Questions</h3><form data-class-form>${studioQuestions(test,answers)}</form></section>`;
      else{
        const i=classIndex,q=test.questions[i],group=test.questionGroups.find(g=>g.id===q.groupId),header=groupHeader(group,test,answers,i),prompt=questionPrompt(q,i,answers[i]);
        const name=q.room&&q.room!=='Room '+(i+1)?q.room:'Room '+(i+1);
        right=`<section class="panel read-escape-card"><div class="escape-room-title"><span class="escape-lock" aria-hidden="true">${adventureEscape?'':'🔒'}</span><div><span>${esc(labels[q.type]||'Reading')} · ${i+1} / ${test.questions.length}</span><h2>${esc(name)}</h2></div></div>${classTools(i)}${q.limit?`<small>Maximum ${q.limit} ${q.limit===1?'word':'words'}</small>`:''}<form data-class-form><fieldset class="escape-controls">${header?.html||''}${header?.inline.has(i)?'':`<p>${prompt.html}</p>${prompt.inline?'':answerInput(q,i,answers[i])}`}</fieldset></form><div class="row">${i>0?button('← Previous','class-jump',i-1):''}${i+1<test.questions.length?button('Next room →','class-jump',i+1,'primary'):''}</div></section>`;
      }
      show(`${mode==='escape'?'<div class="escape-mast">'+head+'</div>':head}${notes}<div class="row read-class-scale">${classLegend()}${statusBox()}</div>${classData.legacyEscape?'<p class="notice">Older Escape attempts lack full retry history. Some wrong rates may be lower than the actual rates.</p>':''}<div class="read-workbench read-class-student-workbench">${passagePanel(test,[],[])}${right}</div>
        <nav class="read-question-nav read-class-nav" aria-label="Class question navigation"><span class="read-nav-count">Wrong rate</span><div class="read-nav-buttons">${questions.map(q=>`<button type="button" class="rate-${q.severity}" data-read="class-jump" data-id="${q.index}" title="Question ${q.number}: ${classRate(q)} wrong" aria-label="Question ${q.number}: ${classRate(q)} wrong">${q.number}</button>`).join('')}</div></nav>`);
      renderClassNotes();updateClassInstruction();if(mode==='studio')refreshCardGroups();
    }
    function updateClassInstruction(){
      const label=root.querySelector('[data-class-note-instruction]');
      if(!label)return;
      label.textContent=classPending
        ?'“'+(classPending.question||classPending.passage).text+'” · Save this word or select its match in the '+(classPending.question?'passage':'question')+' and choose Take note.'
        :'Select text in the passage or a question, then choose Highlight or Take note.';
      for(const node of root.querySelectorAll('[data-read="class-cancel-note"],[data-read="class-save-word"],[data-class-meaning]'))node.hidden=!classPending;
      const meaning=root.querySelector('[data-class-word-meaning]');
      if(meaning)meaning.value=classPending?.vi||'';
      root.querySelector('[data-read="class-undo-highlight"]').disabled=!classData.highlights?.length;
    }
    function renderClassNotes(){
      const list=root.querySelector('[data-class-notes-list]');if(!list)return;
      root.querySelector('[data-class-note-count]').textContent='('+classData.notes.length+')';
      root.querySelector('[data-read="class-export"]').disabled=!classData.notes.length;
      list.innerHTML=classData.notes.length?classData.notes.map(note=>`<form class="read-class-note" data-class-gloss data-note-id="${esc(note.id)}"><div class="read-class-pair">${[note.question,note.passage].filter(Boolean).map(range=>`<mark class="read-class-mark pair-color-${note.color}">${esc(range.text)}</mark>`).join('<span aria-hidden="true">↔</span>')}</div><div class="read-class-note-controls"><label><span>Vietnamese meaning (optional)</span><input name="vi" maxlength="500" value="${esc(note.vi)}" placeholder="Nghĩa tiếng Việt"></label><button type="submit" class="ghost tiny">Save</button>${button('Remove','class-remove-note',note.id,'ghost tiny')}</div></form>`).join(''):'<p>No vocabulary notes yet.</p>';
    }
    function classNotesWithGlosses(){
      const values=new Map([...root.querySelectorAll('[data-class-gloss]')].map(form=>[form.dataset.noteId,form.elements.vi.value.trim()]));
      return classData.notes.map(note=>({...note,vi:values.get(note.id)??note.vi}));
    }
    async function persistClassNotes(notes,completePair=false){
      const result=await call('readingSaveReviewNotes',{roomId:room.id,revision:classData.revision,notes});
      if(!visible()||screen!=='class-review')return;
      classData.notes=result.notes;classData.revision=result.revision;if(completePair)classPending=null;renderClassNotes();updateClassMarks();updateClassInstruction();
    }
    function updateClassMarks(){
      for(const element of root.querySelectorAll('[data-class-source]')){
        const scope=element.dataset.classSource;
        const start=Number(element.dataset.classOffset||0),end=Number(element.dataset.classEnd);
        element.innerHTML=classMarksHtml((classSourceText.get(scope)||'').slice(start,end),scope,start);
      }
    }
    function classSelectionMark(){
      const selected=window.getSelection();
      if(!selected?.rangeCount||selected.isCollapsed)return null;
      const range=selected.getRangeAt(0),startNode=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
      const source=startNode?.closest('[data-class-source]');
      if(!source||!root.contains(source)||!source.contains(range.endContainer))return null;
      const before=range.cloneRange();before.selectNodeContents(source);before.setEnd(range.startContainer,range.startOffset);
      let start=selectionText(before).length+Number(source.dataset.classOffset||0),end=start+selectionText(range).length;
      const raw=classSourceText.get(source.dataset.classSource)||'';
      while(start<end&&/\s/.test(raw[start]))start++;
      while(end>start&&/\s/.test(raw[end-1]))end--;
      if(end<=start||end-start>500||end>raw.length)return null;
      return {scope:source.dataset.classSource,start,end,text:raw.slice(start,end)};
    }
    function showClassNoteMenu(){
      if(!visible()||screen!=='class-review')return;
      const selected=classSelectionMark();if(!selected){closeMarkMenu();classSelected=null;return;}
      const rect=window.getSelection().getRangeAt(0).getBoundingClientRect();
      closeMarkMenu();classSelected=selected;
      const menu=document.createElement('div');menu.dataset.readingMarkMenu='';menu.className='read-mark-menu';
      const marked=classHighlightIndex(selected)>=0;
      menu.innerHTML=button(marked?'Remove highlight':'Highlight','class-highlight')+button('Take note','class-add-note');
      placeMarkMenu(menu,rect);
    }
    function placeMarkMenu(menu,rect){
      root.append(menu);
      const top=rect.bottom+8+menu.offsetHeight<=innerHeight-8?rect.bottom+8:rect.top-menu.offsetHeight-8;
      menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px';
      menu.style.top=Math.max(8,top)+'px';
    }
    function classHighlightIndex(mark){
      return (classData.highlights||[]).findIndex(other=>other.scope===mark.scope&&other.start===mark.start&&other.end===mark.end);
    }
    function takeClassSelection(){
      const selected=classSelectionMark()||(root.querySelector('[data-reading-mark-menu]')?classSelected:null);
      classSelected=null;closeMarkMenu();window.getSelection()?.removeAllRanges();
      return selected;
    }
    async function toggleClassHighlight(undo){
      const highlights=[...(classData.highlights||[])];
      if(undo){
        if(!highlights.length)return;
        highlights.pop();
      }else{
        const selected=takeClassSelection();
        if(!selected)return;
        const index=classHighlightIndex(selected);
        if(index>=0)highlights.splice(index,1);
        else{
          if(highlights.length>=200){notice('Highlight limit reached. Undo a highlight first.');return;}
          const {scope,start,end}=selected;
          highlights.push({scope,start,end});
        }
      }
      const result=await call('readingSaveReviewNotes',{roomId:room.id,revision:classData.revision,highlights});
      if(!visible()||screen!=='class-review')return;
      classData.highlights=result.highlights;classData.revision=result.revision;
      updateClassMarks();updateClassInstruction();notice('');
    }
    async function addClassNote(){
      const selected=takeClassSelection();
      if(!selected){notice('Select text within a question or the passage first.');return;}
      const {scope,...range}=selected;
      const fromPassage=scope==='passage';
      if(classPending&&Boolean(classPending.passage)===fromPassage){
        notice('Choose a match in the '+(fromPassage?'question':'passage')+', or save the first word on its own.');return;
      }
      const overlap=classData.notes.some(note=>{
        const prior=fromPassage?note.passage:note.question?.scope===scope?note.question:null;
        return prior&&prior.start<selected.end&&prior.end>selected.start;
      });
      if(overlap){notice('This phrase already overlaps a saved note. Choose another phrase or remove that note.');return;}
      const side=fromPassage?{passage:range}:{question:selected};
      if(!classPending){
        if(classData.notes.length>=100){notice('The room has reached 100 notes.');return;}
        const counts=Array.from({length:12},(_,color)=>classData.notes.filter(note=>note.color===color).length);
        classPending={id:crypto.randomUUID(),color:counts.indexOf(Math.min(...counts)),vi:'',...side};
        root.querySelector('[data-class-notes]').open=true;
        updateClassMarks();updateClassInstruction();notice('');
        root.querySelector('[data-class-word-meaning]').focus();
      }else{
        await persistClassNotes([...classNotesWithGlosses(),{...classPending,...side}],true);
        notice('Vocabulary pair saved to this Live Room.');
      }
    }
    function jumpClassQuestion(index){
      if(mode==='escape'&&classIndex!==index){
        const panel=root.querySelector('.read-passage-panel'),top=panel?.scrollTop||0;
        const glosses=classNotesWithGlosses();
        classIndex=index;renderClassCorrection();
        const nextPanel=root.querySelector('.read-passage-panel');
        if(nextPanel)nextPanel.scrollTop=top;
        root.querySelectorAll('[data-class-gloss]').forEach((form,i)=>{form.elements.vi.value=glosses[i].vi;});
        return;
      }
      root.querySelector('[data-class-question="'+index+'"]')?.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
    }
    function locateClassQuestion(index){
      const q=classData.test.questions[index];if(!q)return;
      const wasLocated=classEvidenceIndex===index;
      const hints=wasLocated?[]:escapeHints(classData.test,q);
      const exact=hints.filter(mark=>mark.color==='blue');
      classEvidence=exact.length?exact:hints;
      classEvidenceIndex=classEvidence.length?index:null;
      updateClassMarks();
      for(const control of root.querySelectorAll('[data-read="class-locate"]')){
        const active=Number(control.dataset.id)===classEvidenceIndex;
        control.setAttribute('aria-pressed',String(active));
        control.textContent=active?'Clear location':'Locate info';
      }
      if(!wasLocated&&!classEvidence.length){notice('No verified passage location is available for this question.');return;}
      notice('');jumpClassQuestion(index);
      root.querySelector('.class-evidence')?.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
    }
    async function exportClassNotes(){
      const notes=classNotesWithGlosses();
      if(!notes.length)return;
      if(notes.some((note,i)=>note.vi!==classData.notes[i].vi))await persistClassNotes(notes);
      const bytes=window.WhReadingNotesExport.workbook(classData.notes);
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const link=document.createElement('a');link.href=url;link.download=(classData.test.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)||'Reading')+' - vocabulary.xlsx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      notice('Excel vocabulary file exported.');
    }

    async function rooms(){
      voice.stop();clearTimers();screen='rooms';route('','?view=rooms');
      const {rooms}=await call('readingRooms');
      show(`<section class="panel"><div class="sectionhead"><h2>${mode==='studio'?'Online Reading rooms':'Escape Race rooms'}</h2>${backButton()}</div><div class="tablewrap"><table><thead><tr><th>Test</th><th>Status</th><th>Started</th><th></th></tr></thead><tbody>
      ${rooms.filter(r=>r.mode===mode).map(r=>`<tr><td>${esc(r.title)}</td><td>${esc(r.status)}</td><td>${esc(when(r.startedAt))}</td><td><div class="row">${button(r.mode==='studio'&&r.status==='finished'?'Class analysis':'Open dashboard','open-room',r.id)}${r.status==='finished'?correctionLinks(r.id):''}</div></td></tr>`).join('')||'<tr><td colspan="4">No rooms yet.</td></tr>'}</tbody></table></div></section>`);
    }
    async function showBoard(id){
      voice.stop();clearTimers();screen='board';
      route('/room/'+id,'?host=1');
      boardCache=new window.ReasyBoard(mode==='escape'?(a,b)=>b.cleared-a.cleared||a.wrong-b.wrong||a.updatedAt-b.updatedAt||a.id.localeCompare(b.id):(a,b)=>a.id.localeCompare(b.id));
      const result=await call('readingBoard',{roomId:id,versions:boardCache.versions});
      if(!visible()||screen!=='board')return;
      room=result.room;boardQuestionNumbers=result.questionNumbers||[];board=boardCache.apply(result);
      if(mode==='studio'&&room.status==='finished'){await showClassRoom(id);return;}
      show(`<section class="panel read-room-head"><div class="sectionhead"><h2>${esc(room.title)}</h2>${button('← Rooms','rooms')}</div>
        <p><span class="tag" data-room-status>${esc(room.status)}</span></p>
        ${mode==='escape'&&room.status==='waiting'?`<label class="field" data-escape-prize-setup><span>Treasure message for this race (optional)</span><textarea maxlength="400" rows="3" data-room-treasure placeholder="Leave blank to use the test’s treasure message."></textarea></label>`:''}
        <label class="field"><span>Student room link</span><input readonly value="${esc(roomLink(room.id))}"></label>
        ${mode==='studio'?`<label class="field" data-room-time><span>Total time limit (minutes, 0 = unlimited)</span><input type="number" data-room-minutes min="0" max="180" step="1" required value="${esc(room.minutes??0)}"></label><div class="row" data-room-time-actions ${room.status==='active'?'':'hidden'}><small data-room-remaining></small>${button('Apply time change','room-time','','primary')}</div>`:''}
        <div class="row">${button('Copy link','copy-room')}${button('Fullscreen','fullscreen')}${button('Start','room-start','','primary')}${button('End room','room-end','','danger')}</div>
        ${mode==='escape'?`<div class="row read-correction-actions" data-correction-actions hidden>${correctionLinks(room.id)}</div>`:''}
      </section>
      ${mode==='escape'&&room.status!=='finished'?'<reasy-music phase="'+(room.status==='waiting'?'lobby':'play')+'"></reasy-music>':''}
      <section class="panel"><h2>${mode==='escape'?'Leaderboard':'Student progress'}</h2><div class="tablewrap"><table class="read-live-table"><thead><tr>${mode==='studio'?'<th>Students</th><th>Status</th><th>Current question</th><th>Answered</th><th>Live answers</th><th>Score</th><th>Actions</th>':'<th>Rank</th><th>Student</th><th>Progress</th><th>Correct</th><th>Wrong</th><th>Time</th><th>Status</th>'}</tr></thead><tbody data-reading-board></tbody></table></div>${statusBox()}</section>`);
      boardRows();poll=setInterval(()=>void refreshBoard(),2000);
    }
    const boardNumber=index=>boardQuestionNumbers[index]??index+1;
    function boardRows(){
      if(!visible()||screen!=='board')return;
      root.querySelector('[data-room-status]').textContent=room.status;
      root.querySelector('[data-read="room-start"]').hidden=room.status!=='waiting';
      if(room.status!=='waiting')root.querySelector('[data-escape-prize-setup]')?.remove();
      const minutesInput=root.querySelector('[data-room-minutes]');
      if(minutesInput){
        const previous=minutesInput.dataset.serverMinutes??String(room.minutes??0);
        if(minutesInput.value===previous||!minutesInput.dataset.serverMinutes)minutesInput.value=room.minutes??0;
        minutesInput.dataset.serverMinutes=String(room.minutes??0);
        minutesInput.disabled=room.status==='finished';
        const actions=root.querySelector('[data-room-time-actions]');
        if(actions)actions.hidden=room.status!=='active';
        const remaining=root.querySelector('[data-room-remaining]');
        if(remaining)remaining.textContent=room.deadline?'Remaining: '+time(Math.max(0,Math.ceil((room.deadline-Date.now())/1000))):'Unlimited time';
      }
      root.querySelector('[data-read="room-end"]').hidden=room.status==='finished';
      const correction=root.querySelector('[data-correction-actions]');if(correction)correction.hidden=room.status!=='finished';
      const music=root.querySelector('reasy-music');
      if(room.status==='finished')music?.remove();else music?.setAttribute('phase',room.status==='waiting'?'lobby':'play');
      const remove=person=>room.status==='finished'?'':`<button type="button" class="ghost live-remove-student" data-read="remove-student" data-id="${esc(person.id)}" title="Remove from room" aria-label="Remove ${esc(person.name)} from room">×</button>`;
      root.querySelector('[data-reading-board]').innerHTML=board.map((person,i)=>mode==='studio'?`<tr><td><span class="live-student-name">${button(esc(person.name),'monitor',person.id,'read-student-link')}${remove(person)}</span></td><td><span class="tag ${person.submittedAt?'completed-tag':''}">${person.submittedAt?'Submitted':room.status==='waiting'?'Waiting':'In progress'}</span></td><td>${person.submittedAt||room.status==='waiting'?'—':boardNumber(Math.max(0,Math.min(person.count-1,person.currentQuestion??0)))}</td><td>${person.answered}/${person.count}</td><td><div class="read-live-answers">${Array.from({length:person.count},(_,index)=>{const status=person.statuses?.[index]||'unanswered';return `<span class="read-live-answer ${status}" title="Question ${boardNumber(index)}: ${status}" aria-label="Question ${boardNumber(index)}: ${status}">${boardNumber(index)}</span>`;}).join('')}</div><small>${person.correct} correct · ${person.wrong} incorrect · ${person.count-person.answered} unanswered</small></td><td>${person.correct}/${person.count}</td><td><div class="read-board-actions">${button('View details','monitor',person.id,'ghost')}</div></td></tr>`:`<tr>${mode==='escape'?'<td>'+(i+1)+'</td>':''}<td><span class="live-student-name">${esc(person.name)}${remove(person)}</span></td>
        <td>${mode==='escape'?person.cleared:person.answered}/${person.count}</td><td>${person.correct}</td><td>${person.wrong}</td><td>${time(person.seconds)}</td>
        <td>${person.submittedAt?'Completed':room.status==='waiting'?'Waiting':'In progress'}</td>${mode==='studio'?'<td>'+button('Monitor','monitor',person.id,'tiny ghost')+'</td>':''}</tr>`).join('')||'<tr><td colspan="8">Waiting for students…</td></tr>';
    }
    async function refreshBoard(){
      if(!visible()||screen!=='board'||busy||boardLoading||document.hidden)return;
      boardLoading=true;
      const roomId=room.id;
      try{const result=await call('readingBoard',{roomId,versions:boardCache.versions});if(!visible()||screen!=='board'||room.id!==roomId||busy)return;room=result.room;boardQuestionNumbers=result.questionNumbers||[];board=boardCache.apply(result);
        if(room.status==='active')for(const person of board)if(!person.submittedAt)person.seconds=Math.max(0,Math.floor((Date.now()-(room.startedAt||person.startedAt))/1000));
        if(room.status==='finished'&&mode==='studio'){await showClassRoom(room.id);return;}
        boardRows();if(room.status==='finished')clearInterval(poll);}
      catch(error){notice(error.message,'error');}
      finally{boardLoading=false;}
    }
    async function monitor(attemptId){
      voice.stop();clearInterval(poll);screen='monitor';selectedAttempt=attemptId;drawing=false;stroke=null;
      room.monitor=await call('readingMonitor',{roomId:room.id,attemptId});
      if(!visible()||screen!=='monitor')return;
      show(`<section class="panel"><div class="sectionhead"><h2>Live · ${esc(room.monitor.attempt.name)}</h2><div class="row">${button('⛶ Fullscreen','fullscreen')}${button('← Dashboard','dashboard')}</div></div><div class="row">${button('Turn on microphone','voice')}<button type="button" data-read="voice-grant" hidden>Allow student microphone</button><span data-reading-voice-status role="status"></span></div><form data-teacher-note>${textarea('note','Send note to student',room.monitor.teacherNote,2)}<div class="row"><button type="submit" class="primary">Send note</button>${button('Delete note','delete-teacher-note','','danger')}</div></form>${statusBox()}</section>
      <div class="read-workbench">${passagePanel(room.monitor.test,room.monitor.annotations,room.monitor.teacherMarks)}
      <section class="panel"><h3>Student answers</h3><div data-monitor-answers></div></section></div>`);
      monitorRows();poll=setInterval(()=>void refreshMonitor(),2000);
    }
    async function saveTeacherNote(note){
      const result=await call('readingTeacherNote',{roomId:room.id,attemptId:selectedAttempt,note});
      if(!visible()||screen!=='monitor')return;
      const saved=result.teacherNote??note;
      room.monitor.teacherNote=saved;
      const input=root.querySelector('[data-teacher-note] textarea[name="note"]');
      if(input)input.value=saved;
    }
    function monitorRows(){
      const monitor=room.monitor;
      root.querySelector('[data-monitor-answers]').innerHTML=monitor.test.questions.map((q,i)=>`<article class="read-monitor-question ${monitor.statuses[i]} ${monitor.currentQuestion===i?'current':''}"><strong>${q.originalNumber||i+1}. ${esc(q.prompt)}</strong><p>Student: ${esc(monitor.answers[i]||'—')}</p><small>Key: ${esc(q.answers.join(' / '))}</small></article>`).join('');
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
      if(user){
        state=await call('readingJoin',{roomId:room.id});
        if(visible()){if(state.status==='active')enterFullscreen();renderState();}
        return;
      }
      const stored=sessionStorage.getItem('reasy-reading-guest-'+room.id);
      if(!user&&stored){
        try{
          const previous=JSON.parse(stored);guestToken=previous.token;
          state=await call('readingState',{attemptId:previous.id,guestToken});renderState();return;
        }catch(error){
          if(error.status===403){if(visible())renderRoomUnavailable(error.message);return;}
        }
      }
      show(`<section class="panel hero"><div><span class="eyebrow">${mode==='studio'?'Reading Studio':'Escape Room'}</span><h2>${esc(room.title)}</h2></div>
        <form data-reading-join>${user?'<p>Joining with your Reasy account.</p>':field('name','Nickname','','text','required maxlength="50"')}
        ${statusBox()}<button class="primary" type="submit">Join room</button></form>${backButton()}</section>`);
    }

    root.addEventListener('error',event=>{if(event.target.matches?.('.read-cover img'))event.target.remove();},{capture:true,signal});
    root.addEventListener('dragstart',event=>{
      const card=event.target.closest('[data-reading-card]');if(!card||screen!=='studio'&&!correctionStudio())return;
      event.dataTransfer.setData('application/x-reasy-card',JSON.stringify({group:card.dataset.readingCardGroup,value:card.dataset.readingCard}));event.dataTransfer.effectAllowed='copy';
    },{signal});
    root.addEventListener('dragover',event=>{if((screen==='studio'||correctionStudio())&&event.target.closest('[data-reading-drop]'))event.preventDefault();},{signal});
    root.addEventListener('drop',event=>{
      const slot=event.target.closest('[data-reading-drop]');if(!slot||screen!=='studio'&&!correctionStudio())return;
      event.preventDefault();
      try{const card=JSON.parse(event.dataTransfer.getData('application/x-reasy-card'));assignCard(Number(slot.dataset.readingDrop),card);}catch{}
    },{signal});
    root.addEventListener('input',event=>{
      if(event.target.matches('[data-reading-search]')){
        filterReadingLibrary();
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
      if(event.target.closest('[data-read="highlight"],[data-reading-mark-menu]'))event.preventDefault();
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
        if(form.matches('[data-full-start]')){
          const config=fullUI.validate(form);
          if(!config)return;
          if(submit)submit.disabled=true;
          enterFullscreen();
          state=await call('readingFullStart',{mode,paper:form.dataset.fullStart,config});
          message='';route('/attempt/'+state.attempt.id);renderState();
        }else if(form.matches('[data-reading-editor]')){
          const test=readEditor();await call('readingSave',{id:test.id||undefined,revision:test.revision,test});await library();
        }else if(form.matches('[data-reading-join]')){
          enterFullscreen();
          state=await call('readingJoin',{roomId:room.id,name:new FormData(form).get('name')});
          if(state.guestToken){guestToken=state.guestToken;sessionStorage.setItem('reasy-reading-guest-'+room.id,JSON.stringify({id:state.attempt.id,token:guestToken}));}
          renderState();
        }else if(form.matches('[data-studio-form]')){
          draft.answers=readAnswers(form,state.test.questions.length);
          if(paper){
            if(confirm('Submit all three passages? Unanswered questions will count as incorrect.'))await paper.change(undefined,true);
            return;
          }
          await flush();
          state=await call('readingSubmit',{...ownBody(),...draft});storePending(null);renderState();
        }else if(form.matches('[data-escape-form]')){
          if(lockSeconds()>0)return;
          window.WhAnswerSound?.unlock();
          const answer=readAnswers(form,state.test.questions.length)[state.index];
          const result=await call('readingAnswer',{...ownBody(),index:state.index,answer,requestId:crypto.randomUUID()});
          if(!visible())return;
          window.WhAnswerSound?.play(result.good);
          message=result.good?'Room unlocked! '+(result.explanation||''):'Incorrect answer.';
          if(result.good)queueMicrotask(()=>{
            if(!visible())return;
            openEscapeDoor();
            root.querySelector('.read-escape-card h2, .escape-chest')?.focus({preventScroll:true});
          });
          state=result;renderState();
        }else if(form.matches('[data-class-gloss]')&&screen==='class-review'){
          await persistClassNotes(classNotesWithGlosses());notice('Vietnamese meanings saved.');
        }else if(form.matches('[data-teacher-note]')){
          await saveTeacherNote(String(new FormData(form).get('note')||''));notice('Note sent.');
        }
      }catch(error){
        const box=form.querySelector('[data-rf-error]');
        if(box)box.textContent=error.message;else notice(error.message,'error');
      }finally{busy=false;if(submit?.isConnected)submit.disabled=false;}
    },{signal});
    root.addEventListener('input',event=>{
      if(classPending&&event.target.matches('[data-class-word-meaning]'))classPending.vi=event.target.value;
      if(event.target.closest('[data-class-form]'))rememberClassAnswers();
    },{signal});
    root.addEventListener('change',event=>{
      if(event.target.closest('[data-class-form]'))rememberClassAnswers();
    },{signal});
    root.addEventListener('click',async event=>{
      const card=event.target.closest('[data-reading-card]');
      if(card&&(screen==='studio'||correctionStudio())){selectedCard={group:card.dataset.readingCardGroup,value:card.dataset.readingCard};refreshCardGroups();return;}
      const slot=event.target.closest('[data-reading-drop]');
      if(slot&&(screen==='studio'||correctionStudio())){assignCard(Number(slot.dataset.readingDrop),selectedCard);return;}
      const jump=event.target.closest('[data-reading-jump]');
      if(jump&&screen==='studio'){jumpToQuestion(Number(jump.dataset.readingJump));return;}
      const control=event.target.closest('[data-read]');
      if(!control||busy)return;
      const action=control.dataset.read,id=control.dataset.id;
      busy=true;
      try{
        if(action==='format'){fullMode=id==='full';filterReadingLibrary();}
        else if(action==='full-setup')fullUI.setup(id);
        else if(action==='full-passage'&&screen==='studio')await paper.change(Number(id));
        else if(action==='full-review'&&paper&&['result','review'].includes(screen)){enterFullscreen();renderReview(Number(id));}
        else if(action==='collection'){libraryCategory=id;for(const tab of root.querySelectorAll('[data-read=collection]')){tab.className=tab.dataset.id===id?'primary':'ghost';}filterReadingLibrary();}
        else if(action==='library'){if(screen==='studio')await flush();if(!user){location.assign('/');return;}await library();}
        else if(action==='escape-paper'&&adventureEscape&&(screen==='escape'||screen==='class-review')){
          root.classList.toggle('escape-light');
          control.textContent=paperLabel();
        }
        else if(action==='open-treasure')revealTreasure(control);
        else if(action==='view-details'&&screen==='result'){enterFullscreen();renderReview();}
        else if(action==='result-summary'&&screen==='review'){renderResult();}
        else if(action==='locate'&&screen==='review'){locateReview(Number(id));}
        else if(action==='review-jump'&&screen==='review'){locateReview(Number(id));}
        else if(action==='close-review-passage'&&screen==='review'){
          root.querySelector('[data-review-explanation]').hidden=true;
          for(const nav of root.querySelectorAll('[data-read="review-jump"]'))nav.removeAttribute('aria-current');
          root.querySelector('[data-review-passage-text]').innerHTML=passageMarks(state.test.passage,state.annotations||[],[]);
          root.querySelectorAll('[data-review-question].active').forEach(answer=>answer.classList.remove('active'));
        }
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
        else if(action==='delete-teacher-note'&&screen==='monitor'){
          await saveTeacherNote('');notice('Teacher note deleted.');
        }
        else if(action==='class-analysis'&&classData){closeMarkMenu();classPending=null;renderClassAnalysis();}
        else if(action==='class-correction'){
          if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          event.preventDefault();
          if(screen==='class-analysis'&&classData?.room.id===id)renderClassCorrection();
          else await showClassRoom(id,true);
        }
        else if(action==='copy-class-review')await copy(classReviewLink(id||room.id));
        else if(action==='class-question'&&screen==='class-analysis'){classIndex=Number(id);renderClassCorrection();jumpClassQuestion(Number(id));}
        else if(action==='class-jump'&&screen==='class-review')jumpClassQuestion(Number(id));
        else if(action==='class-locate'&&screen==='class-review')locateClassQuestion(Number(id));
        else if(action==='class-add-note'&&screen==='class-review')await addClassNote();
        else if(action==='class-save-word'&&screen==='class-review'&&classPending){
          await persistClassNotes([...classNotesWithGlosses(),{...classPending,kind:'word'}],true);
          notice('Word saved to this Live Room.');
        }
        else if(screen==='class-review'&&(action==='class-highlight'||action==='class-undo-highlight'))await toggleClassHighlight(action==='class-undo-highlight');
        else if(action==='class-cancel-note'&&screen==='class-review'){classPending=null;classSelected=null;closeMarkMenu();updateClassMarks();updateClassInstruction();notice('Note cancelled.');}
        else if(action==='class-remove-note'&&screen==='class-review'){if(confirm('Remove this vocabulary note from the room?')){await persistClassNotes(classNotesWithGlosses().filter(note=>note.id!==id));notice('Vocabulary note removed.');}}
        else if(action==='class-export'&&screen==='class-review')await exportClassNotes();
        else if(action==='copy-room')await copy(roomLink(room.id));
        else if(action==='fullscreen'){if(document.fullscreenElement===root||root.classList.contains('read-fullscreen-fallback'))leaveFullscreen();else enterFullscreen();}
        else if(action==='room-start'||action==='room-end'){
          if(action==='room-end'&&!confirm('End this room for everyone?'))return;
          const body={roomId:room.id};
          if(action==='room-start'&&mode==='escape')body.chestMessage=root.querySelector('[data-room-treasure]')?.value.trim()||'';
          if(action==='room-start'&&mode==='studio'){
            const input=root.querySelector('[data-room-minutes]');
            if(!input.reportValidity())return;
            body.minutes=input.valueAsNumber;
          }
          room=(await call(action==='room-start'?'readingRoomStart':'readingRoomEnd',body)).room;
          if(mode==='studio'&&room.status==='finished')await showClassRoom(room.id);else boardRows();
        }else if(action==='room-time'&&screen==='board'&&room.status==='active'){
          const input=root.querySelector('[data-room-minutes]');
          if(!input.reportValidity())return;
          room=(await call('readingRoomTime',{roomId:room.id,minutes:input.valueAsNumber})).room;
          input.value=room.minutes??0;input.dataset.serverMinutes=String(room.minutes??0);
          boardRows();notice('Time limit updated for all students.');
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

    const assignmentParams=user?.role==='student'?new URLSearchParams(location.search):null,assignmentId=assignmentParams?.get('classAssignment'),assignmentContent=assignmentParams?.get('content');
    const launch=roomId?(host?(['correction','analysis'].includes(new URLSearchParams(location.search).get('view'))?showClassRoom(roomId,new URLSearchParams(location.search).get('view')==='correction'):showBoard(roomId)):joinRoom(roomId)):attemptId?resume(attemptId):assignmentId&&assignmentContent&&user?.role==='student'?begin(assignmentContent,assignmentId):historyView?myHistory():new URLSearchParams(location.search).get('view')==='rooms'&&teacher?rooms():library();
    void launch.catch(error=>{if(visible())show(`<section class="panel"><h2>Reading unavailable</h2><p>${esc(error.message)}</p>${backButton()}</section>`);});
  }
  return {mount,unmount:()=>{const cleanup=dispose;dispose=()=>{};cleanup();}};
})();
