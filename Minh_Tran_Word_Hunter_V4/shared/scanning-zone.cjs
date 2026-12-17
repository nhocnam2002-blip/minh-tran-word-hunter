'use strict';

const prefix='scan-level-';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const zoneColumns='id,title:data->>title,book:data->book,test:data->test,passage:data->passage,count:data->count,published:data->published,folder:data->>folder,studentLibrary:data->studentLibrary,adminOwned:data->adminOwned,revision:data->>revision';
const published='&data->>published=eq.true';
const active='&data->>deletedAt=is.null';
const assigned='&or=(data->>studentLibrary.is.null,data->>studentLibrary.eq.true)';
const defaultHintLimit=5;

function hintRange(text,target){
  let start=0,end=text.length;
  for(const separator of text.matchAll(/\n(?:[ \t]*\n)+/g)){
    const after=separator.index+separator[0].length;
    if(after<=target.start)start=after;
    else if(separator.index>=target.end){
      end=separator.index;
      break;
    }
  }
  if(start===0&&end===text.length&&text.length>550){
    const sentences=[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(text)];
    const first=sentences.findLastIndex(sentence=>sentence.index<=target.start);
    const last=sentences.findLastIndex(sentence=>sentence.index<target.end);
    start=sentences[Math.max(0,first-1)]?.index??0;
    end=sentences[last+2]?.index??text.length;
  }
  return {start,end};
}

module.exports=function createScanningZone({db,auth,fail,id,sign,eq}){
  function validText(input,max){
    return typeof input==='string'&&input.length<=max?input.trim():'';
  }

  function normalize(level,previousHintLimit=defaultHintLimit){
    const title=validText(level.title,120);
    const text=validText(level.text,25_000).replace(/\r\n?/g,'\n');
    const {book,test,passage}=level;
    const pdfPage=level.pdfPage??null;
    const hintLimit=level.hintLimit??previousHintLimit;
    if(!Number.isInteger(hintLimit)||hintLimit<0||hintLimit>12)fail('Số lượt khoanh vùng phải từ 0 đến 12.');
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
    return {title,book,test,passage,pdfPage,text,targets,count:targets.length,hintLimit};
  }

  function newLevel(body){
    return withVersion({...normalize(body),folder:validText(body.folder,120),studentLibrary:true,adminOwned:false},false);
  }

  function withVersion(level,published){
    return {...level,published,revision:id(),updatedAt:new Date().toISOString()};
  }

  async function rowById(levelId,teacher){
    if(typeof levelId!=='string'||!uuid.test(levelId))fail('Không tìm thấy bài Scanning Zone.',404);
    const [row]=await db('wh_workspace','id=eq.'+prefix+levelId+'&select=data'+active+(teacher?'':published));
    if(!row?.data||row.data.deletedAt||(!teacher&&row.data.published!==true))fail('Không tìm thấy bài Scanning Zone.',404);
    return row.data;
  }

  async function replace(levelId,current,revision,changes){
    if(current.revision!==revision)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    const key='id=eq.'+prefix+levelId+active+'&data->>revision=eq.'+current.revision;
    const next=withVersion({playRevision:current.playRevision||current.revision,...changes},changes.published);
    const updated=await db('wh_workspace',key,'PATCH',{data:next});
    if(!updated.length)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    return next;
  }

  function cursor(user,levelId,level,index,run=id()){
    const payload=Buffer.from(JSON.stringify({levelId,revision:level.playRevision||level.revision,user:user.sub,index,run,until:Date.now()+7_200_000})).toString('base64url');
    return payload+'.'+sign('scan:'+payload);
  }

  function step(value,user,levelId,level){
    if(typeof value!=='string'||value.length>600)fail('Lượt chơi đã hết hạn. Mở lại bài để chơi tiếp.',409);
    const [payload,signature,extra]=value.split('.');
    if(!payload||!signature||extra!==undefined||!eq(signature,sign('scan:'+payload)))fail('Lượt chơi đã hết hạn. Mở lại bài để chơi tiếp.',409);
    const state=JSON.parse(Buffer.from(payload,'base64url').toString());
    if(state.user!==user.sub||state.levelId!==levelId||state.revision!==(level.playRevision||level.revision)||state.until<=Date.now())fail('Bài đã thay đổi hoặc lượt chơi đã hết hạn. Mở lại bài để thử lại.',409);
    return state;
  }

  async function useHint(run,index,limit){
    if(!limit)fail('Bài này đã tắt tính năng khoanh vùng.',403);
    if(typeof run!=='string'||!uuid.test(run))fail('Mở lại bài để dùng tính năng khoanh vùng.',409);
    const key='scan-hints-'+run;
    const filter='id=eq.'+key;
    for(let retry=0;retry<5;retry++){
      const [row]=await db('wh_workspace',filter+'&select=data');
      const used=row?.data.used??[];
      if(used.includes(index))return limit-used.length;
      if(used.length>=limit)fail('Bạn đã dùng hết lượt khoanh vùng.',409);
      const data={used:[...used,index],revision:id()};
      const updated=row
        ?await db('wh_workspace',filter+'&data->>revision=eq.'+row.data.revision,'PATCH',{data})
        :await db('wh_workspace','','POST',{id:key,data},true);
      if(updated.length)return limit-data.used.length;
    }
    fail('Đang xử lý lượt khoanh vùng. Bạn thử lại nhé.',409);
  }

  const rooms=require('./scanning-room.cjs')({db,auth,fail,id,sign,eq,rowById,useHint,hintRange,defaultHintLimit});
  return async function scanningZone(action,b,event){
    if(action.startsWith('scanRoom'))return rooms(action,b,event);
    const authorAction=['scanSave','scanPublish','scanImport','scanDuplicate','scanRename','scanAssign','scanDelete','scanInvite'].includes(action);
    const roles=action==='scanProtect'?['admin']:authorAction?['teacher','admin']:['teacher','admin','student'];
    const user=await auth.requireUser(event,roles);
    const teacher=user.role!=='student';
    if(action==='scanAvailable'){
      const rows=await db('wh_workspace','id=like.'+prefix+'*&select=id'+active+published+assigned+'&limit=1');
      return {available:rows.length>0};
    }
    if(action==='scanList'){
      const levels=[];
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.'+prefix+'*&select='+zoneColumns+active+(teacher?'':published+assigned)+'&order=data->>updatedAt.desc,id.desc&limit=200&offset='+offset);
        levels.push(...rows.map(row=>({...row,id:row.id.slice(prefix.length)})));
        if(rows.length<200)return {levels};
      }
    }
    if(action==='scanImport'){
      if(!Array.isArray(b.levels)||b.levels.length<1||b.levels.length>25)fail('Mỗi lần nhập từ 1 đến 25 bài.');
      const records=b.levels.map(item=>{
        if(!item||typeof item.id!=='string'||!uuid.test(item.id))fail('Mã bài trong tệp nhập không hợp lệ.');
        return {id:prefix+item.id,data:newLevel(item)};
      });
      if(new Set(records.map(record=>record.id)).size!==records.length)fail('Tệp nhập có mã bài bị trùng.');
      const inserted=await db('wh_workspace','','POST',records,true);
      return {imported:inserted.length,existing:records.length-inserted.length};
    }
    if(action==='scanSave'&&b.id==null){
      const levelId=id();
      const level=newLevel(b);
      await db('wh_workspace','','POST',{id:prefix+levelId,data:level},true);
      return {id:levelId,level};
    }
    const level=await rowById(b.id,teacher);
    const hintLimit=level.hintLimit??defaultHintLimit;
    if(['scanSave','scanPublish','scanRename','scanAssign','scanDelete'].includes(action)&&level.adminOwned&&user.role!=='admin')fail('Bài do admin quản lý. Hãy tạo bản sao để chỉnh sửa.',403);
    if(action==='scanDuplicate'){
      const levelId=id();
      const copy=newLevel({...level,title:(level.title.slice(0,110)+' (copy)'),hintLimit});
      await db('wh_workspace','','POST',{id:prefix+levelId,data:copy},true);
      return {id:levelId,level:copy};
    }
    if(action==='scanRename'){
      const title=validText(b.title,120);
      if(!title||typeof b.folder!=='string'||b.folder.length>120)fail('Nhập tên và thư mục hợp lệ.');
      return {level:await replace(b.id,level,b.revision,{...level,title,folder:b.folder.trim()})};
    }
    if(action==='scanAssign'){
      if(!level.published||typeof b.assigned!=='boolean')fail('Publish bài trước khi giao cho thư viện học sinh.');
      return {level:await replace(b.id,level,b.revision,{...level,studentLibrary:b.assigned})};
    }
    if(action==='scanProtect'){
      if(typeof b.protected!=='boolean')fail('Trạng thái bảo vệ không hợp lệ.');
      return {level:await replace(b.id,level,b.revision,{...level,adminOwned:b.protected})};
    }
    if(action==='scanDelete'){
      await replace(b.id,level,b.revision,{...level,deletedAt:new Date().toISOString(),published:false});
      return {deleted:true};
    }
    if(action==='scanInvite'){
      if(!level.published)fail('Publish bài trước khi tạo link cá nhân.');
      const email=validText(b.email,254).toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Nhập email tài khoản học sinh.');
      const invite=id();
      await db('wh_workspace','','POST',{id:'scan-invite-'+invite,data:{levelId:b.id,email}},true);
      return {invite};
    }
    if(action==='scanOpen'){
      if(teacher)return {level:{...level,hintLimit},previewHints:level.targets.map(target=>hintRange(level.text,target))};
      if(b.invite!=null){
        if(typeof b.invite!=='string'||!uuid.test(b.invite))fail('Link cá nhân không hợp lệ.',404);
        const [invite]=await db('wh_workspace','id=eq.scan-invite-'+b.invite+'&select=data');
        if(invite?.data?.levelId!==b.id||invite.data.email!==user.email?.toLowerCase())fail('Link này dành cho một tài khoản học sinh khác.',403);
      }
      const {title,book,test,passage,pdfPage,text,targets}=level;
      return {
        level:{title,book,test,passage,pdfPage,text,hintLimit,targets:targets.map(({kind,clue})=>({kind,clue}))},
        cursor:cursor(user,b.id,level,0),
      };
    }
    if(action==='scanSave'){
      const normalized=normalize(b,hintLimit);
      return {level:await replace(b.id,level,b.revision,{...level,...normalized,playRevision:id()})};
    }
    if(action==='scanPublish'){
      if(typeof b.published!=='boolean')fail('Trạng thái xuất bản không hợp lệ.');
      return {level:await replace(b.id,level,b.revision,{...level,hintLimit,playRevision:id(),published:b.published})};
    }
    if(action==='scanAnswer'||action==='scanHint'){
      if(teacher)fail('Dùng chế độ Preview để chơi thử.',403);
      const {index,run}=step(b.cursor,user,b.id,level);
      const target=level.targets[index];
      if(!target)fail('Bài này đã hoàn thành.',409);
      if(action==='scanHint'){
        const remaining=await useHint(run,index,hintLimit);
        return {range:hintRange(level.text,target),remaining};
      }
      const {start,end}=b;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>level.text.length)fail('Chọn một vùng hợp lệ trong bài đọc.');
      if(start!==target.start||end!==target.end)return {correct:false};
      return {correct:true,start,end,index,cursor:cursor(user,b.id,level,index+1,run)};
    }
    fail('Unknown action.',404);
  };
};

