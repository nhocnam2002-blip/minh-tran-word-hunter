const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const storage=new Map(),notices=[];
function node(){return {children:[],append(...c){this.children.push(...c)},setAttribute(){},remove(){this.removed=true}}}
const context={window:{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  document:{querySelector:()=>notices.findLast(x=>!x.removed),createElement:()=>node(),body:{append:x=>notices.push(x)}},setTimeout:()=>0,clearTimeout:()=>{},Date};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/adventure-learning.js'),'utf8'),context);
const learner=context.window.WhAdventureLearning,student={sub:'student-a',role:'student',adventure:{active:true}},available=id=>id!=='decoding-lab'&&id!=='battlefield';
const api=async action=>action==='studentModeStats'?{modes:{scanning:1,studio:0,escape:0,decision:0,decoder:0}}:{games:3,battlefield:{wins:0,losses:0}};
(async()=>{
 assert.equal(learner.preferences(student).greet,true);
 assert.equal(learner.preferences(student).greet,false);
 learner.preferences(student).onMotionChange(false);assert.equal(learner.preferences(student).motion,false);
 let data=await learner.progress(student,api,available,[]);
 assert.deepEqual([...data.completed].sort(),['hunting-area','scanning-zone']);
 assert.equal(data.recommended,'critical-strike');
 learner.result(student,'decisionAnswer',{attempt:{id:'one',completed:true,answered:10,score:5}},{},true);
 assert.equal(notices.length,1);assert.match(notices[0].children[1].children[1].textContent,/Kho lưu trữ/);assert.match(notices[0].className,/ra-still/);
 learner.result(student,'decisionAnswer',{attempt:{id:'one',completed:true,answered:10,score:5}},{},true);
 assert.equal(notices.length,1);
 data=await learner.progress(student,api,available,[]);assert.equal(data.recommended,'archive');assert(data.completed.includes('critical-strike'));
 learner.result({...student,adventure:{active:false}},'decisionAnswer',{attempt:{id:'two',completed:true,answered:10,score:10}},{},false);assert.equal(notices.length,1);
 const stranger={sub:'student-b',role:'student',adventure:{active:true}};
 assert.equal(learner.preferences(stranger).greet,true);
 assert.equal(learner.preferences(stranger).motion,true);
 data=await learner.progress(stranger,async a=>a==='studentModeStats'?{modes:{}}:{games:0,battlefield:{wins:0,losses:0}},available,[]);
 assert.equal(data.completed.length,0);assert.equal(data.recommended,'library');
 learner.visited(stranger,'library');data=await learner.progress(stranger,api,available,[]);assert.equal(data.recommended,'hunting-area');
 console.log('PASS: authenticated completion-based recommendation, locks respected, bilingual result feedback, deduplication, account isolation, Classic unaffected, pause persists.');
})().catch(e=>{console.error(e);process.exitCode=1});
