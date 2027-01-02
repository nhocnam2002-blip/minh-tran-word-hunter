'use strict';
// Shared original passage illustrations for Reading Studio and Scanning Zone; each atlas cell is an asset slot.
window.WhReadingCovers=(()=>{
 const groups=[["sample-garden","cam10-t1-p1","cam10-t1-p2","cam10-t1-p3","cam10-t2-p1","cam10-t2-p2"],["cam10-t2-p3","cam10-t3-p1","cam10-t3-p2","cam10-t3-p3","cam10-t4-p1","cam10-t4-p2","cam10-t4-p3","cam11-t1-p1","cam11-t1-p2","cam11-t1-p3","cam11-t2-p1","cam11-t2-p2","cam11-t2-p3","cam11-t3-p1","cam11-t3-p2","cam11-t3-p3"],["cam11-t4-p1","cam11-t4-p2","cam11-t4-p3","cam12-t1-p1","cam12-t1-p2","cam12-t1-p3","cam12-t2-p1","cam12-t2-p2","cam12-t2-p3","cam12-t3-p1","cam12-t3-p2","cam12-t3-p3","cam12-t4-p1","cam12-t4-p2","cam12-t4-p3","cam14-t1-p1"],["cam14-t1-p2","cam14-t1-p3","cam14-t2-p1","cam14-t2-p2","cam14-t2-p3","cam14-t3-p1","cam14-t3-p2","cam14-t3-p3","cam14-t4-p1","cam14-t4-p2","cam14-t4-p3","cam15-t1-p1","cam15-t1-p2","cam15-t1-p3","cam15-t2-p1","cam15-t2-p2"],["cam15-t2-p3","cam15-t3-p1","cam15-t3-p2","cam15-t3-p3","cam15-t4-p1","cam15-t4-p2","cam15-t4-p3","cam16-t1-p1","cam16-t1-p2","cam16-t1-p3","cam16-t2-p1","cam16-t2-p2","cam16-t2-p3","cam16-t3-p1","cam16-t3-p2","cam16-t3-p3"],["cam16-t4-p1","cam16-t4-p2","cam16-t4-p3","cam17-t1-p1","cam17-t1-p2","cam17-t1-p3","cam17-t2-p1","cam17-t2-p2","cam17-t2-p3","cam17-t3-p1","cam17-t3-p2","cam17-t3-p3","cam17-t4-p1","cam17-t4-p2","cam17-t4-p3","cam18-t1-p1"],["cam18-t1-p2","cam18-t1-p3","cam18-t2-p1","cam18-t2-p2","cam18-t2-p3","cam18-t3-p1","cam18-t3-p2","cam18-t3-p3","cam18-t4-p1","cam18-t4-p2","cam18-t4-p3","cam19-t1-p1","cam19-t1-p2","cam19-t1-p3","cam19-t2-p1","cam19-t2-p2"],["cam19-t2-p3","cam19-t3-p1","cam19-t3-p2","cam19-t3-p3","cam19-t4-p1","cam19-t4-p2","cam19-t4-p3","cam20-t1-p1","cam20-t1-p2","cam20-t1-p3","cam20-t2-p1","cam20-t2-p2","cam20-t2-p3","cam20-t3-p1","cam20-t3-p2","cam20-t3-p3"],["cam20-t4-p1","cam20-t4-p2","cam20-t4-p3","real-exams-t1-p1","real-exams-t1-p2","real-exams-t1-p3","real-exams-t10-p1","real-exams-t10-p2","real-exams-t10-p3","real-exams-t2-p1","real-exams-t2-p2","real-exams-t2-p3","real-exams-t3-p1","real-exams-t3-p2","real-exams-t3-p3","real-exams-t4-p1"],["real-exams-t4-p2","real-exams-t4-p3","real-exams-t5-p1","real-exams-t5-p2","real-exams-t5-p3","real-exams-t6-p1","real-exams-t6-p2","real-exams-t6-p3","real-exams-t7-p1","real-exams-t7-p2","real-exams-t7-p3","real-exams-t8-p1","real-exams-t8-p2","real-exams-t8-p3","real-exams-t9-p1","real-exams-t9-p2"],["real-exams-t9-p3","vol2-t1-p1","vol2-t1-p2","vol2-t1-p3","vol2-t10-p1","vol2-t10-p2","vol2-t10-p3","vol2-t11-p1","vol2-t11-p2","vol2-t11-p3","vol2-t12-p1","vol2-t12-p2","vol2-t12-p3","vol2-t2-p1","vol2-t2-p2","vol2-t2-p3"],["vol2-t3-p1","vol2-t3-p2","vol2-t3-p3","vol2-t4-p1","vol2-t4-p2","vol2-t4-p3","vol2-t5-p1","vol2-t5-p2","vol2-t5-p3","vol2-t6-p1","vol2-t6-p2","vol2-t6-p3","vol2-t7-p1","vol2-t7-p2","vol2-t7-p3","vol2-t8-p1"],["vol2-t8-p2","vol2-t8-p3","vol2-t9-p1","vol2-t9-p2","vol2-t9-p3","vol7-t10-p1","vol7-t10-p2","vol7-t10-p3","vol7-t2-p1","vol7-t2-p2","vol7-t2-p3"],["cam13-t1-p1","cam13-t1-p2","cam13-t1-p3","cam13-t2-p1","cam13-t2-p2","cam13-t2-p3","cam13-t3-p1","cam13-t3-p2","cam13-t3-p3","cam13-t4-p1","cam13-t4-p2","cam13-t4-p3"]];
 const vol34Themes=[
  ['roman','bees','psychology','bees','science','education','bamboo','science','science','bamboo','science','psychology','castle','science','psychology','psychology','bees','roman','science','violin','violin','education','bees','psychology','economy','bees','voyaging','economy','violin','education'],
  ['maps','antarctica','bamboo','research','design','bees','psychology','science','health','psychology','bees','research','education','economy','bees','castle','education','violin','economy','bees','voyaging','health','violin','psychology','bamboo','bees','psychology','economy','violin','education'],
 ];
 const newThemes=['roman','bees','maps','antarctica','violin','bamboo','voyaging','castle','psychology'];
 const vol34Covers=new Map();
 vol34Themes.forEach((themes,volume)=>themes.forEach((theme,index)=>{
  const cell=newThemes.indexOf(theme);
  const cover=cell<0?{src:'/word-hunter-covers/'+({science:'nature'}[theme]||theme)+'.webp',cols:1,rows:1,col:0,row:0}:
   {src:'/reading-covers/atlas-vol34.webp',cols:3,rows:3,col:cell%3,row:Math.floor(cell/3)};
  vol34Covers.set('vol'+(volume+3)+'-t'+(Math.floor(index/3)+1)+'-p'+(index%3+1),Object.freeze(cover));
 }));
 // New VOL 5/6 passages, ordered by volume, test and passage. Each atlas
 // cell is a distinct illustration; replacements depict the passage's actual topic.
 const vol56Covers=new Map();
 const vol56Ids=[...Array.from({length:30},(_,i)=>`vol5-t${Math.floor(i/3)+1}-p${i%3+1}`),
  ...Array.from({length:18},(_,i)=>`vol6-t${Math.floor(i/3)+1}-p${i%3+1}`)];
 vol56Ids.forEach((id,index)=>{
  const slot=index%16,atlas=String(Math.floor(index/16)+1).padStart(2,'0');
  vol56Covers.set(id,Object.freeze({src:`/reading-covers/atlas-vol56-${atlas}.webp`,cols:4,rows:4,col:slot%4,row:Math.floor(slot/4)}));
 });
 ['vol5-t2-p1','vol5-t10-p1','vol6-t6-p3','vol6-t4-p3'].forEach((id,slot)=>{
  vol56Covers.set(id,Object.freeze({src:'/reading-covers/atlas-vol56-04.webp',cols:2,rows:2,col:slot%2,row:Math.floor(slot/2)}));
 });
 const vol8Covers=new Map();
 for(let index=0;index<36;index++){
  const slot=index%12, atlas=Math.floor(index/12)+1;
  const id=`vol8-t${Math.floor(index/3)+1}-p${index%3+1}`;
  vol8Covers.set(id,Object.freeze({src:`/reading-covers/atlas-vol08-${atlas}.webp`,cols:4,rows:3,col:slot%4,row:Math.floor(slot/4)}));
 }
 const byId=new Map();
 // VOL 9 uses three square atlases. Rows are tests, columns are passages.
 for(let t=1;t<=9;t++){
  const src=`/reading-covers/atlas-vol09-${Math.ceil(t/3)}.webp`;
  for(let p=1;p<=3;p++){
   byId.set(`vol9-t${t}-p${p}`,Object.freeze({src,cols:3,rows:3,col:p-1,row:(t-1)%3}));
  }
 }
 groups.forEach((ids,index)=>{const cols=index===0?3:4,rows=index===0?2:4;
  ids.forEach((id,slot)=>byId.set(id,Object.freeze({src:'/reading-covers/atlas-'+String(index+1).padStart(2,'0')+'.webp',cols,rows,col:slot%cols,row:Math.floor(slot/cols)})));
 });
 return Object.freeze({
  get:test=>byId.get(String(test?.id||''))||vol34Covers.get(String(test?.id||''))||vol56Covers.get(String(test?.id||''))||vol8Covers.get(String(test?.id||''))||null,
  getOrange:level=>{
   const [book,test,passage]=[level?.book,level?.test,level?.passage].map(Number);
   if(!Number.isInteger(book)||book<10||book>20||!Number.isInteger(test)||test<1||test>4||!Number.isInteger(passage)||passage<1||passage>3)return null;
   return byId.get(`cam${book}-t${test}-p${passage}`)||null;
  }
 });
})();
