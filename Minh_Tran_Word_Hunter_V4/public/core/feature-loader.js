'use strict';

// Fixed, same-origin feature manifests. Keep dependencies ordered and the
// corresponding asset versions in sync when shipping a module update.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhFeatureLoader = factory();
})(typeof window === 'object' ? window : null, () => {
  const manifest = Object.freeze({
    reading: Object.freeze([
      ['/reading-voice.js?v=3','WhReadingVoice'],
      ['/reading-notes-export.js?v=correction-4','WhReadingNotesExport'],
      ['/reading-reasoning.js?v=2','WhReadingReasoning'],
      ['/reading-plan.js?v=full-1','WhReadingPlan'],
      ['/reading-full.js?v=full-1','WhReadingFull'],
      ['/reading.js?v=full-1','WhReading']
    ].map(Object.freeze)),
    scanning: Object.freeze([
      ['/scanning-match.js?v=1','WhScanningMatch'],
      ['/scanning-zone.js?v=edition-ranges-1','WhScanningZone']
    ].map(Object.freeze)),
    decision: Object.freeze([Object.freeze(['/decision.js?v=live-remove-1','WhDecision'])]),
    battlefield: Object.freeze([Object.freeze(['/battlefield.js?v=live-remove-1','WhBattlefield'])]),
    decoder: Object.freeze([
      ['/word-lesson.js?v=word-plus-1','WhWordLesson'],
      ['/word-evidence.js?v=undercover-1','WhWordEvidence'],
      ['/word-family-lesson.js?v=word-plus-1','WhFamilyLesson'],
      ['/word-vault.js?v=undercover-1','WhWordVault'],
      ['/confused-lesson.js?v=escape-1','WhConfusedLesson'],
      ['/word-escape.js?v=undercover-1','WhWordEscape'],
      ['/word-family.js?v=phrase-1','WhWordHub'],
      ['/phrase-lesson.js?v=1','WhPhraseLesson'],
      ['/phrase.js?v=1','WhPhrase'],
      ['/decoder-rooms.js?v=phrase-1','WhDecoderRooms']
    ].map(Object.freeze))
  });

  function create({document, globals}) {
    const pending = new Map();
    function loadScript([src, key]) {
      if (globals[key]) return Promise.resolve(globals[key]);
      if (pending.has(src)) return pending.get(src);
      let script;
      // Assign the cache before a load can resolve or reject.
      const task = Promise.resolve().then(() => new Promise((resolve, reject) => {
        script = document.createElement('script');
        script.src = src;
        script.async = false;
        script.onload = () => globals[key] ? resolve(globals[key]) : reject(Error('Missing feature export: '+key));
        script.onerror = () => reject(Error('Could not load '+src.split('?')[0]));
        document.head.appendChild(script);
      })).catch(error => {
        pending.delete(src);
        script?.remove();
        throw error;
      });
      pending.set(src, task);
      return task;
    }
    async function load(name) {
      if (!Object.hasOwn(manifest, name)) throw Error('Unknown feature: '+name);
      let feature;
      for (const asset of manifest[name]) feature = await loadScript(asset);
      if (typeof feature.mount !== 'function' || typeof feature.unmount !== 'function') {
        throw Error('Invalid feature interface: '+name);
      }
      return feature;
    }
    return {load};
  }
  return {create, manifest};
});
