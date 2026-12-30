const globals = require('globals');
module.exports = [
  {ignores:['public/vendor/**']},
  {files:['**/*.{js,cjs,mjs}','reasy-adventure/*.js.txt'],
    languageOptions:{globals:globals.node},rules:{'no-undef':'error'}},
  {files:['public/**/*.{js,mjs}','reasy-adventure/*.js.txt'],
    languageOptions:{globals:{...Object.fromEntries(Object.keys(globals.node).map(k=>[k,'off'])),
      ...globals.browser, module:'readonly',require:'readonly'}}},
  {files:['public/controllers/catalog-actions.js'],languageOptions:{globals:{QRCode:'readonly'}}},
  {files:['worker.js','functions/**/*.js'],languageOptions:{globals:globals.serviceworker}},
  {files:['tests/**/*.{js,cjs,mjs}'],languageOptions:{globals:globals.browser}},
  // Globals provided by the page inside Playwright evaluate callbacks.
  {files:['tests/celebrations-browser.cjs'],languageOptions:{globals:{api:'readonly',syncStudentExp:'readonly'}}},
  {files:['tests/learning-fixes-browser.cjs'],languageOptions:{globals:{WhCoreUtils:'readonly',WhReading:'readonly',WhReadingVoice:'readonly',WhStarredReview:'readonly',ratings:'readonly'}}},
  {files:['tests/map-preview-test.cjs'],languageOptions:{globals:{actions:'readonly',flag:'readonly',mountAdventureMap:'readonly',opts:'readonly',role:'readonly'}}},
  {files:['tests/reading-correction-browser.cjs'],languageOptions:{globals:{WhReading:'readonly',WhVocabulary:'readonly',copied:'readonly',dismissed:'readonly',savedWord:'readonly',submitted:'readonly'}}},
  {files:['tests/world-browser.cjs'],languageOptions:{globals:{entered:'readonly',handle:'readonly'}}},
];
