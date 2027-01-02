'use strict';

window.WhKnowledgeLibrary = (() => {
  let books = null;
  let book = null;
  let originalBook, edition;
  let latestSelection = 0;
  let chapterId = '';
  let lessonId = '';
  let query = '';
  const contentCache = new Map();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const specialtyCovers = new Map([
    ['paraphrase-lexical-trap-bank', '/knowledge-covers/lexical-trap.webp'],
    ['ielts-reading-paraphrasing', '/knowledge-covers/paraphrasing-handbook.webp'],
  ]);

  function bookCover(item) {
    const volume = /^boost-cam(\d+)$/.exec(item.id)?.[1];
    const passage = volume && window.WhReadingCovers?.getOrange({book:volume,test:1,passage:1});
    const src = passage?.src || specialtyCovers.get(item.id) || '/word-hunter-covers/language.webp';
    const crop = passage ? ` style="width:${passage.cols*100}%;height:${passage.rows*100}%;left:-${passage.col*100}%;top:-${passage.row*100}%"` : '';
    return `<div class="read-cover knowledge-book-cover" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"${crop}></div>`;
  }

  async function readJson(path) {
    const response = await fetch(path, {cache:'force-cache'});
    if (!response.ok) throw new Error('Không tải được nội dung. Bạn thử lại nhé.');
    return response.json();
  }

  async function load() {
    if (!books) ({ books } = await readJson('/knowledge-books.json?v=orange-2'));
    return books;
  }

  async function openBook(id,api,user) {
    const selected = books?.find(item => item.id === id);
    if (!selected) return;
    const selection = ++latestSelection;
    const version=selected.file==='ielts-reading-paraphrasing.json'?'2':'6';
    let content = contentCache.get(selected.file);
    if(!content){
      content=await readJson('/'+selected.file+'?v='+version);
      if(!Array.isArray(content.chapters))throw Error('Không tải được nội dung sách. Bạn thử lại nhé.');
      contentCache.set(selected.file,content);
    }
    const edits=await window.WhKnowledgeEditor?.load(id,api,user);
    if (selection !== latestSelection) return;
    edition=edits;
    originalBook = selected.id.startsWith('boost-cam') ? {...content,title:selected.title} : content;
    applyEdits();
    chapterId = book.chapters[0]?.id || '';
    lessonId = book.chapters[0]?.lessons[0]?.id || '';
    query = '';
  }

  function applyEdits(){
    book={...originalBook,chapters:originalBook.chapters.map(chapter=>({...chapter,
      lessons:chapter.lessons.map(lesson=>{
        const saved=edition?.get(lesson.id);
        return saved?{...lesson,title:saved.title,description:saved.description,custom:saved}:lesson;
      })
    }))};
  }

  function edit(refresh){
    if(!edition?.admin||!originalBook)return;
    const source=originalBook.chapters.find(c=>c.id===chapterId)?.lessons.find(l=>l.id===lessonId);
    if(!source)return;
    const previous=edition;
    const description=source.kind==='vocabulary'&&/^Trang PDF\b/i.test(source.description)?'':source.description||'';
    edition.edit(source.id,{title:source.title,description,html:lessonBody(source)},()=>{
      if(edition!==previous)return;
      applyEdits();
      query='';
      refresh();
    });
  }

  function closeBook() {
    latestSelection++;
    originalBook=edition=book=null;
    chapterId = lessonId = query = '';
  }

  function setChapter(id) {
    const chapter = book?.chapters.find(item => item.id === id);
    if (!chapter) return;
    chapterId = chapter.id;
    lessonId = chapter.lessons[0]?.id || '';
  }

  function setLesson(id) {
    if (book?.chapters.some(chapter => chapter.lessons.some(lesson => lesson.id === id))) lessonId = id;
  }

  function setQuery(value) {
    query = String(value || '').trim().toLowerCase();
  }

  function lessonText(lesson) {
    if(lesson.custom)return [lesson.title,lesson.description,lesson.custom.text].join(' ').toLowerCase();
    return `${lesson.title} ${lesson.description||''} ${(lesson.notes||[]).join(' ')} ${lesson.items.map(item => Object.values(item).map(value => typeof value === 'object' ? JSON.stringify(value) : value).join(' ')).join(' ')}`.toLowerCase();
  }

  function filteredChapters() {
    if (!query) return book.chapters;
    return book.chapters.map(chapter => ({
      ...chapter,
      lessons: chapter.lessons.filter(lesson => window.WhCoreUtils.matchesCatalog(`${chapter.title} ${lessonText(lesson)}`,query)),
    })).filter(chapter => chapter.lessons.length);
  }

  function itemTable(lesson) {
    const headings = lesson.kind === 'vocabulary'
      ? ['Từ / cụm từ', 'Nghĩa hoặc từ tương đương', 'Từ đối lập']
      : lesson.kind === 'synonyms'
      ? ['Expression A', 'Expression B (≈ context)', 'Nghĩa tiếng Việt']
      : lesson.kind === 'traps' ? ['Cặp từ dễ nhầm', 'Vì sao không tương đương']
        : ['Expression', 'Antonym / contrast', 'Tiếng Việt'];
    const cells = item => lesson.kind === 'vocabulary'
      ? [item.expression, item.definition, item.contrast || '—']
      : lesson.kind === 'synonyms'
      ? [item.expression, item.paraphrase, item.vietnamese]
      : lesson.kind === 'traps' ? [item.expression, item.warning]
        : [item.expression, item.contrast, item.vietnamese];
    return `<div class="knowledge-table-wrap"><table class="knowledge-table"><thead><tr>${headings.map(title => `<th>${title}</th>`).join('')}</tr></thead><tbody>${lesson.items.map(item => `<tr>${cells(item).map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function lessonBody(lesson) {
    if(lesson.custom)return lesson.custom.html;
    if (['synonyms', 'traps', 'contrasts', 'vocabulary'].includes(lesson.kind)) return itemTable(lesson);
    if (lesson.kind === 'handbook-pairs') return lesson.notes.map(note => `<section class="knowledge-note"><p>${esc(note)}</p></section>`).join('') +
      `<div class="knowledge-table-wrap"><table class="knowledge-table"><thead><tr><th>#</th><th>Passage-style wording</th><th>Question-style wording</th></tr></thead><tbody>${lesson.items.map(item =>
        `<tr><td>${esc(item.id)}</td><td>${emphasize(item.source, item.sourceBold)}</td><td>${emphasize(item.rewrite, item.rewriteBold)}</td></tr>`).join('')}</tbody></table></div>`;
    if (lesson.kind === 'structure') return lesson.items.map(item => `<section class="knowledge-example"><div><small>Source sentence</small><p>${esc(item.source)}</p></div><div><small>Reworded sentence</small><p>${esc(item.rewrite)}</p></div><aside><strong>Trap check</strong><p>${esc(item.trap)}</p></aside></section>`).join('');
    if (lesson.kind === 'listening') return lesson.items.map(item => `<section class="knowledge-example listening-example"><div><small>Audio-style utterance</small><p>${esc(item.utterance)}</p></div><div><small>Relevant answer</small><p>${esc(item.answer)}</p></div><aside><strong>Why</strong><p>${esc(item.why)}</p></aside></section>`).join('');
    if (lesson.kind === 'notes') return lesson.items.map(item => `<section class="knowledge-note"><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></section>`).join('');
    if (lesson.kind === 'drills') return `<div class="knowledge-drills">${lesson.items.map(item => {
      return `<details class="knowledge-drill"><summary>${String(item.id).padStart(2, '0')} · Decide TRUE, FALSE, or NOT GIVEN</summary><p><strong>Source:</strong> ${esc(item.source)}</p><p><strong>Claim:</strong> ${esc(item.claim)}</p><div class="knowledge-answer"><strong>Answer: ${esc(item.answer?.key || '')}</strong><p>${esc(item.answer?.reason || '')}</p></div></details>`;
    }).join('')}</div>`;
    return '<p>This lesson is not available.</p>';
  }

  function emphasize(text, ranges = []) {
    let end = 0;
    let html = '';
    for (const [start, length] of ranges) {
      html += esc(text.slice(end, start)) + `<strong>${esc(text.slice(start, start + length))}</strong>`;
      end = start + length;
    }
    return html + esc(text.slice(end));
  }

  function render(admin=false) {
    if (!books) return '<section class="panel"><p>Đang tải thư viện…</p></section>';
    if (!book) return `<section class="knowledge-library"><div class="grid read-illustrated-grid knowledge-book-grid">
      ${books.map(item => `<article class="panel library-card read-illustrated-test">
        ${bookCover(item)}
        <div class="read-illustrated-content">
          <div class="read-card-badges"><span class="tag">${esc(item.level)}</span></div>
          <h2>${esc(item.title.replace(/^Boost Your Vocabulary\s*·\s*/i, ''))}</h2>
          <p>${esc(item.description)}</p>
          <div class="read-actions"><button class="primary" data-act="knowledge-book" data-id="${esc(item.id)}">Open</button></div>
        </div></article>`).join('') || '<p class="empty">Chưa có bộ sách.</p>'}
    </div></section>`;
    const chapters = filteredChapters();
    let activeChapter = chapters.find(chapter => chapter.id === chapterId) || chapters[0];
    if (activeChapter && activeChapter.id !== chapterId) {
      chapterId = activeChapter.id;
      lessonId = activeChapter.lessons[0]?.id || '';
    }
    const activeLesson = activeChapter?.lessons.find(lesson => lesson.id === lessonId) || activeChapter?.lessons[0];
    if (activeLesson) lessonId = activeLesson.id;
    const totalLessons = book.chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
    return `<section class="knowledge-library">
      <button class="ghost" data-act="knowledge-books">← Tất cả bộ sách</button>
      <header class="knowledge-hero"><div><span class="eyebrow">Knowledge Library · Lý thuyết</span><h2>${esc(book.title.replace(/^Boost Your Vocabulary\s*·\s*/i, ''))}</h2>${book.overview?`<p>${esc(book.overview)}</p>`:''}<div class="knowledge-stats"><span>${book.chapters.length} phần</span><span>${totalLessons} bài học nhỏ</span>${book.level?`<span>${esc(book.level)} learners</span>`:''}</div></div></header>
      ${book.sourceNote?`<div class="knowledge-notice"><strong>Ghi chú nguồn:</strong> ${esc(book.sourceNote)}</div>`:''}
      <div class="knowledge-toolbar"><label class="field"><span>Tìm trong thư viện</span><input id="knowledgeSearch" value="${esc(query)}" placeholder="Tìm chương, từ vựng hoặc chủ điểm"></label><button class="primary" data-act="knowledge-search">Tìm</button><button class="ghost" data-act="knowledge-clear-search">Xóa tìm kiếm</button></div>
      <div class="knowledge-layout">
        <aside class="knowledge-outline" aria-label="Chương và bài học">${chapters.map(chapter => `<section class="knowledge-chapter ${chapter.id === activeChapter?.id ? 'selected' : ''}"><button class="knowledge-chapter-button" data-act="knowledge-chapter" data-id="${chapter.id}">${esc(chapter.title)}<small>${chapter.lessons.length} bài</small></button>${chapter.id === activeChapter?.id ? `<div class="knowledge-lessons">${chapter.lessons.map(lesson => `<button class="knowledge-lesson ${lesson.id === activeLesson?.id ? 'active' : ''}" data-act="knowledge-lesson" data-id="${lesson.id}">${esc(lesson.title)}</button>`).join('')}</div>` : ''}</section>`).join('') || '<p class="empty">Không tìm thấy nội dung phù hợp.</p>'}</aside>
        <article class="knowledge-content">${edition?.unavailable?window.WhKnowledgeEditor.unavailable:''}${activeLesson ? `<div class="knowledge-content-head"><div><span class="tag">${esc(activeChapter.title)}</span><h2>${esc(activeLesson.title)}</h2>${activeChapter.description ? `<p>${esc(activeChapter.description)}</p>` : ''}${activeLesson.description && !(activeLesson.kind === 'vocabulary' && /^Trang PDF\b/i.test(activeLesson.description)) ? `<p>${esc(activeLesson.description)}</p>` : ''}</div><div class="ke-library-tools"><span class="knowledge-count">${activeLesson.custom?.count||activeLesson.items.length} mục</span>${admin&&edition?.admin?'<button class="ghost tiny" data-act="knowledge-edit">✎ Chỉnh sửa lý thuyết</button>':''}</div></div>${lessonBody(activeLesson)}` : '<div class="empty">Chọn một bài học để bắt đầu.</div>'}</article>
      </div>
      ${book.guide?.length?`<details class="knowledge-guide"><summary>Cách học hiệu quả</summary><div class="knowledge-guide-grid">${book.guide.map((item, index) => `<article><span>${index + 1}</span><div><strong>${esc(item.title)}</strong><p>${esc(item.text)}</p></div></article>`).join('')}</div></details>`:''}
    </section>`;
  }

  return { load, render, edit, openBook, closeBook, setChapter, setLesson, setQuery };
})();
