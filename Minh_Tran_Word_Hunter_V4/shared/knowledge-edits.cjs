'use strict';

const format=require('../public/knowledge-format.js');
const libraries=new Set(require('../public/knowledge-books.json').books.map(b=>b.id));
const lab={
  'lab-word':/^(?:classification-[0-5]|family-[0-8]|confused-[0-4]|pair-CW(?:0[1-9]|[1-4]\d|50)|record-(?:00[1-9]|0[1-9]\d|[12]\d\d|300)|(?:classification|family|confused)-intro)$/,
  'lab-phrase':/^(?:hero|intro|road|start|tra|b2(?:[1-9]|10))$/
};
function validKey(scope,key){
  if(typeof key!=='string'||!/^[A-Za-z0-9-]{1,100}$/.test(key))return false;
  if(Object.hasOwn(lab,scope))return lab[scope].test(key);
  return require('./knowledge-catalog.cjs').gamesById.has('kl-'+scope+'-'+key);
}
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!s.includes('\0');
function validate(scope,key,input,fail){
  if(!input||typeof input!=='object')fail('Thiếu nội dung.');
  if(scope==='lab-word'&&key.startsWith('record-')){
    const {forms,example}=input;
    if(!text(example,3000)||!example.trim()||!Array.isArray(forms)||!forms.length||forms.length>50||
      forms.some(row=>!Array.isArray(row)||row.length!==3||row.some(v=>!text(v,600)||!v.trim())))fail('Kiểm tra lại các dạng từ và câu ví dụ.');
    return {forms,example};
  }
  const {title,description,body}=input;
  if(!text(title,300)||!title.trim()||!text(description,5000))fail('Kiểm tra lại tiêu đề và phần giới thiệu.');
  try{
    if(!format.render(body).replace(/<[^>]*>/g,'').trim())fail('Chưa có nội dung.');
  }catch{fail('Nội dung trống hoặc có định dạng không hợp lệ.');}
  return {title:title.trim(),description,body};
}

module.exports=({db,auth,id,fail,consumeBudget,decoder})=>async(b,event)=>{
  const {scope,op,key,revision}=b;
  const list=op==='list';
  const user=await auth.requireUser(event,list?['admin','teacher','student']:['admin'],!list);
  if(!list&&user.role!=='admin')fail('Chỉ Admin được chỉnh sửa lý thuyết.',403);
  if(typeof scope!=='string'||!(libraries.has(scope)||Object.hasOwn(lab,scope)))fail('Kho học liệu không hợp lệ.');
  if(Object.hasOwn(lab,scope)&&(!decoder||!(user.role==='admin'||user.role==='student'&&user.demoStudent)))fail('Chưa mở Decoding Lab cho tài khoản này.',403);
  await consumeBudget('knowledge-edits:'+user.sub,120,60);
  const prefix='knowledge-edit-'+scope+'--';
  if(list){
    // Each book has at most 66 lessons. Word includes 300 family records.
    const rows=await db('wh_workspace','id=like.'+prefix+'*&select=data&order=id&limit=500');
    return {entries:rows.map(({data})=>({key:data.key,revision:data.revision,content:data.content}))};
  }
  if(!['save','restore'].includes(op)||!validKey(scope,key))fail('Mục lý thuyết không hợp lệ.');
  if(revision!==null&&(!text(revision,80)||!revision))fail('Thiếu phiên bản bài học.');
  if(op==='restore'&&revision===null)fail('Bài này đang dùng bản gốc.');
  const content=op==='restore'?null:validate(scope,key,b.content,fail);
  if(Buffer.byteLength(JSON.stringify(content))>120000)fail('Nội dung quá dài. Hãy rút gọn mục này.');
  // Retain a revision on restore so that an old tab cannot overwrite it.
  const entry={key,revision:id(),content};
  const data={...entry,editedBy:user.sub,updatedAt:new Date().toISOString()};
  const rowId=prefix+key;
  const saved=revision===null?
    await db('wh_workspace','','POST',{id:rowId,data},true):
    await db('wh_workspace','id=eq.'+rowId+'&data->>revision=eq.'+encodeURIComponent(revision),'PATCH',{data});
  if(!saved.length)fail('Bài đã được sửa ở nơi khác. Hãy sao chép phần cần giữ rồi mở lại bài để xem bản mới nhất.',409);
  return {entry};
};
