'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./knowledge-fixture.cjs');
const format=require('../public/knowledge-format.js');
const admin={role:'admin',sub:'admin'};
const student={role:'student',sub:'s'},demo={...student,demoStudent:true},teacher={role:'teacher',sub:'t'};
const content={title:'Danh từ',description:'',body:[['p','A ',['strong','cat'],' & <words>']]};
const save={scope:'lab-phrase',op:'save',key:'b210',revision:null,content};

test('Only Admin can write and revert. Lab access remains restricted. Stale tabs cannot overwrite edits',async()=>{
  const {run}=fixture();
  await assert.rejects(run(save,null),{status:401});
  for(const role of [teacher,student,demo]){
    await assert.rejects(run({...save,role:'admin'},role),{status:403});
    await assert.rejects(run({...save,op:'restore'},role),{status:403});
  }
  const {entry}=await run(save,admin);
  for(const role of [teacher,student])await assert.rejects(run({...save,op:'list'},role),{status:403});
  assert.deepEqual((await run({...save,op:'list'},demo)).entries,[entry]);
  assert.equal(format.render(entry.content.body),'<p>A <strong>cat</strong> &amp; &lt;words&gt;</p>');
  await assert.rejects(run(save,admin),{status:409});
  const reset=await run({...save,op:'restore',revision:entry.revision},admin);
  assert.equal(reset.entry.content,null);
  await assert.rejects(run({...save,revision:entry.revision},admin),{status:409});
  assert.deepEqual((await run({...save,op:'list'},demo)).entries,[reset.entry]);
});

test('Book keys are scoped and edits leave graded questions untouched',async()=>{
  const {run}=fixture();
  const catalog=require('../shared/knowledge-catalog.cjs');
  const original=JSON.stringify(catalog.games);
  let count=0;
  for(const {id:scope,file} of require('../public/knowledge-books.json').books){
    const lessons=require('../public/'+file).chapters.flatMap(c=>c.lessons);
    for(const {id:key} of lessons){
      await run({...save,scope,key},admin);
      count++;
    }
    for(const user of [student,teacher]){
      const data=await run({scope,op:'list'},user);
      assert.equal(data.entries.length,lessons.length);
      assert.equal(data.entries[0].editedBy,undefined);
      await assert.rejects(run({...save,scope,key:lessons[0].id},user),{status:403});
    }
  }
  assert.equal(count,220);
  assert.equal(JSON.stringify(catalog.games),original);
});
test('Editor accepts known sections and typed records, rejects invalid formats and unknown targets',async()=>{
  const {run}=fixture();
  for(const key of ['classification-5','family-8','confused-4','pair-CW50'])await run({...save,scope:'lab-word',key},admin);
  await run({...save,scope:'lab-word',key:'record-300',content:{forms:[['word','N','từ']],example:'One word.'}},admin);
  for(const change of [{scope:'other'},{key:'b211'},{key:'record-001',scope:'lab-word'},...['iframe','script','link:invalid','style'].map(kind=>({content:{...content,body:[[kind,'text']]}}))]){
    await assert.rejects(run({...save,...change},admin),{status:400});
  }
});
