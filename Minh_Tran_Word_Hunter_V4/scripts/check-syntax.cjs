'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
function check(directory) {
  for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
    const file=path.join(directory,entry.name);
    if(entry.isDirectory())check(file);
    else if(/\.(cjs|mjs|js)$/.test(entry.name))execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
  }
}
for(const directory of ['public','shared','functions','netlify','tests'])check(path.join(root,directory));
execFileSync(process.execPath,['--check',path.join(root,'worker.js')],{stdio:'inherit'});
