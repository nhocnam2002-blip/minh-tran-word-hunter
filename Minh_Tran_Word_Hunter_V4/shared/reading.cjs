'use strict';
const {parseTest,correctAt,publicQuestion,optionsFor,normalize,answerValue}=require('./reading-rules.cjs');
const {clientIp}=require('./security.cjs');
const passages=require('./passage-store.cjs');
const fullTests=require('./reading-full.cjs');
const {boardChanges}=require('./board-delta.cjs');

const sampleId='sample-garden';
const sample={
  id:sampleId,revision:'sample-1',title:'The Rooftop Garden',source:'Sample test · IELTS Academic Reading',
  minutes:12,published:true,protected:true,owner:'system',questionGroups:[],
  passage:'In 2018, the residents of a six-storey apartment building in Bristol turned an unused roof into a small garden. The project began when two neighbours noticed that the roof received sunlight for most of the day. Before planting, they asked an engineer to check how much weight the roof could carry. He recommended lightweight containers rather than deep beds filled with soil.\n\nAt first, the gardeners watered the plants with tap water. During their second summer, they installed a tank to collect rainwater from a nearby section of roof. The tank reduced the amount of tap water they used, although it was sometimes empty during long dry periods. Volunteers took turns checking the plants in the early morning.\n\nThe group initially expected the garden to be most useful as a source of fresh vegetables. In a survey after three years, however, most participants said the main benefit was meeting neighbours they had rarely spoken to. The residents now hold a monthly workshop for other buildings interested in starting similar projects.',
  questions:[
    {type:'tfng',prompt:'The building is in Bristol.',answers:['true'],hintParagraphs:'A',hintSentence:'In 2018, the residents of a six-storey apartment building in Bristol turned an unused roof into a small garden.',explanation:'The location is given in paragraph A.',
      reasoning:{meaning:'Tòa nhà nằm ở Bristol.',focus:'Tìm địa điểm của tòa nhà, không phải thời gian làm khu vườn.',evidenceMeaning:'Năm 2018, cư dân của một tòa chung cư sáu tầng ở Bristol biến một mái nhà không sử dụng thành khu vườn nhỏ.',comparison:'Cụm “a six-storey apartment building in Bristol” cho biết chính tòa nhà nằm ở Bristol. Đề hỏi đúng địa điểm này, nên hai ý trùng nhau.'},
      paraphrases:'The building ↔ a six-storey apartment building\nin Bristol ↔ in Bristol',distractors:'Năm 2018 là thời gian, không phải địa điểm. Không cần suy luận nơi ở của từng cư dân.'},
    {type:'tfng',prompt:'The engineer advised the residents to use deep beds.',answers:['false'],hintParagraphs:'A',hintSentence:'He recommended lightweight containers rather than deep beds filled with soil.',explanation:'He recommended lightweight containers.',
      reasoning:{meaning:'Kỹ sư khuyên cư dân dùng các luống đất sâu.',focus:'So sánh chính xác thứ mà kỹ sư khuyên nên dùng.',evidenceMeaning:'Ông đề xuất các chậu nhẹ thay vì các luống sâu chứa đất.',comparison:'“Recommended” nghĩa là khuyên dùng, giống “advised”. Nhưng vật được khuyên dùng là lightweight containers. “Rather than” cho thấy luống sâu là thứ không được khuyên dùng. Đề lại nói dùng luống sâu, nên hai ý trái ngược, không phải thiếu thông tin.'},
      paraphrases:'advised ↔ recommended\nuse deep beds ≠ lightweight containers rather than deep beds',distractors:'Thấy từ deep beds xuất hiện chưa đủ để chọn TRUE. Đọc từ nối rather than (thay vì) để thấy sự đối lập.'},
    {type:'tfng',prompt:'The engineer lived in the building.',answers:['not given'],hintParagraphs:'A',explanation:'The passage does not state where the engineer lived.',
      reasoning:{meaning:'Kỹ sư sống trong tòa nhà.',focus:'Tìm nơi ở của kỹ sư, không phải địa điểm ông đến kiểm tra.',comparison:'Đoạn A nói cư dân nhờ một kỹ sư kiểm tra mái nhà và kỹ sư đưa ra lời khuyên. Bài không cho biết ông là cư dân trong tòa nhà hay đến từ nơi khác. Vì vậy không đủ dữ kiện để khẳng định hoặc phủ định câu hỏi.'},
      paraphrases:'The engineer ↔ an engineer\nlived in the building ↔ Bài chỉ nói ông được nhờ kiểm tra mái nhà; không nêu nơi ở.',distractors:'Đừng suy ra kỹ sư sống ở đó chỉ vì ông đến kiểm tra. Bài cũng không nói ông sống ở nơi khác, vì thế không chọn FALSE.'},
    {type:'sentence-completion',prompt:'The tank was installed to collect ____.',answers:['rainwater'],limit:1,hintParagraphs:'B',hintSentence:'During their second summer, they installed a tank to collect rainwater from a nearby section of roof.',explanation:'The tank collected rainwater.',
      reasoning:{meaning:'Bể được lắp đặt để thu gom ____.',focus:'Tìm thứ được bể thu gom, tức mục đích của việc lắp bể.',grammar:'Sau collect (thu gom) cần một cụm danh từ làm tân ngữ. Chỉ được điền tối đa một từ.',evidenceMeaning:'Vào mùa hè thứ hai, họ lắp một bể để thu gom nước mưa từ phần mái nhà gần đó.',comparison:'Đề đổi câu chủ động “they installed a tank” thành câu bị động “the tank was installed”. Cả hai đều nói mục đích là collect rainwater, nên lấy nguyên từ rainwater trong bài.'},
      paraphrases:'the tank was installed ↔ they installed a tank\nto collect ↔ to collect',distractors:'Tap water được nhắc đến vì trước đó họ tưới cây bằng nước máy. Mục đích của bể mới là thu nước mưa, không phải nước máy.'},
    {type:'sentence-completion',prompt:'The residents now run a monthly ____.',answers:['workshop'],limit:1,hintParagraphs:'C',hintSentence:'The residents now hold a monthly workshop for other buildings interested in starting similar projects.',explanation:'They hold a monthly workshop.',
      reasoning:{meaning:'Cư dân hiện tổ chức một ____ hằng tháng.',focus:'Tìm hoạt động được tổ chức mỗi tháng.',grammar:'A monthly ____ là cụm danh từ: a + monthly (hằng tháng) + danh từ đếm được số ít. Giới hạn một từ.',evidenceMeaning:'Cư dân hiện tổ chức một buổi hướng dẫn hằng tháng cho các tòa nhà khác muốn bắt đầu những dự án tương tự.',comparison:'Run và hold ở đây đều mang nghĩa tổ chức. Cụm thời gian monthly và chủ thể residents trùng khớp. Danh từ sau monthly trong bài là workshop, đúng nghĩa buổi hướng dẫn và vừa giới hạn một từ.'},
      paraphrases:'run ↔ hold\na monthly workshop ↔ a monthly workshop',distractors:'Survey là khảo sát sau ba năm, không phải hoạt động hằng tháng. Không thêm monthly vào đáp án vì từ này đã có trong đề.'}
  ].map((q,i)=>({limit:0,options:[],room:'Room '+(i+1),...q})),
  chestMessage:'You escaped the rooftop garden!',
};

const day=24*60*60*1000;
const identifier=/^[a-zA-Z0-9_-]{1,100}$/;
const modeValid=mode=>mode==='studio'||mode==='escape';
const titleInfo=test=>({id:test.id,title:test.title,source:test.source,minutes:test.minutes,count:test.count??test.questions.length,
  published:test.published,protected:test.protected,owner:test.owner,revision:test.revision,reviewRequired:test.reviewRequired===true});
const testView=(test,review=false)=>({...titleInfo(test),passage:test.passage,questionGroups:test.questionGroups,
  chestMessage:review?test.chestMessage:'',questions:test.questions.map(q=>publicQuestion(q,test.questionGroups,review))});

module.exports=function createReading({db,auth,fail,id,sign,eq,env={},consumeBudget,roomName=async (_,name)=>name}){
  const historicalCache=new Map();
  const subject=user=>user.sub||user.sid;
  const actorName=user=>String(user.displayName||String(user.email||'Teacher').split('@')[0]).slice(0,100);
  const key=(kind,value)=>{
    if(typeof value!=='string'||!identifier.test(value))fail('Invalid Reading identifier.',400);
    return 'reading-'+kind+'-'+value;
  };
  const getRaw=async(kind,value)=>(await db('wh_workspace','id=eq.'+key(kind,value)+'&select=data'))[0]?.data;
  const get=async(kind,value)=>{
    const record=await getRaw(kind,value);
    return ['test','revision'].includes(kind)?passages.hydrate(db,record,'passage',fail):record;
  };
  async function compactTest(data){
    const {passage,...rest}=data;
    const passageRef=await passages.store(db,passage);
    return {...rest,passageRef};
  }
  async function insert(kind,value,data){
    const stored=['test','revision'].includes(kind)?await compactTest(data):data;
    return (await db('wh_workspace','','POST',{id:key(kind,value),data:stored},true)).length>0;
  }
  async function update(kind,value,old,next){
    const data={...next,revision:id()};
    const stored=['test','revision'].includes(kind)?await compactTest(data):data;
    const rows=await db('wh_workspace','id=eq.'+key(kind,value)+'&data->>revision=eq.'+old.revision,'PATCH',{data:stored});
    if(!rows.length)fail('This record changed. Refresh and try again.',409);
    return data;
  }
  async function list(kind,query=''){
    const result=[];
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.reading-'+kind+'*&select=data&order=id&limit=200&offset='+offset+query);
      result.push(...rows.map(row=>row.data));
      if(rows.length<200)return result;
    }
  }
  async function libraryMetadata(teacher){
    const tests=[];
    const columns='testId:data->>id,title:data->>title,source:data->>source,minutes:data->minutes,count:data->count,published:data->published,protected:data->protected,owner:data->>owner,revision:data->>revision,reviewRequired:data->reviewRequired';
    for(let offset=0;;offset+=200){
      const rows=await db('wh_workspace','id=like.reading-test-*&select='+columns+'&data->>deletedAt=is.null'+
        (teacher?'':'&data->>published=eq.true')+'&order=id&limit=200&offset='+offset);
      tests.push(...rows.map(({testId,...metadata})=>({...metadata,id:testId})));
      if(rows.length<200)return tests;
    }
  }
  const current=async testId=>testId===sampleId?sample:await get('test',testId);
  async function requireTest(testId,user,editable=false){
    const test=await current(testId);
    if(!test||test.deletedAt)fail('Test not found.',404);
    if(editable&&(test.id===sampleId||user.role!=='admin'&&(test.protected||test.owner!==subject(user))))fail('Duplicate this test to edit your own version.',403);
    if(user.role==='student'&&!test.published)fail('Test not published.',404);
    return test;
  }
  async function snapshot(test){
    if(test.id===sampleId)return;
    await insert('revision',test.id+'-'+test.revision,test);
  }
  async function historical(testId,revision){
    if(testId===sampleId&&revision===sample.revision)return sample;
    const key=testId+'-'+revision;
    if(historicalCache.has(key))return historicalCache.get(key);
    let test=await get('revision',testId+'-'+revision);
    if(!test)fail('Test version unavailable.',409);
    if(test.parts&&testId.startsWith('full-')){
      const sections=await Promise.all(test.parts.map(part=>historical(part.id,part.revision)));
      test=fullTests.combine(test,sections);
    }
    if(historicalCache.size>=32)historicalCache.delete(historicalCache.keys().next().value);
    historicalCache.set(key,test);
    return test;
  }
  const roomStatus=room=>room.closed||Date.now()>=room.expiresAt||room.deadline&&Date.now()>=room.deadline?'finished':room.startedAt?'active':'waiting';
  const publicRoom=room=>({id:room.id,title:room.title,mode:room.mode,status:roomStatus(room),count:room.count,minutes:room.minutes??0,deadline:room.deadline||0,startedAt:room.startedAt||0});
  async function requireRoom(roomId){
    const room=await get('room',roomId);
    if(!room)fail('Room not found.',404);
    return room;
  }
  const tokenFor=attempt=>attempt.id+'.'+sign('reading-guest:'+attempt.id+':'+attempt.roomId);
  async function ownAttempt(body,user){
    const attempt=await get('attempt',body.attemptId);
    if(!attempt)fail('Attempt not found.',404);
    if(attempt.removedAt)fail('Your teacher removed you from this room.',403);
    if(attempt.userId){
      if(!user||subject(user)!==attempt.userId)fail('This attempt belongs to another account.',403);
    }else if(typeof body.guestToken!=='string'||!eq(body.guestToken,tokenFor(attempt)))fail('Join this room first.',403);
    return attempt;
  }
  function deadlineFor(attempt,room){
    if(!room)return attempt.deadline||0;
    const deadline=Math.min(room.deadline||Infinity,room.closed||Infinity);
    return Number.isFinite(deadline)?deadline:0;
  }
  function resultFor(test,attempt){
    const items=test.questions.map((q,i)=>({number:i+1,prompt:q.prompt,answer:attempt.answers[i]||'',
      correct:correctAt(test,attempt.answers,i),expected:q.answers,explanation:q.explanation||''}));
    const score=items.filter(q=>q.correct).length;
    return {score,total:items.length,accuracy:Math.round(100*score/items.length),items,wrong:attempt.wrong||0,seconds:Math.max(0,Math.floor(((attempt.submittedAt||Date.now())-(attempt.startedAt||attempt.createdAt))/1000))};
  }
  function attemptMetadata(attempt){
    return {id:attempt.id,testId:attempt.testId,title:attempt.title,mode:attempt.mode,roomId:attempt.roomId,name:attempt.roomName||attempt.name,
      createdAt:attempt.createdAt,updatedAt:attempt.updatedAt,submittedAt:attempt.submittedAt||0,score:attempt.score||0,count:attempt.count,
      cleared:attempt.index||0,correct:attempt.correct||0,wrong:attempt.wrong||0,answered:attempt.answers.filter(Boolean).length};
  }
  async function state(attempt,room=null,test=null){
    room=room||(attempt.roomId?await requireRoom(attempt.roomId):null);
    const status=room?roomStatus(room):'active';
    test=test||await historical(attempt.testId,attempt.testRevision);
    const deadline=deadlineFor(attempt,room);
    const expired=Boolean(deadline&&Date.now()>=deadline);
    const finished=Boolean(attempt.submittedAt)||status==='finished'||expired;
    const meta=attemptMetadata(attempt);
    const result=finished?resultFor(test,attempt):null;
    if(status==='waiting')return {attempt:meta,room:publicRoom(room),status};
    const activeQuestion=attempt.mode==='escape'?test.questions[attempt.index]:null;
    const view=test.sections?{...titleInfo(test),sections:test.sections.map(section=>testView(section,finished))}:testView(test,finished);
    // The prize belongs to the completed run, never to a timeout or an early room closure.
    const escaped=attempt.mode==='escape'&&finished&&test.questions.length>0&&attempt.index===test.questions.length&&result.score===test.questions.length;
    view.chestMessage=escaped?(room?.chestMessage||test.chestMessage||'You escaped! Well done.'):'';
    if(attempt.mode==='escape'&&!finished){
      view.questions=view.questions.map((q,i)=>i<=attempt.index?q:{type:q.type,room:q.room});
      if(activeQuestion){
        const q=view.questions[attempt.index];
        q.hintParagraphs=attempt.questionWrong>=2?activeQuestion.hintParagraphs||'':'';
        q.hintSentence=attempt.questionWrong>=3?activeQuestion.hintSentence||'':'';
        // For tests that only include a verified sentence, reveal its paragraph first.
        if(attempt.questionWrong>=2&&!q.hintParagraphs&&activeQuestion.hintSentence){
          const pos=test.passage.indexOf(activeQuestion.hintSentence);
          if(pos>=0)q.hintBlock=test.passage.slice(0,pos).split(/\n\s*\n/).length-1;
        }
        q.eliminated=attempt.rewards?.cut===attempt.index?attempt.rewards.cutOption:'';
      }
    }
    return {attempt:meta,test:view,...(attempt.full?{full:attempt.full,marks:attempt.marks,revision:attempt.revision}:{}),room:room?publicRoom(room):null,status:finished?'finished':status,deadline,serverNow:Date.now(),
      answers:attempt.answers,currentQuestion:attempt.currentQuestion??0,index:attempt.index||0,wrong:attempt.wrong||0,questionWrong:attempt.questionWrong||0,lockedUntil:attempt.lockedUntil||0,
      notes:attempt.notes||'',annotations:attempt.annotations||[],teacherNote:attempt.teacherNote||'',teacherMarks:attempt.teacherMarks||[],
      rewards:attempt.rewards||{},result};
  }
  function makeAttempt(test,user,mode,room=null,attemptId=id(),name){
    const now=Date.now();
    return {id:attemptId,revision:id(),userId:user?subject(user):null,actorRole:user?.role||'guest',name:name||actorName(user),mode,roomId:room?.id||null,
      testId:test.id,testRevision:test.revision,title:test.title,count:test.questions.length,createdAt:now,updatedAt:now,
      startedAt:room?.startedAt||now,deadline:room?0:test.minutes?now+test.minutes*60_000:0,submittedAt:0,
      answers:Array(test.questions.length).fill(''),...(mode==='escape'?{missedQuestions:[]}:{}),index:0,correct:0,wrong:0,questionWrong:0,rewards:{},lockedUntil:0,annotations:[]};
  }
  async function finish(attempt,test,room,reason='completed'){
    const score=resultFor(test,attempt).score;
    return update('attempt',attempt.id,attempt,{...attempt,score,correct:score,finishReason:reason,startedAt:room?.startedAt||attempt.startedAt,submittedAt:Math.min(Date.now(),deadlineFor(attempt,room)||Infinity),updatedAt:Date.now()});
  }
  const hostAllowed=(room,user)=>user&&user.role!=='student'&&(room.owner===subject(user)||user.role==='admin');
  // Review a frozen test revision; class correction never sends the answer key or written explanation.
  function reviewSource(test,scope){
    const parts=typeof scope==='string'?scope.match(/^([qg]):(\d+):(prompt|content|option)(?::(\d+))?$/):null;
    if(!parts)return null;
    const [,kind,index,field,option]=parts,i=Number(index);
    if(kind==='q'){
      const q=test.questions[i];
      if(!q)return null;
      if(field==='prompt'&&option===undefined)return q.prompt;
      if(field==='option'&&option!==undefined)return optionsFor(q,test.questionGroups)[Number(option)]?.label??null;
    }else{
      const group=test.questionGroups[i];
      if(!group)return null;
      if(field==='content'&&option===undefined)return group.content||'';
      if(field==='option'&&option!==undefined)return group.options?.[Number(option)]??null;
    }
    return null;
  }
  function reviewRange(value,source){
    if(!value||typeof source!=='string'||!Number.isInteger(value.start)||!Number.isInteger(value.end)||
      value.start<0||value.end>source.length||value.end<=value.start||value.end-value.start>500||!source.slice(value.start,value.end).trim())fail('Select a valid phrase of up to 500 characters.',400);
    return {start:value.start,end:value.end,text:source.slice(value.start,value.end)};
  }
  function parseReviewHighlights(test,input){
    if(!Array.isArray(input)||input.length>200)fail('A room can contain up to 200 highlights.',400);
    return input.map(mark=>{
      const scope=mark?.scope;
      if(typeof scope!=='string'||scope.length>80)fail('Invalid highlight.',400);
      const {start,end}=reviewRange(mark,scope==='passage'?test.passage:reviewSource(test,scope));
      return {scope,start,end};
    });
  }
  function parseReviewNotes(test,input){
    if(!Array.isArray(input)||input.length>100)fail('A room can contain up to 100 vocabulary notes.',400);
    const ids=new Set();
    return input.map(note=>{
      if(!note||typeof note.id!=='string'||!identifier.test(note.id)||ids.has(note.id)||!Number.isInteger(note.color)||note.color<0||note.color>11)fail('Invalid vocabulary pair.',400);
      ids.add(note.id);
      const scope=note.question?.scope;
      if(typeof note.vi!=='string'||note.vi.length>500)fail('Invalid vocabulary note.',400);
      const word=note.kind==='word';
      if(word?Boolean(note.question)===Boolean(note.passage):!note.question||!note.passage)fail('Select one word or a complete pair.',400);
      const result={id:note.id,color:note.color,vi:note.vi.trim()};
      if(word)result.kind='word';
      if(note.question){
        if(typeof scope!=='string'||scope.length>80)fail('Invalid question phrase.',400);
        result.question={scope,...reviewRange(note.question,reviewSource(test,scope))};
      }
      if(note.passage)result.passage=reviewRange(note.passage,test.passage);
      return result;
    });
  }
  async function analyzeRoom(room,test){
    const attempts=(await list('attempt','&data->>roomId=eq.'+encodeURIComponent(room.id))).filter(attempt=>attempt.roomId===room.id&&attempt.mode===room.mode&&!attempt.removedAt&&(room.mode==='escape'||attempt.userId));
    const responseCounts=test.questions.map(()=>new Map());
    const students=attempts.map(attempt=>{
      const end=Math.min(attempt.submittedAt||Infinity,deadlineFor(attempt,room)||room.expiresAt);
      const result=resultFor(test,{...attempt,startedAt:room.startedAt||attempt.startedAt,submittedAt:end});
      const statuses=result.items.map((item,index)=>{
        if(room.mode==='escape'&&(attempt.missedQuestions?.includes(index)||index===attempt.index&&attempt.questionWrong>0))return 'incorrect';
        return item.correct?'correct':String(item.answer).trim()?'incorrect':'unanswered';
      });
      statuses.forEach((status,index)=>{
        if(status!=='incorrect'||room.mode==='escape')return;
        const q=test.questions[index],raw=result.items[index].answer;
        const value=answerValue(q,raw,test.questionGroups)||normalize(raw);
        const counts=responseCounts[index];
        counts.set(value,(counts.get(value)||0)+1);
      });
      return {id:attempt.id,name:attempt.roomName||attempt.name,score:result.score,seconds:result.seconds,statuses,
        answered:statuses.filter(status=>status!=='unanswered').length};
    }).sort((a,b)=>b.score-a.score||a.seconds-b.seconds||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    students.forEach((student,i)=>{student.rank=i&&students[i-1].score===student.score?students[i-1].rank:i+1;});
    const total=students.length;
    const questions=test.questions.map((q,index)=>{
      const incorrect=students.filter(student=>student.statuses[index]==='incorrect').length;
      const unanswered=students.filter(student=>student.statuses[index]==='unanswered').length;
      const wrong=incorrect+unanswered;
      const responses=[...responseCounts[index]].sort(([a,ac],[b,bc])=>bc-ac||a.localeCompare(b));
      const tied=responses.filter(([,count])=>count===responses[0]?.[1]);
      const choices=optionsFor(q,test.questionGroups);
      const label=value=>q.type==='multiple-answers'?value.split(',').map(part=>choices.find(choice=>choice.value===part)?.label||part).join(' / '):choices.find(choice=>choice.value===value)?.label||value;
      const commonWrong=tied.slice(0,5).map(([value,count])=>({answer:label(value),count}));
      return {index,number:q.originalNumber||index+1,total,correct:total-wrong,wrong,incorrect,unanswered,commonWrong,otherTiedWrong:Math.max(0,tied.length-5),
        rate:total?Math.round(wrong*10000/total)/100:null,
        severity:!total?'empty':wrong*100>=80*total?'high':wrong*100>=50*total?'orange':wrong*100>=20*total?'medium':'low'};
    });
    return {students,questions,legacyEscape:room.mode==='escape'&&attempts.some(a=>!Array.isArray(a.missedQuestions)&&a.wrong>(a.questionWrong||0)||a.legacyMisses===true)};
  }

  const liveVoice=voice=>voice?.expiresAt>Date.now()?voice:null;
  async function voiceConfig(){
    if(env.TURN_KEY_ID&&env.TURN_KEY_API_TOKEN){
      try{
        const response=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(env.TURN_KEY_ID)+'/credentials/generate-ice-servers',{
          method:'POST',headers:{Authorization:'Bearer '+env.TURN_KEY_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({ttl:3600})
        });
        if(response.ok){const config=await response.json();if(Array.isArray(config.iceServers)&&config.iceServers.length)return {iceServers:config.iceServers};}
      }catch{} // Direct connections still work if the optional relay service is temporarily unavailable.
    }
    return {iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]};
  }
  const validSdp=value=>typeof value==='string'&&value.startsWith('v=0')&&value.length<=128000;
  const startFull=fullTests.create({requireTest,snapshot,makeAttempt,insert,db,key,hash:passages.hash,fail,state});
  const publicActions=new Set(['readingRoomInfo','readingJoin','readingState','readingAnswer','readingReward','readingRank','readingLive','readingAnnotate']);
  return async function reading(action,b,event,classContext){
    const authorization=event.headers?.authorization||event.headers?.Authorization;
    const user=publicActions.has(action)&&!authorization?null:await auth.requireUser(event,['teacher','admin','student']);
    const teacher=Boolean(user&&user.role!=='student');
    const requireTeacher=()=>{if(!teacher)fail('Teacher access required.',403);};
    if(action==='readingList'){
      if(!user)fail('Sign in to access the Reading library.',401);
      const tests=[titleInfo(sample),...await libraryMetadata(teacher)];
      if(teacher)return {tests};
      const modesByTest=new Map();
      const fields='testId:data->>testId,mode:data->>mode,submittedAt:data->submittedAt,index:data->index,count:data->count';
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.reading-attempt-*&data->>userId=eq.'+encodeURIComponent(subject(user))+'&select='+fields+'&order=id&limit=200&offset='+offset);
        for(const row of rows){
          const completed=row.mode==='studio'?row.submittedAt>0:row.mode==='escape'&&row.count>0&&row.index>=row.count;
          if(!completed)continue;
          if(!modesByTest.has(row.testId))modesByTest.set(row.testId,new Set());
          modesByTest.get(row.testId).add(row.mode);
        }
        if(rows.length<200)break;
      }
      return {completedPapers:[...modesByTest.keys()].filter(k=>k?.startsWith('full-')),tests:tests.map(test=>({...test,completedModes:[...(modesByTest.get(test.id)||[])]}))};
    }
    if(action==='readingGet'){
      const test=await requireTest(b.id,user);
      return {test:testView(test,teacher)};
    }
    if(action==='readingImportCam'||action==='readingImportVol'){
      const isVol=action==='readingImportVol';
      if(user?.role!=='admin')fail('Admin access required.',403);
      if(!Array.isArray(b.tests)||b.tests.length<1||b.tests.length>4)fail('Import between one and four tests per request.');
      const replaceReviewedDrafts=isVol&&b.replaceReviewedDrafts===true;
      await consumeBudget('reading-cam-import:'+subject(user),40,3600);
      const catalog=require('./scanning-cam-catalog.json');
      const prepared=b.tests.map(raw=>{
        const match=isVol?String(raw.id||'').match(/^vol(\d+)-t(\d+)-p([123])$/):null;
        const source=isVol?(match?{book:Number(match[1]),test:Number(match[2]),passage:Number(match[3]),text:raw.passage}:null):catalog.find(entry=>entry.id===raw.passageRef);
        if(!source||(!isVol&&raw.id!=='cam'+source.book+'-t'+source.test+'-p'+source.passage))fail('Passage reference does not match the test.');
        if(isVol&&(!source.book||!source.test||!raw.source?.startsWith('VOL '+source.book+' · Test '+source.test+' · Passage '+source.passage)))fail('Invalid VOL source.');
        const parsed=parseTest({...raw,passage:source.text},fail);
        const expected=source.passage===3?14:13;
        const start=source.passage===1?1:source.passage===2?14:27;
        if(parsed.questions.length!==expected||parsed.questions.some((q,i)=>q.originalNumber!==start+i))fail('Incomplete question numbering for '+raw.id);
        const verified=parsed.questions.every(q=>q.reviewStatus==='verified'&&q.explanation&&q.paraphrases&&q.distractors&&q.hintSentence);
        if(replaceReviewedDrafts&&!verified)fail('Review all answers before replacing draft '+raw.id+'.');
        return {...parsed,id:raw.id,revision:id(),owner:subject(user),published:verified&&b.publishVerified===true,protected:true,reviewRequired:!verified,updatedAt:Date.now()};
      });
      const results=[];
      for(const test of prepared){
        const existing=await current(test.id);
        if(existing){
          if(!replaceReviewedDrafts||existing.published||!existing.reviewRequired||existing.source!==test.source){
            results.push({id:test.id,existing:true});
            continue;
          }
          await snapshot(existing);
          const revised=await update('test',test.id,existing,{...existing,...test,owner:existing.owner,protected:existing.protected});
          await snapshot(revised);
          results.push({id:test.id,updated:true,published:revised.published});
          continue;
        }
        if(replaceReviewedDrafts)fail('Draft not found: '+test.id,404);
        await snapshot(test);
        const created=await insert('test',test.id,test);
        if(created&&!isVol){
          const source=catalog.find(entry=>entry.id===b.tests.find(raw=>raw.id===test.id).passageRef);
          const [row]=await db('wh_workspace','id=eq.scan-level-'+source.id+'&select=data');
          if(row?.data?.text===test.passage&&row.data.revision&&!row.data.deletedAt){
            const {text,...rest}=row.data;
            await db('wh_workspace','id=eq.scan-level-'+source.id+'&data->>revision=eq.'+encodeURIComponent(rest.revision),'PATCH',{data:{...rest,passageRef:passages.hash(text)}});
          }
        }
        results.push({id:test.id,created,reviewRequired:test.reviewRequired});
      }
      return {results};
    }
    if(action==='readingSave'){
      requireTeacher();
      const parsed=parseTest(b.test,fail);
      if(!b.id){
        const test={...parsed,id:id(),revision:id(),owner:subject(user),published:false,protected:false,updatedAt:Date.now()};
        await snapshot(test);
        if(!await insert('test',test.id,test))fail('Could not create test.',409);
        return {test:testView(test,true)};
      }
      const test=await requireTest(b.id,user,true);
      if(test.revision!==b.revision)fail('The test has changed. Reopen it.',409);
      // Store the existing version before editing; active attempts use this immutable revision.
      await snapshot(test);
      const next=await update('test',test.id,test,{...test,...parsed,updatedAt:Date.now()});
      await snapshot(next);
      return {test:testView(next,true)};
    }
    if(action==='readingManage'){
      requireTeacher();
      const test=await requireTest(b.id,user,b.operation!=='duplicate');
      if(b.operation==='duplicate'){
        const created={...test,id:id(),revision:id(),owner:subject(user),title:test.title.slice(0,140)+' (copy)',published:false,protected:false,count:test.questions.length};
        await snapshot(created);
        if(!await insert('test',created.id,created))fail('Could not duplicate test.',409);
        return {test:testView(created,true)};
      }
      if(test.revision!==b.revision)fail('Refresh the library before editing.',409);
      if(!['publish','protect','delete'].includes(b.operation))fail('Invalid action.');
      if(b.operation==='protect'&&user.role!=='admin')fail('Admin access required.',403);
      const changes=b.operation==='publish'?{published:b.value===true}:b.operation==='protect'?{protected:b.value===true}:{published:false,deletedAt:Date.now()};
      const next=await update('test',test.id,test,{...test,...changes,updatedAt:Date.now()});
      await snapshot(next);
      return {test:titleInfo(next)};
    }
    if(action==='readingFullStart')return startFull(b,user,classContext);
    if(action==='readingStart'){
      if(!user||!modeValid(b.mode))fail('Choose a valid Reading mode.');
      const currentTest=await requireTest(b.id,user);
      const test=classContext&&classContext.revision!==currentTest.revision?await historical(b.id,classContext.revision):currentTest;
      await snapshot(test);
      const attempt=makeAttempt(test,user,b.mode,null,classContext?.id||id());
      if(!await insert('attempt',attempt.id,attempt))fail('Could not start test.',409);
      return state(attempt,null,test);
    }
    if(action==='readingHistory'){
      if(!user)fail('Sign in first.',401);
      const rows=await list('attempt','&data->>userId=eq.'+encodeURIComponent(subject(user)));
      return {attempts:rows.filter(attempt=>attempt.userId===subject(user)).map(attemptMetadata).sort((a,b)=>b.createdAt-a.createdAt)};
    }
    if(action==='readingCreateRoom'){
      requireTeacher();
      if(!modeValid(b.mode))fail('Invalid room mode.');
      const test=await requireTest(b.id,user);
      if(!test.published)fail('Publish the test before opening a room.');
      await snapshot(test);
      const room={id:id(),revision:id(),owner:subject(user),mode:b.mode,testId:test.id,testRevision:test.revision,
        title:test.title,count:test.questions.length,minutes:test.minutes,createdAt:Date.now(),expiresAt:Date.now()+day};
      if(!await insert('room',room.id,room))fail('Could not create room.',409);
      return {room:publicRoom(room)};
    }
    if(action==='readingRooms'){
      requireTeacher();
      const rooms=await list('room');
      return {rooms:rooms.filter(room=>hostAllowed(room,user)).sort((a,b)=>b.createdAt-a.createdAt).map(publicRoom)};
    }
    if(action==='readingProgressOverview'){
      requireTeacher();
      const offset=b.offset??0;
      if(!modeValid(b.mode)||!Number.isSafeInteger(offset)||offset<0)fail('Invalid progress page.');
      const fields='attemptId:data->>id,userId:data->>userId,actorRole:data->>actorRole,roomId:data->>roomId,testId:data->>testId,testRevision:data->>testRevision,title:data->>title,name:data->>name,count:data->count,createdAt:data->createdAt,startedAt:data->startedAt,submittedAt:data->submittedAt,deadline:data->deadline,answers:data->answers,index:data->index,wrong:data->wrong,removedAt:data->removedAt';
      const rows=await db('wh_workspace','id=like.reading-attempt-*&data->>mode=eq.'+b.mode+'&select='+fields+'&order=id&limit=100&offset='+offset);
      const attempts=[],roomCache=new Map(),testCache=new Map();
      for(const a of rows){
        if(a.removedAt||['teacher','admin'].includes(a.actorRole))continue;
        let room=null;
        if(a.roomId){
          if(!roomCache.has(a.roomId))roomCache.set(a.roomId,await get('room',a.roomId));
          room=roomCache.get(a.roomId);
          if(!room||!hostAllowed(room,user)||!room.startedAt)continue;
        }
        let test;
        try{
          const key=a.testId+':'+a.testRevision;
          if(!testCache.has(key))testCache.set(key,await historical(a.testId,a.testRevision));
          test=testCache.get(key);
        }catch{continue;}
        if(!room&&user.role!=='admin'&&test.owner!==subject(user))continue;
        const answers=Array.isArray(a.answers)?a.answers:[],total=test.questions.length;
        const done=b.mode==='escape'?Math.min(total,Number(a.index)||0):answers.filter(value=>String(value||'').trim()).length;
        const correct=b.mode==='escape'?done:test.questions.filter((q,i)=>answers[i]&&correctAt(test,answers,i)).length;
        const deadline=deadlineFor(a,room),expired=deadline&&Date.now()>=deadline;
        const status=b.mode==='escape'&&done===total?'Completed':
          a.submittedAt?(deadline&&a.submittedAt>=deadline?(room?.closed?'Ended':'Time expired'):'Completed'):
          expired?(room?.closed?'Ended':'Time expired'):room&&roomStatus(room)==='finished'?'Ended':'In progress';
        attempts.push({id:a.attemptId,mode:b.mode,gameId:b.mode+':'+a.testId,title:a.title||test.title,name:a.name||'Guest',started:room?.startedAt||a.startedAt||a.createdAt,total,done,correct,wrong:b.mode==='escape'?Number(a.wrong)||0:Math.max(0,(status==='In progress'?done:total)-correct),status});
      }
      return {attempts,next:rows.length===100?offset+100:null};
    }
    if(action==='readingLiveResults'){
      requireTeacher();
      const rooms=(await list('room','&data->>mode=eq.studio'+(user.role==='admin'?'':'&data->>owner=eq.'+encodeURIComponent(subject(user))))).filter(room=>room.mode==='studio'&&hostAllowed(room,user));
      const roomMap=new Map(rooms.map(room=>[room.id,room]));
      const results=[];
      for(let offset=0;offset<rooms.length;offset+=30){
        const ids=rooms.slice(offset,offset+30).map(room=>room.id).join(',');
        const attempts=await list('attempt','&data->>roomId=in.('+ids+')&data->>mode=eq.studio');
        for(const attempt of attempts){
          const room=roomMap.get(attempt.roomId);
          if(!room||attempt.removedAt||!attempt.userId||!attempt.submittedAt&&roomStatus(room)!=='finished')continue;
          const test=await historical(room.testId,room.testRevision);
          const end=attempt.submittedAt||deadlineFor(attempt,room)||room.expiresAt;
          const result=resultFor(test,{...attempt,startedAt:room.startedAt||attempt.startedAt,submittedAt:end});
          const meta=attemptMetadata(attempt);
          results.push({...meta,submittedAt:end,score:result.score,accuracy:result.accuracy,seconds:result.seconds,wrong:meta.answered-result.score});
        }
      }
      return {results:results.sort((a,b)=>b.submittedAt-a.submittedAt)};
    }
    if(action==='readingRoomInfo')return {room:publicRoom(await requireRoom(b.roomId))};
    if(action==='readingJoin'){
      const room=await requireRoom(b.roomId);
      if(!user&&room.mode!=='escape')fail('Sign in with Reasy to join Reading Studio.',401);
      if(!user&&(typeof b.name!=='string'||!b.name.trim()||b.name.length>50))fail('Enter a nickname.');
      const attemptId=user?sign('reading-room:'+room.id+':'+subject(user)):id();
      let attempt=await get('attempt',attemptId);
      if(attempt?.removedAt)fail('Your teacher removed you from this room.',403);
      if(!attempt){
        if(roomStatus(room)==='finished')fail('This room is closed to new players.',409);
        await consumeBudget('reading-join:'+room.id+':'+clientIp(event),600,300);
        await consumeBudget('reading-room-capacity:'+room.id,250,86400);
        const test=await historical(room.testId,room.testRevision);
        attempt=makeAttempt(test,user,room.mode,room,attemptId,user?undefined:b.name.trim());
        attempt.roomName=await roomName(user,attempt.name);
        if(!await insert('attempt',attempt.id,attempt))attempt=await get('attempt',attemptId);
      }
      if(attempt.removedAt)fail('Your teacher removed you from this room.',403);
      if(!attempt.submittedAt&&roomStatus(room)==='finished')attempt=await finish(attempt,await historical(room.testId,room.testRevision),room);
      return {...await state(attempt,room),...(!user?{guestToken:tokenFor(attempt)}:{})};
    }
    if(['readingVoiceStart','readingVoiceHost','readingVoiceStop','readingVoiceConfig','readingVoiceAnswer','readingVoiceRequest','readingVoicePermission'].includes(action)){
      const attempt=await get('attempt',b.attemptId);
      if(!attempt?.roomId||attempt.mode!=='studio'||attempt.removedAt)fail('An active Studio attempt is required.',404);
      const room=await requireRoom(attempt.roomId);
      const host=hostAllowed(room,user),learner=user&&subject(user)===attempt.userId;
      if(!host&&!learner)fail('This learner is not available to you.',403);
      const prior=await get('voice',attempt.id),voice=liveVoice(prior);
      if(action==='readingVoiceStop'){
        if(!host)fail('Teacher access required.',403);
        if(voice&&voice.sessionId===b.sessionId)await update('voice',attempt.id,prior,{...prior,expiresAt:0});
        return {ok:true};
      }
      if(attempt.submittedAt||roomStatus(room)!=='active')fail('The Reading session has ended.',409);
      if(action==='readingVoiceConfig')return voiceConfig();
      if(action==='readingVoiceStart'){
        if(!host||!validSdp(b.offer))fail('A teacher and valid audio offer are required.',403);
        const next={sessionId:id(),revision:id(),offer:b.offer,answer:null,requested:false,allowed:false,expiresAt:Date.now()+90_000};
        if(prior)await update('voice',attempt.id,prior,next);
        else if(!await insert('voice',attempt.id,next))fail('Voice session changed. Try again.',409);
        return {sessionId:next.sessionId};
      }
      if(!voice||voice.sessionId!==b.sessionId)fail('Audio session expired.',409);
      if(action==='readingVoiceRequest'){
        if(!learner)fail('Student access required.',403);
        if(!voice.requested&&!voice.allowed)await update('voice',attempt.id,prior,{...voice,requested:true});
        return {ok:true};
      }
      if(action==='readingVoicePermission'){
        if(!host||typeof b.allowed!=='boolean')fail('Teacher access required.',403);
        if(b.allowed&&!voice.requested)fail('Wait for the student to request the microphone.',409);
        await update('voice',attempt.id,prior,{...voice,allowed:b.allowed,requested:false});
        return {ok:true};
      }
      if(action==='readingVoiceAnswer'){
        if(!learner||!validSdp(b.answer))fail('A learner and valid audio response are required.',403);
        if(!voice.answer)await update('voice',attempt.id,voice,{...voice,answer:b.answer});
        return {ok:true};
      }
      if(!host)fail('Teacher access required.',403);
      if(voice.expiresAt-Date.now()<60_000)await update('voice',attempt.id,voice,{...voice,expiresAt:Date.now()+90_000});
      return {answer:voice.answer,requested:!!voice.requested,allowed:!!voice.allowed};
    }
    if(action==='readingRoomAnalysis'||action==='readingSaveReviewNotes'){
      const room=await requireRoom(b.roomId);
      if(!hostAllowed(room,user))fail('You do not manage this room.',403);
      if(roomStatus(room)!=='finished')fail('End the room before reviewing class results.',409);
      const test=await historical(room.testId,room.testRevision);
      if(action==='readingSaveReviewNotes'){
        if(b.revision!==room.revision)fail('Room notes changed. Reopen class review and try again.',409);
        const next={...room};
        if(b.highlights!==undefined)next.reviewHighlights=parseReviewHighlights(test,b.highlights);
        if(b.notes!==undefined||b.highlights===undefined)next.reviewNotes=parseReviewNotes(test,b.notes);
        const saved=await update('room',room.id,room,next);
        return {notes:saved.reviewNotes||[],highlights:saved.reviewHighlights||[],revision:saved.revision};
      }
      const reviewTest=testView(test,false);
      reviewTest.questions=reviewTest.questions.map((q,index)=>({...q,hintParagraphs:test.questions[index].hintParagraphs,hintSentence:test.questions[index].hintSentence}));
      return {room:publicRoom(room),test:reviewTest,...await analyzeRoom(room,test),notes:room.reviewNotes||[],highlights:room.reviewHighlights||[],revision:room.revision};
    }
    if(['readingRoomStart','readingRoomEnd','readingRoomTime','readingBoard','readingMonitor','readingTeacherNote','readingTeacherMark','readingRemoveStudent'].includes(action)){
      const room=await requireRoom(b.roomId);
      if(!hostAllowed(room,user))fail('You do not manage this room.',403);
      if(action==='readingRoomTime'){
        if(room.mode!=='studio')fail('Studio room required.',403);
        if(roomStatus(room)!=='active')fail('Only active rooms can change their time limit.',409);
        const minutes=b.minutes;
        if(!Number.isInteger(minutes)||minutes<0||minutes>180)fail('Choose a time limit from 0 to 180 minutes.',400);
        const deadline=minutes?room.startedAt+minutes*60_000:0;
        // Never silently finish a class by setting a deadline in the past.
        if(deadline&&deadline<=Date.now())fail('The new total time must exceed the time already elapsed. Use End room to finish now.',400);
        const next=await update('room',room.id,room,{...room,minutes,deadline});
        return {room:publicRoom(next)};
      }
      if(action==='readingRoomStart'||action==='readingRoomEnd'){
        if(roomStatus(room)==='finished')fail('Room already finished.',409);
        if(action==='readingRoomStart'&&room.startedAt)fail('Room already started.',409);
        const now=Date.now();
        const minutes=action==='readingRoomStart'&&room.mode==='studio'&&b.minutes!==undefined?b.minutes:room.minutes;
        if(action==='readingRoomStart'&&(!Number.isInteger(minutes)||minutes<0||minutes>180))fail('Choose a time limit from 0 to 180 minutes.',400);
        const start={...room,minutes,startedAt:now,deadline:minutes?now+minutes*60_000:0};
        if(action==='readingRoomStart'&&room.mode==='escape'&&b.chestMessage!==undefined){
          if(typeof b.chestMessage!=='string'||b.chestMessage.length>400)fail('Treasure message must be at most 400 characters.',400);
          start.chestMessage=b.chestMessage.trim();
        }
        const next=await update('room',room.id,room,action==='readingRoomStart'?start:{...room,closed:now});
        return {room:publicRoom(next)};
      }
      if(action==='readingBoard'){
        const delta=await boardChanges(db,'reading',room.id,b.versions);
        const attempts=delta?delta.changed:await list('attempt','&data->>roomId=eq.'+encodeURIComponent(room.id));
        const test=room.mode==='studio'||attempts.length?await historical(room.testId,room.testRevision):null;
        const rows=attempts.filter(a=>a.roomId===room.id&&!a.removedAt).map(a=>{
          const result=resultFor(test,{...a,startedAt:room.startedAt||a.startedAt});
          const meta=attemptMetadata(a);
          return {...meta,startedAt:a.startedAt||a.createdAt,correct:room.mode==='studio'?result.score:meta.correct,
            wrong:room.mode==='studio'?meta.answered-result.score:meta.wrong,accuracy:result.accuracy,seconds:result.seconds,
            currentQuestion:a.currentQuestion??0,statuses:room.mode==='studio'?test.questions.map((q,i)=>a.answers[i]?correctAt(test,a.answers,i)?'correct':'incorrect':'unanswered'):undefined};
        });
        if(room.mode==='escape')rows.sort((a,b)=>b.cleared-a.cleared||a.wrong-b.wrong||a.updatedAt-b.updatedAt);
        return {room:publicRoom(room),board:rows,...(room.mode==='studio'?{questionNumbers:test.questions.map((q,i)=>q.originalNumber||i+1)}:{}),...(delta?{versions:delta.versions}:{})};
      }
      const attempt=await get('attempt',b.attemptId);
      if(!attempt||attempt.roomId!==room.id||attempt.removedAt)fail('Student attempt not found.',404);
      if(action==='readingRemoveStudent'){
        if(roomStatus(room)==='finished')fail('Room has ended.',409);
        await update('attempt',attempt.id,attempt,{...attempt,removedAt:Date.now()});
        return {ok:true};
      }
      const test=await historical(room.testId,room.testRevision);
      if(action==='readingMonitor')return {attempt:attemptMetadata(attempt),test:testView(test,true),answers:attempt.answers,
        statuses:test.questions.map((q,i)=>attempt.answers[i]?correctAt(test,attempt.answers,i)?'correct':'incorrect':'unanswered'),
        annotations:attempt.annotations||[],teacherNote:attempt.teacherNote||'',teacherMarks:attempt.teacherMarks||[],currentQuestion:attempt.currentQuestion||0};
      if(room.mode!=='studio'||attempt.submittedAt)fail('Feedback is available during active Studio attempts.',409);
      const next=action==='readingTeacherNote'?{teacherNote:String(b.note??'').trim().slice(0,1000)}
        :{teacherMarks:parseAnnotations(b.marks)};
      await update('attempt',attempt.id,attempt,{...attempt,...next});
      return {ok:true,...(action==='readingTeacherNote'?{teacherNote:next.teacherNote}:{})};
    }
    let attempt=await ownAttempt(b,user);
    const room=attempt.roomId?await requireRoom(attempt.roomId):null;
    const test=await historical(attempt.testId,attempt.testRevision);
    if(attempt.full&&!attempt.submittedAt)attempt=fullTests.advance(attempt,Date.now());
    const expired=Boolean(deadlineFor(attempt,room)&&Date.now()>=deadlineFor(attempt,room));
    if(action==='readingState'||(attempt.full&&(expired||attempt.submittedAt)&&['readingDraft','readingSubmit'].includes(action))){
      if(!attempt.submittedAt&&(expired||room&&roomStatus(room)==='finished'))return state(await finish(attempt,test,room,'timeout'),room,test);
      return state(attempt,room,test);
    }
    if(action==='readingLive'){
      const status=attempt.submittedAt||expired||room&&roomStatus(room)==='finished'?'finished':room?roomStatus(room):'active';
      const voice=status==='active'&&room?.mode==='studio'?liveVoice(await get('voice',attempt.id)):null;
      return {status,serverNow:Date.now(),teacherNote:attempt.teacherNote||'',teacherMarks:attempt.teacherMarks||[],deadline:deadlineFor(attempt,room),
        voice:voice?{sessionId:voice.sessionId,offer:voice.offer,requested:!!voice.requested,allowed:!!voice.allowed}:null};
    }
    if(action==='readingRank'){
      if(!room||room.mode!=='escape')fail('No race room found.',404);
      const rows=(await list('attempt','&data->>roomId=eq.'+encodeURIComponent(room.id))).filter(a=>a.roomId===room.id&&!a.removedAt)
        .sort((a,b)=>b.index-a.index||a.wrong-b.wrong||a.updatedAt-b.updatedAt);
      return {rank:rows.findIndex(a=>a.id===attempt.id)+1,total:rows.length};
    }
    if(attempt.submittedAt||expired||room&&roomStatus(room)!=='active')fail('This attempt is not active.',409);
    const now=Date.now();
    if(action==='readingAnnotate'){
      const saved=await update('attempt',attempt.id,attempt,{...attempt,annotations:parseAnnotations(b.annotations)});
      return {annotations:saved.annotations};
    }
    if(action==='readingDraft'||action==='readingSubmit'){
      if(attempt.mode!=='studio')fail('Invalid mode.',403);
      if(!Array.isArray(b.answers)||b.answers.length!==test.questions.length||b.answers.some(value=>typeof value!=='string'||value.length>2000))fail('Invalid answers.');
      if(attempt.full){
        const next=fullTests.apply(attempt,test,b,now,parseAnnotations,fail);
        if(action==='readingSubmit')return state(await finish(next,test,null),null,test);
        const saved=await update('attempt',attempt.id,attempt,next);
        return {attempt:attemptMetadata(saved),full:saved.full,revision:saved.revision,answers:saved.answers,serverNow:Date.now()};
      }
      const next={...attempt,answers:b.answers.map(value=>value.trim()),annotations:parseAnnotations(b.annotations),notes:String(b.notes??'').slice(0,3000),
        currentQuestion:Math.max(0,Math.min(test.questions.length-1,Number(b.currentQuestion)||0)),updatedAt:now};
      if(action==='readingSubmit')return state(await finish(next,test,room),room,test);
      const saved=await update('attempt',attempt.id,attempt,next);
      return {attempt:attemptMetadata(saved),teacherNote:saved.teacherNote||'',teacherMarks:saved.teacherMarks||[]};
    }
    if(action==='readingReward'){
      if(attempt.mode!=='escape'||b.reward!=='cut'||attempt.rewards.cut!==undefined||attempt.index<6)fail('Reward unavailable.');
      const question=test.questions[attempt.index],rewards={...attempt.rewards,[b.reward]:attempt.index};
      const wrong=optionsFor(question,test.questionGroups).find(option=>!question.answers.some(answer=>answer.split(',').includes(option.value)));
      if(!wrong)fail('No option can be removed.');
      rewards.cutOption=wrong.value;
      return state(await update('attempt',attempt.id,attempt,{...attempt,rewards}),room,test);
    }
    if(action==='readingAnswer'){
      if(attempt.mode!=='escape'||!identifier.test(b.requestId||''))fail('Invalid response.');
      if(attempt.lastRequest===b.requestId)return {...await state(attempt,room,test),good:attempt.lastGood};
      if(b.index!==attempt.index||attempt.lockedUntil>now)fail('Wait until the current room is unlocked.',409);
      const question=test.questions[attempt.index],value=typeof b.answer==='string'?b.answer.trim():'';
      if(!question||!value||value.length>2000)fail('Enter an answer.');
      if(question.limit&&value.split(/\s+/).length>question.limit)fail('Check the word limit.');
      if(attempt.rewards.cut===attempt.index&&normalize(value)===attempt.rewards.cutOption)fail('That option was removed.');
      const answers=[...attempt.answers];
      const proposed=[...answers];proposed[attempt.index]=value;
      const good=correctAt(test,proposed,attempt.index);
      answers[attempt.index]=value;
      const next={...attempt,answers,missedQuestions:[...new Set([...(attempt.missedQuestions||[]),...(!good||attempt.questionWrong>0?[attempt.index]:[])])],legacyMisses:attempt.legacyMisses||(!Array.isArray(attempt.missedQuestions)&&attempt.wrong>(attempt.questionWrong||0)),index:attempt.index+Number(good),correct:attempt.correct+Number(good),
        wrong:attempt.wrong+Number(!good),questionWrong:good?0:attempt.questionWrong+1,lockedUntil:good?0:now+30_000,
        updatedAt:now,lastRequest:b.requestId,lastGood:good,startedAt:room?.startedAt||attempt.startedAt};
      const saved=next.index===test.questions.length?await finish(next,test,room):await update('attempt',attempt.id,attempt,next);
      return {...await state(saved,room,test),good,explanation:good?question.explanation||'':''};
    }
    fail('Unknown Reading action.',404);
  };

  function parseAnnotations(value){
    if(value===undefined)return [];
    if(!Array.isArray(value)||value.length>200)fail('Too many highlights.');
    return value.map(item=>{
      if(item?.type==='draw'&&Array.isArray(item.points)&&item.points.length>=2&&item.points.length<=300&&item.points.every(point=>Array.isArray(point)&&point.length===2&&point.every(n=>Number.isInteger(n)&&n>=0&&n<=10000))){
        return {type:'draw',points:item.points,color:['yellow','blue','green','pink','red','purple'].includes(item.color)?item.color:'blue'};
      }
      if(!item||!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end<=item.start||item.end>65000)fail('Invalid highlight.');
      if(item.scope!==undefined&&(typeof item.scope!=='string'||item.scope.length>200||!(/^[gq]:[^\x00-\x1f]+$/).test(item.scope)))fail('Invalid highlight scope.');
      return {...(item.scope?{scope:item.scope}:{}),start:item.start,end:item.end,color:['yellow','blue','green','pink','red','purple'].includes(item.color)?item.color:'yellow',note:String(item.note||'').slice(0,1000)};
    });
  }
};
module.exports.sample=sample;
