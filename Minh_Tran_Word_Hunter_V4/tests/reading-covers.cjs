'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'public/reading-covers.js'), 'utf8'), context);
const covers = context.window.WhReadingCovers;
test('every VOL 5, 6, 8 and 9 passage has its own valid cover and existing covers remain available', () => {
 const slots = new Set();
 for (const [vol, tests] of [[5,10],[6,6],[8,12],[9,9]]) {
  for(let t=1;t<=tests;t++) for(let p=1;p<=3;p++) {
   const id=`vol${vol}-t${t}-p${p}`;
   const cover=covers.get({id});
   assert.ok(cover, id);
   assert.ok(cover.col>=0&&cover.col<cover.cols&&cover.row>=0&&cover.row<cover.rows, id);
   if(vol===9) {
    assert.equal(cover.src,`/reading-covers/atlas-vol09-${Math.ceil(t/3)}.webp`);
    assert.equal(cover.row,(t-1)%3);
    assert.equal(cover.col,p-1);
   }
   const file=path.join(root,'public',cover.src);
   const bytes=fs.readFileSync(file);
   assert.equal(bytes.toString('ascii',0,4),'RIFF');
   assert.equal(bytes.toString('ascii',8,12),'WEBP');
   slots.add(`${cover.src}:${cover.col}:${cover.row}`);
  }
 }
 assert.equal(slots.size,111);
 assert.ok(covers.get({id:'sample-garden'}));
 assert.ok(covers.get({id:'vol3-t1-p1'}));
 assert.ok(covers.get({id:'vol4-t8-p1'}));
 assert.equal(covers.get({id:'unknown'}),null);
 const orange=covers.getOrange({book:18,test:4,passage:1});
 assert.ok(orange && orange.src.includes('atlas-'));
});
