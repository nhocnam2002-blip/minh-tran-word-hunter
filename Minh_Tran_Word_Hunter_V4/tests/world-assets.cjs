const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f));
const layout=JSON.parse(read('public/reasy-world/maps/island.json'));
const archive=zlib.gunzipSync(read('public/reasy-world/island.bin'));
const start=archive.indexOf(10)+1,index=JSON.parse(archive.subarray(0,start));
test('Adventure island includes a packed, self-contained GLB for each original destination',()=>{
  const source=read('reasy-adventure/map.js.txt').toString();
  const ids=Array.from(source.matchAll(/building\('([^']+)'/g),m=>m[1]).sort();
  assert.equal(ids.length,11);
  assert.deepEqual(layout.buildings.map(b=>b.id).sort(),ids);
  for(const b of layout.buildings){
    assert.ok(index['buildings/'+b.id],b.id);
    assert.ok([b.x,b.z,b.yaw,b.scale,...b.entry].every(Number.isFinite));
    assert.ok(b.scale>0&&b.entry.length===2)
  }
  for(const [key] of layout.props)assert.ok(index[key],key);
  let cursor=0;
  for(const [key,[offset,length]] of Object.entries(index)){
    assert.equal(cursor,offset);
    const glb=archive.subarray(start+offset,start+offset+length);
    assert.ok(glb.equals(read('reasy-world/assets/'+key+'.glb')),key+' needs repacking');
    assert.equal(glb.readUInt32LE(0),0x46546c67);
    assert.equal(glb.readUInt32LE(4),2);
    assert.equal(glb.readUInt32LE(8),length);
    const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
    assert.ok(json.meshes.length>0);
    assert.ok(json.buffers.every(b=>!b.uri));
    assert.ok((json.images||[]).every(img=>!img.uri));
    cursor+=length;
  }
  assert.equal(start+cursor,archive.length);
});
