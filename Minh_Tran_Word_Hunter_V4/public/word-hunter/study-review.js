'use strict';

// Pure Word Hunter explanation and study card rendering. Game/session state is passed by the caller.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/utils.js'), require('../study-content.js'), require('../data/built-in-study.js'), require('../data/context-option-meanings.js'), require('../data/option-translations.js'), require('../data/example-translations.js'));
  else root.WhWordHunterStudy = factory(root.WhCoreUtils, root.WhStudyContent, root.WhBuiltInStudy, root.WhContextOptionMeanings, root.WhOptionTranslations, root.WhExampleTranslations);
})(typeof window === 'object' ? window : null, (utils, studyContent, builtInStudy, builtInOptionMeanings, translatedOptionMeanings, authoredExampleTranslations) => {
const {esc} = utils;
function optionMeaning(question, option) {
  return (typeof option.vi==='string'&&option.vi.trim())||builtInOptionMeanings[question.context||question.prompt]?.[option.text.toLowerCase()]||(option.correct&&question.type==='synonym'?question.vi:'')||translatedOptionMeanings[option.text.trim().replace(/\s+/g,' ').toLowerCase()]||(/[ăâđêôơưạ-ỹ]/iu.test(option.text)?option.text:'');
}
function paraphraseAnswerMeanings(q) {
  return `<div><h3>Nghĩa các phương án</h3>${q.options.map(o=>`<div class="choice ${o.correct?'correct':'wrong'}"><strong lang="en">${o.correct?'✓ ':'✕ '}${esc(o.text)}</strong><p class="review-meaning" lang="vi">${esc(optionMeaning(q,o)||'Chưa có nghĩa tiếng Việt.')}</p></div>`).join('')}</div>`;
}
function studyExampleList(items,q) {
  const originalVi=studyContent.strings(q?.study?.exampleTranslations);
  return items.some(item=>item.sentence) ? `<ol class="study-examples">${items.map((item,index)=>{
    if(!item.sentence)return '';
    const meaning=item.vi||authoredExampleTranslations[item.sentence]||
      builtInStudy[item.sentence]?.translation||originalVi[index];
    return `<li><span lang="en">${item.term?`<strong>${esc(item.term)}</strong> · `:''}${esc(item.sentence)}</span>
      ${meaning?`<p class="study-example-vi" lang="vi">${esc(meaning)}</p>`:''}</li>`;
  }).join('')}</ol>` : '';
}
function studyCard(q, canLoadExamples=false) {
  const study=studyContent;
  const vocabulary=q.type!=='paraphrase';
  const details=study.details(q);
  const translation=vocabulary?q.vi:q.study?.translation||builtInStudy[q.prompt]?.translation||q.vi;
  const pairs=(title, items)=>items.length?`<div><h3>${title}</h3><ul lang="en">${[...new Set(items)].map(item=>`<li>${esc(item)}</li>`).join('')}</ul></div>`:'';
  const builtIn=builtInStudy[q.context||q.prompt];
  const formatPair=pair=>pair.replace(/\s*↔\s*/g,' = ');
  const synonyms=[...(details?.synonyms||[]).map(word=>details.term+' = '+word),...study.strings(q.study?.synonyms),...study.strings(builtIn?.synonyms)].map(formatPair);
  const antonyms=[...(details?.antonyms||[]).map(word=>details.term+' ↔ '+word),...study.strings(q.study?.antonyms),...study.strings(builtIn?.antonyms)];
  const examples=details?.examples||[];
  const loading=canLoadExamples&&examples.some(item=>!item.sentence);
  return `<section class="study-card" aria-labelledby="studyTitle" lang="vi">
    <h2 id="studyTitle" tabindex="-1">Học từ &amp; giải thích</h2>
    ${vocabulary||translation?`<h3>Nghĩa tiếng Việt</h3>
    <p>${vocabulary?`<strong lang="en">${esc(details.term)}</strong>: `:''}${esc(translation||'Chưa có nghĩa tiếng Việt.')}</p>`:''}
    ${vocabulary?'':paraphraseAnswerMeanings(q)}
    <div class="grid">${pairs('Synonyms · Đồng nghĩa',synonyms)}${pairs('Antonyms · Trái nghĩa',antonyms)}</div>
    ${examples.length?`<div><h3>Ví dụ</h3><div id="studyExamples" aria-live="polite">${studyExampleList(examples,q)}${loading?'<p>Đang bổ sung ví dụ…</p>':examples.some(item=>!item.sentence)?'<p>Chưa có đủ ví dụ.</p>':''}</div></div>`:q.example?`<div><h3>Ví dụ</h3>${studyExampleList([{sentence:q.example}],q)}</div>`:''}
    <button class="primary" data-act="studycontinue">Đã hiểu · Tiếp tục →</button>
  </section>`;
}
  return {optionMeaning, paraphraseAnswerMeanings, studyExampleList, studyCard};
});
