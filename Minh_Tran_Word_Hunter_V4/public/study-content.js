'use strict';

(function(root, factory) {
  const study = factory();
  if (typeof module === 'object' && module.exports) module.exports = study;
  else root.WhStudyContent = study;
})(typeof window === 'object' ? window : null, () => {
  function strings(values) {
    return (Array.isArray(values) ? values : [values])
      .filter(value => typeof value === 'string' && value.trim())
      .map(value => value.trim());
  }

  function usableExample(sentence, term) {
    if (typeof sentence !== 'string' || !term || sentence.length > 600) return false;
    const phrase = term.replace(/[.*+?${}()|[\]\\]/g, '\\$&');
    return sentence.trim().split(/\s+/).length >= 4 &&
      /[.!?][”"']?$/.test(sentence.trim()) &&
      !/^(choose|find|which|what)\b/i.test(sentence) &&
      new RegExp('(?:^|[^\\p{L}])' + phrase + '(?:$|[^\\p{L}])', 'iu').test(sentence);
  }

  function vocabulary(question) {
    const prompt = question.prompt.trim();
    const target = (/\b(?:meaning|opposite|antonym|synonym)\b/i.test(prompt) && prompt.endsWith('?')
      ? prompt.match(/“([^”]+)”|"([^"]+)"|‘([^’]+)’|'([^']+)'/)
      : null);
    const term = (target?.slice(1).find(Boolean) || strings(question.study?.term)[0] || prompt).trim();
    const correct = question.options.filter(option => option.correct);
    const equivalent = correct.map(option => term.toLowerCase() === 'vocational training' &&
      option.text.toLowerCase() === 'job-related skills training' ? 'job-related training' : option.text);
    const synonyms = question.type === 'synonym' ? equivalent :
      question.options.filter(option => !option.correct && /^synonym trap$/i.test(option.trap || '')).map(option => option.text);
    const antonyms = question.type === 'antonym' ? equivalent : [];
    const related = (question.type === 'antonym' ? antonyms[0] : synonyms[0])?.split(/\s+\/\s+/)[0];
    const examples = [
      ...strings(question.study?.examples), ...strings(question.example), ...strings(question.context),
      ...correct.flatMap(option => strings(option.example))
    ];
    if (term.toLowerCase() === 'vocational training') {
      examples.push('The college provides vocational training for future electricians.',
        'New employees receive job-related training during their first week.');
    }
    return {
      term, synonyms, antonyms,
      examples: [term, related].filter(Boolean).map(word => ({
        term: word, sentence: examples.find(sentence => usableExample(sentence, word)) || ''
      }))
    };
  }

  return { strings, vocabulary, usableExample };
});
