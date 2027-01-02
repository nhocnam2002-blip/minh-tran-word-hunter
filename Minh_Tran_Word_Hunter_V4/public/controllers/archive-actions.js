'use strict';

// Student history, starred vocabulary and knowledge library actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhArchiveActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, $, api, authSession, changeStudentStar, loadStudentStars, showStudentHistory, student, teacher}) {
  async function studenthistoryAction({}) {
    {state.studentPage='history';history.replaceState({},'','/history');await showStudentHistory();return;}
  }

  async function morehistoryAction({}) {
    await showStudentHistory(true);return;
  }

  async function studentstarsAction({}) {
    {state.studentPage='starred';history.replaceState({},'','/starred-questions');student();await loadStudentStars();if(state.studentPage==='starred'&&authSession.user?.role==='student')student();return;}
  }

  async function starmodeAction({id}) {
    if(Object.hasOwn(window.WhVocabulary.modes,id)){state.starMode=id;student();}return;
  }

  async function unstarvocabAction({b, id}) {
    {b.disabled=true;try{await window.WhVocabulary.remove(id);}finally{if(state.studentPage==='starred'&&authSession.user?.role==='student')student();}return;}
  }

  async function unstarstudentAction({id, b}) {
    {const item=state.studentStars.find(item=>item.key===id);if(item){for(const el of document.querySelectorAll('[data-star-key]')){if(el.open)state.starredExpanded.add(el.dataset.starKey);else state.starredExpanded.delete(el.dataset.starKey);}b.disabled=true;try{await changeStudentStar(item,item.question,true);}finally{if(state.studentPage==='starred'&&authSession.user?.role==='student')student();}}return;}
  }

  async function knowledgeBookAction({id}) {
    await window.WhKnowledgeLibrary.openBook(id,api,authSession.user);if(authSession.user?.role==='student')student();else teacher();return;
  }

  async function knowledgeBooksAction({}) {
    window.WhKnowledgeLibrary.closeBook();if(authSession.user?.role==='student')student();else teacher();return;
  }

  async function knowledgeChapterAction({id}) {
    window.WhKnowledgeLibrary.setChapter(id);if(authSession.user?.role==='student')student();else teacher();return;
  }

  async function knowledgeLessonAction({id}) {
    window.WhKnowledgeLibrary.setLesson(id);if(authSession.user?.role==='student')student();else teacher();return;
  }

  async function knowledgeSearchAction({}) {
    window.WhKnowledgeLibrary.setQuery($('#knowledgeSearch')?.value||'');if(authSession.user?.role==='student')student();else teacher();return;
  }

  async function knowledgeClearSearchAction({}) {
    window.WhKnowledgeLibrary.setQuery('');if(authSession.user?.role==='student')student();else teacher();return;
  }
  return Object.freeze({
    'studenthistory': studenthistoryAction,
    'morehistory': morehistoryAction,
    'studentstars': studentstarsAction,
    'starmode': starmodeAction,
    'unstarvocab': unstarvocabAction,
    'unstarstudent': unstarstudentAction,
    'knowledge-edit': ()=>{
      if(authSession.user?.role==='admin')window.WhKnowledgeLibrary.edit(()=>{
        if(authSession.user?.role==='admin'&&document.querySelector('.knowledge-content'))teacher();
      });
    },
    'knowledge-book': knowledgeBookAction,
    'knowledge-books': knowledgeBooksAction,
    'knowledge-chapter': knowledgeChapterAction,
    'knowledge-lesson': knowledgeLessonAction,
    'knowledge-search': knowledgeSearchAction,
    'knowledge-clear-search': knowledgeClearSearchAction
  });
}
return {create};
});
