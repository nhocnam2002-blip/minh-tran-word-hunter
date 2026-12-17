'use strict';

const prefix='scan-level-';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const zoneColumns='id,title:data->>title,book:data->book,test:data->test,passage:data->passage,count:data->count,published:data->published';
const published='&data->>published=eq.true';

module.exports=function createScanningZone({db,auth,fail,id,sign,eq}){
  function validText(input,max){
    return typeof input==='string'&&input.length<=max?input.trim():'';
  }

  function normalize(level){
    const title=validText(level.title,120);
    const text=validText(level.text,25_000).replace(/\r\n?/g,'\n');
    const {book,test,passage}=level;
    const pdfPage=level.pdfPage??null;
    if(!title||!text)fail('Nhập tiêu đề và nội dung bài đọc.');
    if(!Number.isInteger(book)||book<10||book>18||!Number.isInteger(test)||test<1||test>(book===18?1:4)||
      !Number.isInteger(passage)||passage<1||passage>3||
      (pdfPage!==null&&(!Number.isInteger(pdfPage)||pdfPage<1||pdfPage>1000)))fail('Chọn nguồn Cambridge, test và passage hợp lệ.');
    if(!Array.isArray(level.targets)||level.targets.length<1||level.targets.length>12)fail('Thêm từ 1 đến 12 mục tiêu cho mỗi bài.');
    const targets=level.targets.map((target,index)=>{
      const clue=validText(target?.clue,400);
      const quote=validText(target?.quote,800).replace(/\r\n?/g,'\n');
      const kind=target?.kind;
      const occurrence=target?.occurrence??1;
      if(!clue||!quote||!['synonym','paraphrase'].includes(kind)||!Number.isInteger(occurrence)||occurrence<1||occurrence>100)fail('Kiểm tra gợi ý, đáp án và lần xuất hiện của mục '+(index+1)+'.');
      let start=-1;
      for(let match=0;match<occurrence;match++){
        start=text.indexOf(quote,start+1);
        if(start===-1)fail('Không tìm thấy lần xuất hiện đã chọn của đáp án ở mục '+(index+1)+'.');
      }
      return {kind,clue,quote,occurrence,start,end:start+quote.length};
    });
    const sorted=[...targets].sort((a,b)=>a.start-b.start);
    if(sorted.some((item,index)=>index>0&&sorted[index-1].end>item.start))fail('Các vùng đáp án đang chồng lên nhau. Chọn vùng riêng cho từng mục.');
    return {title,book,test,passage,pdfPage,text,targets,count:targets.length};
  }

  function withVersion(level,published){
    return {...level,published,revision:id(),updatedAt:new Date().toISOString()};
  }

  async function rowById(levelId,teacher){
    if(typeof levelId!=='string'||!uuid.test(levelId))fail('Không tìm thấy bài Scanning Zone.',404);
    const [row]=await db('wh_workspace','id=eq.'+prefix+levelId+'&select=data'+(teacher?'':published));
    if(!row?.data||(!teacher&&row.data.published!==true))fail('Không tìm thấy bài Scanning Zone.',404);
    return row.data;
  }

  async function replace(levelId,current,revision,changes){
    if(current.revision!==revision)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    const key='id=eq.'+prefix+levelId+'&data->>revision=eq.'+current.revision;
    const next=withVersion(changes,changes.published);
    const updated=await db('wh_workspace',key,'PATCH',{data:next});
    if(!updated.length)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    return next;
  }

  function cursor(user,levelId,level,index){
    const payload=Buffer.from(JSON.stringify({levelId,revision:level.revision,user:user.sub,index,until:Date.now()+7_200_000})).toString('base64url');
    return payload+'.'+sign('scan:'+payload);
  }

  function step(value,user,levelId,level){
    if(typeof value!=='string'||value.length>600)fail('Lượt chơi đã hết hạn. Mở lại bài để chơi tiếp.',409);
    const [payload,signature,extra]=value.split('.');
    if(!payload||!signature||extra!==undefined||!eq(signature,sign('scan:'+payload)))fail('Lượt chơi đã hết hạn. Mở lại bài để chơi tiếp.',409);
    const state=JSON.parse(Buffer.from(payload,'base64url').toString());
    if(state.user!==user.sub||state.levelId!==levelId||state.revision!==level.revision||state.until<=Date.now())fail('Bài đã thay đổi hoặc lượt chơi đã hết hạn. Mở lại bài để thử lại.',409);
    return state.index;
  }

  return async function scanningZone(action,b,event){
    const authorAction=['scanSave','scanPublish'].includes(action);
    const user=await auth.requireUser(event,authorAction?['teacher','admin']:['teacher','admin','student']);
    const teacher=user.role!=='student';
    if(action==='scanAvailable'){
      const rows=await db('wh_workspace','id=like.'+prefix+'*&select=id'+published+'&limit=1');
      return {available:rows.length>0};
    }
    if(action==='scanList'){
      const levels=[];
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.'+prefix+'*&select='+zoneColumns+(teacher?'':published)+'&order=data->>updatedAt.desc,id.desc&limit=200&offset='+offset);
        levels.push(...rows.map(row=>({...row,id:row.id.slice(prefix.length)})));
        if(rows.length<200)return {levels};
      }
    }
    if(action==='scanSave'&&b.id==null){
      const levelId=id();
      const level=withVersion(normalize(b),false);
      await db('wh_workspace','','POST',{id:prefix+levelId,data:level},true);
      return {id:levelId,level};
    }
    const level=await rowById(b.id,teacher);
    if(action==='scanOpen'){
      if(teacher)return {level};
      const {title,book,test,passage,pdfPage,text,targets}=level;
      return {
        level:{title,book,test,passage,pdfPage,text,targets:targets.map(({kind,clue})=>({kind,clue}))},
        cursor:cursor(user,b.id,level,0),
      };
    }
    if(action==='scanSave'){
      const normalized=normalize(b);
      return {level:await replace(b.id,level,b.revision,{...normalized,published:level.published})};
    }
    if(action==='scanPublish'){
      if(typeof b.published!=='boolean')fail('Trạng thái xuất bản không hợp lệ.');
      return {level:await replace(b.id,level,b.revision,{...level,published:b.published})};
    }
    if(action==='scanAnswer'){
      if(teacher)fail('Dùng chế độ Preview để chơi thử.',403);
      const index=step(b.cursor,user,b.id,level);
      const target=level.targets[index];
      if(!target)fail('Bài này đã hoàn thành.',409);
      const {start,end}=b;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>level.text.length)fail('Chọn một vùng hợp lệ trong bài đọc.');
      if(start!==target.start||end!==target.end)return {correct:false};
      return {correct:true,start,end,index,cursor:cursor(user,b.id,level,index+1)};
    }
    fail('Unknown action.',404);
  };
};

