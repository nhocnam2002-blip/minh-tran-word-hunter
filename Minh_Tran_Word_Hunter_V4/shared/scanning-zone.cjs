'use strict';
const {sentenceHintLimit,answerHintLimit,sentenceRange,answerRange,revealedTarget,timedOut,matchesSelection}=require('./scanning-rules.cjs');
const passages=require('./passage-store.cjs');

const prefix='scan-level-';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const zoneColumns='id,title:data->>title,book:data->book,test:data->test,passage:data->passage,count:data->count,published:data->published,folder:data->>folder,studentLibrary:data->studentLibrary,adminOwned:data->adminOwned,revision:data->>revision,legacyCompletionCounts:data->legacyCompletionCounts';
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

module.exports=function createScanningZone({db,auth,fail,id,sign,eq,consumeBudget,roomName}){
  const levelCache=new Map();
  const progressCache=new Map();
  function cacheRecord(cache,key,value,ttl){
    if(cache.size>=128&&!cache.has(key))cache.delete(cache.keys().next().value);
    cache.set(key,{value,until:Date.now()+ttl});
  }
  let releasePromise;
  async function releaseCatalog(){
    const marker='scan-catalog-cam20-v1';
    if((await db('wh_workspace','id=eq.'+marker+'&select=id')).length)return;
    const catalog=require('./scanning-cam-catalog.json').map(level=>({...level,title:level.title.replace(/^CAM /i,'Orange '),folder:level.folder?.replace(/^Cambridge IELTS /i,'Orange ')}));
    const key=level=>[level.book,level.test,level.passage].join('-');
    const templates=new Map(catalog.map(level=>[key(level),level]));
    const existing=[];
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.'+prefix+'*&select=id,data&order=id&limit=200&offset='+offset);
      existing.push(...rows);
      if(rows.length<200)break;
    }
    const occupied=new Set();
    const updates=[],inserts=[];
    for(const row of existing){
      const level=await passages.hydrate(db,row.data,'text',fail);
      const template=templates.get(key(level));
      if(!template)continue;
      // Keep manually authored passages and copies if their source text differs.
      const matching=level.text===template.text||level.targets?.filter(t=>template.text.toLowerCase().includes(String(t.quote||'').toLowerCase())).length>=Math.min(3,level.targets?.length||3);
      if(!matching&&row.id!==prefix+template.id)continue;
      occupied.add(key(level));
      if(level.deletedAt||level.camCatalogRelease===marker)continue;
      const revision=id();
      updates.push({id:row.id,data:{...level,text:template.text,targets:template.targets,count:template.count,
        legacyCompletionCounts:[...new Set([...(level.legacyCompletionCounts||[]),level.count].filter(Number.isInteger))],
        camCatalogRelease:marker,revision,playRevision:revision,updatedAt:new Date().toISOString()}});
    }
    for(const {id:levelId,...level} of catalog){
      if(level.book<18||occupied.has(key(level)))continue;
      const revision=id();
      inserts.push({id:prefix+levelId,data:{...level,published:true,studentLibrary:true,adminOwned:true,
        camCatalogRelease:marker,revision,playRevision:revision,updatedAt:new Date().toISOString()}});
    }
    for(let start=0;start<updates.length;start+=15)await db('wh_workspace','','POST',updates.slice(start,start+15));
    for(let start=0;start<inserts.length;start+=15)await db('wh_workspace','','POST',inserts.slice(start,start+15),true);
    await db('wh_workspace','','POST',{id:marker,data:{released:true}},true);
  }
  function ensureCatalog(){
    if(!releasePromise)releasePromise=releaseCatalog().then(releaseStepwells).catch(error=>{releasePromise=null;throw error;});
    return releasePromise;
  }
  async function releaseStepwells(){
    const marker='scan-catalog-stepwells-v1';
    if((await db('wh_workspace','id=eq.'+marker+'&select=id')).length)return;
    const rows=await db('wh_workspace','id=like.'+prefix+'*&data->>book=eq.10&data->>test=eq.1&data->>passage=eq.1'+active+'&select=id,data');
    const vocabulary=[
      ['A millennium ago','a thousand years in the past','một thiên niên kỷ trước'],
      ['fundamental','essential','thiết yếu'],
      ['neglected','left uncared for','bị bỏ bê'],
      ['former glory','previous splendour','vẻ huy hoàng trước đây'],
      ['bygone era','period in the past','thời đại đã qua'],
      ['inhabitants','residents','cư dân'],
      ['gaining access','being able to obtain','có thể tiếp cận'],
      ['irrigation','watering crops','việc tưới tiêu'],
      ['significance','importance','tầm quan trọng'],
      ['utilitarian','practical','mang tính thực dụng'],
      ['vary widely','differ greatly','khác biệt rất nhiều'],
      ['heyday','most prosperous period','thời kỳ hoàng kim'],
      ['worship','religious devotion','sự thờ phụng'],
      ['castes','hereditary social groups','các đẳng cấp xã hội'],
      ['dotted around','scattered across','nằm rải rác khắp'],
      ['positioned','placed','được bố trí'],
      ['comprise','consist of','bao gồm'],
      ['descending','going down','đi xuống'],
      ['aquifer','underground layer holding water','tầng chứa nước ngầm'],
      ['negotiated','made one’s way through','vượt qua'],
    ];
    for(const row of rows){
      const level=row.data;
      if(level.title.toLowerCase()!=='stepwells'||level.count>=20||!vocabulary.every(([quote])=>level.text.includes(quote)))continue;
      const normalized=normalize({...level,targets:vocabulary.map(([quote,clue,meaningVi])=>({quote,clue,meaningVi,kind:'synonym',occurrence:1}))});
      await replace(row.id.slice(prefix.length),level,level.revision,{...level,...normalized,
        playRevision:id(),legacyCompletionCounts:[...new Set([...(level.legacyCompletionCounts||[]),level.count])]});
    }
    await db('wh_workspace','','POST',{id:marker,data:{released:true}},true);
  }
  function validText(input,max){
    return typeof input==='string'&&input.length<=max?input.trim():'';
  }

  function normalize(level,previousHintLimit=defaultHintLimit){
    const title=validText(level.title,120);
    const text=validText(level.text,25_000).replace(/\r\n?/g,'\n');
    const {book,test,passage}=level;
    const pdfPage=level.pdfPage??null;
    const hintLimit=level.hintLimit??previousHintLimit;
    const timeLimitMin=level.timeLimitMin??0;
    if(!Number.isInteger(hintLimit)||hintLimit<0||hintLimit>12)fail('Số lượt khoanh vùng phải từ 0 đến 12.');
    if(!Number.isInteger(timeLimitMin)||timeLimitMin<0||timeLimitMin>120)fail('Giới hạn thời gian phải từ 0 đến 120 phút.');
    if(!title||!text)fail('Nhập tiêu đề và nội dung bài đọc.');
    if(!Number.isInteger(book)||book<10||book>20||!Number.isInteger(test)||test<1||test>4||
      !Number.isInteger(passage)||passage<1||passage>3||
      (pdfPage!==null&&(!Number.isInteger(pdfPage)||pdfPage<1||pdfPage>1000)))fail('Chọn bộ Orange, test và passage hợp lệ.');
    if(!Array.isArray(level.targets)||level.targets.length<1||level.targets.length>20)fail('Thêm từ 1 đến 20 mục tiêu cho mỗi bài.');
    const targets=level.targets.map((target,index)=>{
      const clue=validText(target?.clue,400);
      const quote=validText(target?.quote,800).replace(/\r\n?/g,'\n');
      const meaningVi=target?.meaningVi??'';
      if(typeof meaningVi!=='string'||meaningVi.length>450)fail('Nghĩa tiếng Việt tối đa 450 ký tự mỗi mục.');
      const kind=target?.kind;
      const occurrence=target?.occurrence??1;
      if(!clue||!quote||!['synonym','antonym','paraphrase'].includes(kind)||!Number.isInteger(occurrence)||occurrence<1||occurrence>100)fail('Kiểm tra gợi ý, đáp án và lần xuất hiện của mục '+(index+1)+'.');
      let start=-1;
      for(let match=0;match<occurrence;match++){
        start=text.indexOf(quote,start+1);
        if(start===-1)fail('Không tìm thấy lần xuất hiện đã chọn của đáp án ở mục '+(index+1)+'.');
      }
      return {kind,clue,quote,occurrence,start,end:start+quote.length,meaningVi:meaningVi.trim(),contrast:validText(target.contrast,450)};
    });
    const sorted=[...targets].sort((a,b)=>a.start-b.start);
    if(sorted.some((item,index)=>index>0&&sorted[index-1].end>item.start))fail('Các vùng đáp án đang chồng lên nhau. Chọn vùng riêng cho từng mục.');
    return {title,book,test,passage,pdfPage,text,targets,count:targets.length,hintLimit,timeLimitMin};
  }

  function newLevel(body){
    return withVersion({...normalize(body),folder:validText(body.folder,120),studentLibrary:true,adminOwned:false},false);
  }

  function withVersion(level,published){
    return {...level,published,revision:id(),updatedAt:new Date().toISOString()};
  }

  async function rowById(levelId,teacher,reuse=false){
    if(typeof levelId!=='string'||!uuid.test(levelId))fail('Không tìm thấy bài Scanning Zone.',404);
    const cached=levelCache.get(levelId);
    if(reuse&&!teacher&&cached?.until>Date.now())return cached.value;
    const [row]=await db('wh_workspace','id=eq.'+prefix+levelId+'&select=data'+active+(teacher?'':published));
    if(!row?.data||row.data.deletedAt||(!teacher&&row.data.published!==true))fail('Không tìm thấy bài Scanning Zone.',404);
    const level=await passages.hydrate(db,row.data,'text',fail);
    if(!teacher)cacheRecord(levelCache,levelId,level,5000);
    return level;
  }

  async function replace(levelId,current,revision,changes){
    if(current.revision!==revision)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    const key='id=eq.'+prefix+levelId+active+'&data->>revision=eq.'+current.revision;
    const next=withVersion({playRevision:current.playRevision||current.revision,...changes},changes.published);
    const updated=await db('wh_workspace',key,'PATCH',{data:next});
    if(!updated.length)fail('Bài đã thay đổi. Mở lại bài trước khi lưu.',409);
    levelCache.delete(levelId);
    return next;
  }

  function cursor(user,levelId,level,index,run=id(),deadline=0){
    const payload=Buffer.from(JSON.stringify({levelId,revision:level.playRevision||level.revision,user:user.sub,index,run,deadline,until:Math.max(deadline||0,Date.now()+7_200_000)+30_000})).toString('base64url');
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

  async function useHint(run,index,limit,kind='paragraph'){
    if(!limit)fail('Bài này đã tắt tính năng khoanh vùng.',403);
    if(typeof run!=='string'||!uuid.test(run))fail('Mở lại bài để dùng tính năng khoanh vùng.',409);
    const key='scan-hints-'+run;
    const filter='id=eq.'+key;
    for(let retry=0;retry<5;retry++){
      const [row]=await db('wh_workspace',filter+'&select=data');
      const field=kind==='answer'?'answers':kind==='sentence'?'sentences':'used';
      const used=row?.data[field]??[];
      if(used.includes(index))return limit-used.length;
      if(used.length>=limit)fail(kind==='answer'?'Bạn đã dùng hết lượt hiện đáp án.':kind==='sentence'?'Bạn đã dùng hết lượt khoanh câu.':'Bạn đã dùng hết lượt khoanh vùng.',409);
      const data={...row?.data,[field]:[...used,index],revision:id()};
      const updated=row
        ?await db('wh_workspace',filter+'&data->>revision=eq.'+row.data.revision,'PATCH',{data})
        :await db('wh_workspace','','POST',{id:key,data},true);
      if(updated.length)return limit-data[field].length;
    }
    fail('Đang xử lý lượt khoanh vùng. Bạn thử lại nhé.',409);
  }

  async function scanProgress(b,state,user,level,target){
    const request=b.request??id();
    if(typeof state.run!=='string'||!uuid.test(state.run)||typeof request!=='string'||!uuid.test(request))fail('Mở lại bài để tiếp tục.',409);
    const key='scan-progress-'+state.run;
    const filter='id=eq.'+key;
    for(let retry=0;retry<5;retry++){
      const cached=progressCache.get(key);
      const previous=cached?.until>Date.now()&&cached.value.index===state.index
        ?cached.value:(await db('wh_workspace',filter+'&select=data'))[0]?.data;
      if(previous?.request===request)return previous.response;
      if(previous&&previous.index!==state.index)fail('Câu hỏi đã thay đổi. Hãy mở lại lượt chơi.',409);
      if(timedOut(state.deadline))fail('Đã hết thời gian làm bài.',409);
      const {start,end}=b;
      const correct=matchesSelection(level.text,target,start,end);
      const wrong=(previous?.wrong||0)+(correct?0:1);
      const index=state.index+Number(correct);
      const response={correct,wrong,completed:index===level.targets.length,...(correct?{...revealedTarget(target,state.index),cursor:cursor(user,b.id,level,index,state.run,state.deadline)}:{})};
      const data={...previous,index,wrong,response,request,revision:id(),userId:user.sub,name:String(user.displayName||String(user.email||'').split('@')[0]).slice(0,100),levelId:b.id,deadline:state.deadline||0,completed:index===level.targets.length,...(index===level.targets.length?{completedAt:Date.now()}: {})};
      const updated=previous
        ?await db('wh_workspace',filter+'&data->>revision=eq.'+previous.revision,'PATCH',{data})
        :await db('wh_workspace','','POST',{id:key,data},true);
      if(updated.length){cacheRecord(progressCache,key,data,10000);return response;}
      progressCache.delete(key);
    }
    fail('Đang xử lý câu trả lời. Bạn thử lại nhé.',409);
  }

  async function completedLevels(user,levels){
    const completed=new Set();
    const counts=new Map((levels||[]).map(level=>[level.id,[level.count,...(level.legacyCompletionCounts||[])]]));
    const owner='&data->>userId=eq.'+encodeURIComponent(user.sub);
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','or=(id.like.scan-progress-*,id.like.scan-player-*)'+owner+'&data->>completed=eq.true&select=levelId:data->>levelId&order=id&limit=200&offset='+offset);
      for(const row of rows)completed.add(row.levelId);
      if(rows.length<200)break;
    }

    // Legacy solo runs stored the account ID and level ID inside the last signed cursor.
    // Match each possible base64 alignment so the database returns only candidate runs for this account.
    const account=Buffer.from(user.sub);
    const candidates=[0,1,2].map(skip=>{
      const length=Math.floor((account.length-skip)/3)*3;
      return encodeURIComponent(account.subarray(skip,skip+length).toString('base64url'));
    });
    const filter=candidates.map(value=>'data->response->>cursor.like.*'+value+'*').join(',');
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.scan-progress-*&data->>userId=is.null&or=('+filter+')&select=id,index:data->index,cursor:data->response->>cursor&order=id&limit=200&offset='+offset);
      for(const row of rows){
        let state;
        try{
          const [payload]=row.cursor.split('.');
          state=JSON.parse(Buffer.from(payload,'base64url').toString());
        }catch{continue;}
        // The cursor is read from a server-written progress row, including expired runs.
        if(state?.user!==user.sub||row.id!=='scan-progress-'+state.run||state.index!==row.index||!(row.index>0))continue;
        if(!levels&&!counts.has(state.levelId)&&uuid.test(state.levelId)){
          const [level]=await db('wh_workspace','id=eq.'+prefix+state.levelId+'&select=count:data->count,legacyCompletionCounts:data->legacyCompletionCounts'+active);
          counts.set(state.levelId,level?[level.count,...(level.legacyCompletionCounts||[])]:[]);
        }
        if(counts.get(state.levelId)?.includes(row.index))completed.add(state.levelId);
      }
      if(rows.length<200)break;
    }
    return completed;
  }

  const rooms=require('./scanning-room.cjs')({db,auth,fail,id,sign,eq,rowById,useHint,hintRange,defaultHintLimit,consumeBudget,roomName});
  async function scanningZone(action,b,event,classContext){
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
      await ensureCatalog();
      const levels=[];
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.'+prefix+'*&select='+zoneColumns+(teacher?',ownerId:data->>ownerId':'')+active+(teacher?'':published+assigned)+'&order=data->>updatedAt.desc,id.desc&limit=200&offset='+offset);
        levels.push(...rows.map(row=>({...row,id:row.id.slice(prefix.length)})));
        if(rows.length<200)break;
      }
      if(teacher)return {levels};
      const completed=await completedLevels(user,levels);
      return {levels:levels.map(level=>({...level,completed:completed.has(level.id)}))};
    }
    if(action==='scanImport'){
      if(!Array.isArray(b.levels)||b.levels.length<1||b.levels.length>60)fail('Mỗi lần nhập từ 1 đến 60 bài.');
      if(b.release===true&&user.role!=='admin')fail('Chỉ admin có thể nhập, bảo vệ và giao bài trong một bước.',403);
      const records=b.levels.map(item=>{
        if(!item||typeof item.id!=='string'||!uuid.test(item.id))fail('Mã bài trong tệp nhập không hợp lệ.');
        const level={...newLevel(item),ownerId:user.sub};
        return {id:prefix+item.id,data:b.release===true?{...level,published:true,adminOwned:true}:level};
      });
      if(new Set(records.map(record=>record.id)).size!==records.length)fail('Tệp nhập có mã bài bị trùng.');
      const inserted=await db('wh_workspace','','POST',records,true);
      return {imported:inserted.length,existing:records.length-inserted.length};
    }
    if(action==='scanSave'&&b.id==null){
      const levelId=id();
      const level={...newLevel(b),ownerId:user.sub};
      await db('wh_workspace','','POST',{id:prefix+levelId,data:level},true);
      return {id:levelId,level};
    }
    const level=await rowById(b.id,teacher,action==='scanAnswer'||action==='scanHint');
    const hintLimit=level.hintLimit??defaultHintLimit;
    if(['scanSave','scanPublish','scanRename','scanAssign','scanDelete'].includes(action)&&user.role!=='admin'&&(level.adminOwned||level.ownerId&&level.ownerId!==user.sub))fail('Bài do người khác quản lý. Hãy tạo bản sao để chỉnh sửa.',403);
    if(action==='scanDuplicate'){
      const levelId=id();
      const copy={...newLevel({...level,title:(level.title.slice(0,110)+' (copy)'),hintLimit}),ownerId:user.sub};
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
      await db('wh_workspace','','POST',{id:'scan-invite-'+invite,data:{levelId:b.id,email,expiresAt:Date.now()+7*86400000}},true);
      return {invite};
    }
    if(action==='scanOpen'){
      if(classContext&&(level.playRevision||level.revision)!==classContext.revision)fail('Assigned activity has changed.',409);
      const timeLimitMin=level.timeLimitMin??0;
      if(teacher)return {level:{...level,hintLimit,timeLimitMin},previewHints:level.targets.map(target=>({
        paragraph:hintRange(level.text,target),sentence:sentenceRange(level.text,target),answer:answerRange(level.text,target),
      }))};
      if(b.invite!=null){
        if(typeof b.invite!=='string'||!uuid.test(b.invite))fail('Link cá nhân không hợp lệ.',404);
        const [invite]=await db('wh_workspace','id=eq.scan-invite-'+b.invite+'&select=data');
        if(invite?.data?.levelId!==b.id||invite.data.email!==user.email?.toLowerCase()||invite.data.revokedAt||invite.data.expiresAt&&invite.data.expiresAt<=Date.now())fail('Link này không hợp lệ hoặc đã hết hạn.',403);
      }
      const {title,book,test,passage,pdfPage,text,targets}=level;
      const serverNow=Date.now();
      const deadline=timeLimitMin?serverNow+timeLimitMin*60_000:0;
      await consumeBudget('scan-open:'+user.sub,120,3600);
      const run=classContext?.id||id();
      await db('wh_workspace','','POST',{id:'scan-progress-'+run,data:{index:0,wrong:0,userId:user.sub,name:String(user.displayName||String(user.email||'').split('@')[0]).slice(0,100),levelId:b.id,completed:false,createdAt:serverNow,deadline,revision:id()}},true);
      return {
        level:{title,book,test,passage,pdfPage,text,hintLimit,timeLimitMin,targets:targets.map(({kind,clue})=>({kind,clue}))},
        cursor:cursor(user,b.id,level,0,run,deadline),deadline,serverNow,
      };
    }
    if(action==='scanSave'){
      const normalized=normalize({...b,timeLimitMin:b.timeLimitMin??level.timeLimitMin},hintLimit);
      return {level:await replace(b.id,level,b.revision,{...level,...normalized,playRevision:id()})};
    }
    if(action==='scanPublish'){
      if(typeof b.published!=='boolean')fail('Trạng thái xuất bản không hợp lệ.');
      return {level:await replace(b.id,level,b.revision,{...level,hintLimit,playRevision:id(),published:b.published})};
    }
    if(action==='scanAnswer'||action==='scanHint'){
      if(teacher)fail('Dùng chế độ Preview để chơi thử.',403);
      const state=step(b.cursor,user,b.id,level);
      const target=level.targets[state.index];
      if(!target)fail('Bài này đã hoàn thành.',409);
      if(action==='scanHint'){
        if(timedOut(state.deadline))fail('Đã hết thời gian làm bài.',409);
        const kind=b.kind==='answer'?'answer':b.kind==='sentence'?'sentence':'paragraph';
        const remaining=await useHint(state.run,state.index,kind==='answer'?answerHintLimit:kind==='sentence'?sentenceHintLimit:hintLimit,kind);
        return {range:(kind==='answer'?answerRange:kind==='sentence'?sentenceRange:hintRange)(level.text,target),remaining};
      }
      const {start,end}=b;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>level.text.length)fail('Chọn một vùng hợp lệ trong bài đọc.');
      return scanProgress(b,state,user,level,target);
    }
    fail('Unknown action.',404);
  }

  scanningZone.completedLevels=completedLevels;
  return scanningZone;
};

