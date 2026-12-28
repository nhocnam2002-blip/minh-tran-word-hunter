'use strict';

// Word Hunter authoring and source editing actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhAuthoringActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, $, addSource, closemodal, esc, generate, importAI, modal, notify, optionEditor, questionEditor, resetDraft, save, setupDialog, teacher, workspace}) {
  async function modeAction({id}) {
    state.mode=id;teacher();return;
  }

  async function setupAction({}) {
    setupDialog();return;
  }

  async function importaiAction({}) {
    importAI();return;
  }

  async function newAction({}) {
    resetDraft();return;
  }

  async function generateAction({}) {
    await generate();return;
  }

  async function extractAction({id}) {
    await generate(id);return;
  }

  async function markAction({}) {
    {const el=$('#readingText'),s=el.value.slice(el.selectionStart,el.selectionEnd).trim();if(!s)return notify('Select words in the passage first.');if(!state.marks.includes(s))state.marks.push(s);teacher();return;}
  }

  async function unmarkAction({id}) {
    state.marks=state.marks.filter(m=>m!==id);teacher();return;
  }

  async function manualAction({scope}) {
    questionEditor(scope,-1);return;
  }

  async function editqAction({scope, id}) {
    questionEditor(scope,+id);return;
  }

  async function delqAction({scope, id}) {
    {const arr=scope==='bank'?workspace.data.bank:state.draft;arr.splice(+id,1);if(scope==='bank')save();teacher();return;}
  }

  async function addoptionAction({}) {
    $('#qoptions').insertAdjacentHTML('beforeend',optionEditor());return;
  }

  async function removeoptionAction({b}) {
    b.closest('.optedit').remove();return;
  }

  async function closemodalAction({}) {
    closemodal();return;
  }

  async function selectallAction({a}) {
    state.draft.forEach(q=>q.include=a==='selectall');teacher();return;
  }

  async function addsourceAction({}) {
    addSource($('#sourceName').value,$('#sourceText').value,$('#sourceTopic').value,$('#sourceLevel').value);teacher();return;
  }

  async function editsourceAction({id}) {
    {const s=workspace.data.sources.find(x=>x.id===id);modal({title:'Edit source',body:`<label class="field"><span>Title</span><input id="editSourceName" value="${esc(s.name)}"></label><label class="field"><span>Topic</span><input id="editSourceTopic" value="${esc(s.topic)}"></label><label class="field"><span>Level</span><input id="editSourceLevel" value="${esc(s.level)}"></label><textarea id="editSourceText" rows="12">${esc(s.text)}</textarea><button class="primary" id="saveSource">Save</button>`});$('#saveSource').onclick=()=>{s.name=$('#editSourceName').value;s.topic=$('#editSourceTopic').value;s.level=$('#editSourceLevel').value;s.text=$('#editSourceText').value;save();closemodal();teacher()};return;}
  }

  async function delsourceAction({id}) {
    if(confirm('Delete this source? Existing questions remain.')){workspace.data.sources=workspace.data.sources.filter(x=>x.id!==id);save();teacher()}return;
  }
  return Object.freeze({
    'mode': modeAction,
    'setup': setupAction,
    'importai': importaiAction,
    'new': newAction,
    'generate': generateAction,
    'extract': extractAction,
    'mark': markAction,
    'unmark': unmarkAction,
    'manual': manualAction,
    'editq': editqAction,
    'delq': delqAction,
    'addoption': addoptionAction,
    'removeoption': removeoptionAction,
    'closemodal': closemodalAction,
    'selectall': selectallAction,
    'deselect': selectallAction,
    'addsource': addsourceAction,
    'editsource': editsourceAction,
    'delsource': delsourceAction
  });
}
return {create};
});
