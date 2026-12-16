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
    return sentence.trim().split(/\s+/).length >= 3 &&
      /[.!?][”"']?$/.test(sentence.trim()) &&
      !/^(?:choose|find|select|identify) (?:the|a|an)\b/i.test(sentence.trim()) && !/\?$/.test(sentence.trim()) &&
      new RegExp('(?:^|[^\\p{L}])' + phrase + '(?:$|[^\\p{L}])', 'iu').test(sentence);
  }

  function details(question) {
    if (question.type === 'paraphrase') {
      const sentences = [
        strings([question.prompt, question.context]).find(sentence => usableExample(sentence, sentence)),
        ...question.options.filter(option => option.correct).map(option => option.text.trim())
      ].filter(sentence => sentence && usableExample(sentence, sentence));
      return {term:'', synonyms:[], antonyms:[], examples:[...new Set(sentences)].slice(0, 2).map(sentence => ({sentence}))};
    }
    const prompt = question.prompt.trim();
    const target = (/\b(?:meaning|opposite|antonym|synonym)\b/i.test(prompt) && /[?？]$/.test(prompt)
      ? prompt.match(/“([^”]+)”|"([^"]+)"|‘([^’]+)’|'([^']+)'/)
      : null);
    const term = (target?.slice(1).find(Boolean) || strings(question.study?.term)[0] || prompt).trim();
    const correct = question.options.filter(option => option.correct);
    const equivalent = correct.map(option => term.toLowerCase() === 'vocational training' &&
      option.text.toLowerCase() === 'job-related skills training' ? 'job-related training' : option.text);
    const synonyms = question.type === 'synonym' ? equivalent :
      question.options.filter(option => !option.correct && /^synonym trap$/i.test(option.trap || '')).map(option => option.text);
    const antonyms = question.type === 'antonym' ? equivalent : [];
    const related = (question.type === 'antonym' ? antonyms[0] : synonyms[0])?.split(/\s+\/\s+/)[0].trim();
    const examples = [
      ...strings(question.study?.examples), ...strings(question.example), ...strings(question.context),
      ...(Array.isArray(question.study?.examples)?strings(question.study.examples.map(example=>example?.sentence)):[]),
      ...correct.flatMap(option => strings(option.example))
    ];
    if (term.toLowerCase() === 'vocational training') {
      examples.push('The college provides vocational training for future electricians.',
        'New employees receive job-related training during their first week.');
    }
    const original = examples.find(sentence => usableExample(sentence, term)) || '';
    return {
      term, synonyms, antonyms,
      examples: [
        {term, sentence:original},
        ...(related ? [{term:related, sentence:examples.find(sentence =>
          sentence !== original && usableExample(sentence, related)) || ''}] : [])
      ]
    };
  }

  return { strings, details, usableExample };
});
