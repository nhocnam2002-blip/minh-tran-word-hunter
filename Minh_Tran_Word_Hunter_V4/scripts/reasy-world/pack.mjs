// Ship one compressed file. GLB sources stay individually editable in reasy-world/assets.
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
const base='reasy-world/assets/',entries={},parts=[];
let offset=0;
for(const file of fs.readdirSync(base,{recursive:true}).filter(f=>f.endsWith('.glb')).sort()){
  const data=fs.readFileSync(base+file);
  if(data.readUInt32LE(0)!==0x46546c67||data.readUInt32LE(4)!==2||data.readUInt32LE(8)!==data.length)throw Error(file);
  entries[file.replaceAll('\\','/').slice(0,-4)]=[offset,data.length];
  parts.push(data);offset+=data.length;
}
const index=Buffer.from(JSON.stringify(entries)+'\n');
fs.writeFileSync('public/reasy-world/island.bin',gzipSync(Buffer.concat([index,...parts]),{level:9}));
