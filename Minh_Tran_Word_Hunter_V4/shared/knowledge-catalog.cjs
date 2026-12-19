'use strict';

const manifest = require('../public/knowledge-books.json');
const books = {
  'paraphrase-lexical-trap-bank': require('../public/knowledge-library.json'),
  'ielts-reading-paraphrasing': require('../public/ielts-reading-paraphrasing.json'),
  'boost-cam10': require('../public/cam10.json'),
  'boost-cam11': require('../public/cam11.json'),
  'boost-cam12': require('../public/cam12.json'),
  'boost-cam13': require('../public/cam13.json'),
  'boost-cam14': require('../public/cam14.json'),
  'boost-cam15': require('../public/cam15.json'),
  'boost-cam16': require('../public/cam16.json'),
  'boost-cam17': require('../public/cam17.json'),
  'boost-cam18': require('../public/cam18.json'),
  'boost-cam19': require('../public/cam19.json'),
  'boost-cam20': require('../public/cam20.json'),
};

function questionSpec(lesson, item) {
  switch (lesson.kind) {
    case 'vocabulary': return ['synonym', item.expression, 'Choose the closest meaning in this reading passage.', item.definition, item.definition];
    case 'synonyms': return ['synonym', item.expression, 'Choose the closest equivalent from this lesson.', item.paraphrase, item.vietnamese];
    case 'contrasts': return ['antonym', item.expression, 'Choose the contrast as taught in this lesson.', item.contrast, item.vietnamese];
    case 'traps': return ['paraphrase', item.expression, 'Why are these expressions not interchangeable?', item.warning, item.warning];
    case 'handbook-pairs': return ['paraphrase', item.source, 'Choose the wording supported by the source.', item.rewrite, lesson.notes[0]];
    case 'structure': return ['paraphrase', item.source, 'Choose the rewrite that keeps the same meaning.', item.rewrite, item.trap];
    case 'listening': return ['paraphrase', 'Which answer should you record?', item.utterance, item.answer, item.why];
    case 'drills': {
      const keys = { T: 'True', F: 'False', NG: 'Not given', TRUE: 'True', FALSE: 'False', 'NOT GIVEN': 'Not given' };
      return ['paraphrase', item.claim, item.source, keys[String(item.answer.key).toUpperCase()], item.answer.reason];
    }
    case 'notes': return ['paraphrase', item.title, 'Choose the guidance given in this section of the book.', item.text, item.text];
    default: throw new Error('Unsupported lesson kind: ' + lesson.kind);
  }
}

function createCatalog() {
  const catalog = { version: 'knowledge-books-v5', sources: [], bank: [], games: [] };
  for (const entry of manifest.books) {
    const book = books[entry.id];
    if (!book) throw new Error('Missing book content: ' + entry.id);
    const lessons = book.chapters.flatMap(chapter => chapter.lessons.map(lesson => ({
      chapter, lesson, specs: lesson.items.map(item => questionSpec(lesson, item)),
    })));
    for (const { chapter, lesson, specs } of lessons) {
      const id = 'kl-' + entry.id + '-' + lesson.id;
      const source = entry.title + ' / ' + lesson.title;
      const pool = lesson.kind === 'handbook-pairs' ? specs : lessons.filter(row => row.lesson.kind === lesson.kind).flatMap(row => row.specs);
      const vocabulary = lesson.kind === 'vocabulary';
      const quizSpecs = vocabulary ? specs.filter(spec => spec[3].length <= 180).slice(0, 15) : specs;
      const questions = quizSpecs.map(([type, prompt, context, answer, explanation], index) => {
        if (!answer) throw new Error('Missing answer: ' + id + '/' + index);
        const distractors = lesson.kind === 'drills'
          ? ['True', 'False', 'Not given']
          : pool.slice(index + 1).concat(pool.slice(0, index + 1)).map(spec => spec[3]);
        const distinct = new Set(specs.map(spec => spec[3].trim().toLowerCase()));
        const choices = [...new Map(distractors.filter(Boolean).map(text => [text.trim().toLowerCase(), text.trim()])).values()]
          .filter(text => text.toLowerCase() !== answer.trim().toLowerCase() &&
            (lesson.kind !== 'notes' || !distinct.has(text.toLowerCase()))).slice(0, 3);
        if (lesson.kind === 'notes') {
          choices.splice(0, choices.length,'Treat any similar-looking pair as interchangeable without checking context.',
            'Record a pair as verified before checking its source.');
        }
        const qid = id + '-q' + (index + 1);
        const options = [answer, ...choices].map((text, position) => ({
          id: qid + '-a' + position, text, correct: position === 0,
        }));
        return {
          id: qid, type, prompt, context, options, explanation,
          vi: ['synonyms', 'contrasts'].includes(lesson.kind) ? explanation : '',
          source, sourceId: id, generated: false,
        };
      });
      const prefix = { synonyms: 'Synonyms', contrasts: 'Antonyms' }[lesson.kind];
      const title = lesson.kind === 'handbook-pairs' ? 'Paraphrasing · ' + lesson.title : vocabulary ? entry.title + ' · ' + chapter.title + ' · ' + lesson.title
        : prefix ? prefix + ' · ' + lesson.title : lesson.title;
      catalog.sources.push({
        id, name: source, level: 'B2', topic: chapter.title, builtIn: true,
        text: lesson.items.map(item => Object.values(item).map(value => typeof value === 'object'
          ? Object.values(value).join(' · ') : String(value)).join(' · ')).join('\n'),
      });
      catalog.bank.push(...questions);
      catalog.games.push({
        id, title, topic: chapter.title, folder: 'Knowledge Library / ' + entry.title,
        type: questions[0].type, count: questions.length, questions, level: 'B2',
        difficulty: 'Medium', attempts: 4, points: 100, scoring: true, hints: true,
        mascot: true, vietnamese: true, studentChoice: false, multiple: false,
        published: ['boost-cam18','boost-cam19','boost-cam20'].includes(entry.id),
        studentLibrary: ['boost-cam18','boost-cam19','boost-cam20'].includes(entry.id),
        ...(['boost-cam18','boost-cam19','boost-cam20'].includes(entry.id)?{adminOwned:true}:{}),knowledgeLessonId: id,
      });
    }
  }
  return catalog;
}

const catalog = createCatalog();
Object.defineProperty(catalog, 'gamesById', { value: new Map(catalog.games.map(game => [game.id, game])) });
Object.defineProperty(catalog, 'sourcesById', { value: new Map(catalog.sources.map(source => [source.id, source])) });
Object.defineProperty(catalog, 'questionsById', { value: new Map(catalog.bank.map(question => [question.id, question])) });
module.exports = catalog;
