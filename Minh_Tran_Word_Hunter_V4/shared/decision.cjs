'use strict';
const bank=require('./decision-bank.json');
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim();
const publicItem=q=>({id:q.id,type:q.type,source:q.source,question:q.question,evidence:q.evidence,limit:q.limit,original:q.original,blankCount:q.blanks.length});
const gamesById=new Map(bank.games.map(game=>[game.id,game]));
const attemptKey=id=>'decision-attempt-'+id;
const uuid=/^[a-f0-9-]{36}$/i;

module.exports=function createDecision({db,auth,fail,id}){
  const item=(game,index)=>bank.questions[game.questions[index]];
  const gameInfo=game=>({id:game.id,type:game.type,title:game.title,count:game.questions.length});
  const summary=attempt=>({id:attempt.id,gameId:attempt.gameId,answered:attempt.answers.length,score:attempt.answers.filter(answer=>answer.correct).length,completed:attempt.completed});
  const review=(q,answer)=>({source:q.source,question:q.question,evidence:q.evidence,answer:q.answer,chosen:answer.values,correct:answer.correct,...q.study});
  async function ownAttempt(b,user){
    if(typeof b.attemptId!=='string'||!uuid.test(b.attemptId))fail('Invalid attempt.');
    const [row]=await db('wh_workspace','id=eq.'+attemptKey(b.attemptId)+'&select=data');
    if(!row?.data||row.data.userId!==user.sub)fail('Attempt not found.',404);
    return row.data;
  }
  return async function decision(action,b,event){
    const user=await auth.requireUser(event,['student','teacher','admin']);
    if(action==='decisionList'){
      const completed=new Set();
      for(let offset=0;;offset+=200){
        const rows=await db('wh_workspace','id=like.decision-attempt-*&data->>userId=eq.'+encodeURIComponent(user.sub)+'&data->>completed=eq.true&select=gameId:data->>gameId&order=id&limit=200&offset='+offset);
        rows.forEach(row=>completed.add(row.gameId));if(rows.length<200)break;
      }
      return {types:bank.types,games:bank.games.map(g=>({...gameInfo(g),completed:completed.has(g.id)}))};
    }
    if(action==='decisionStart'){
      const game=gamesById.get(b.gameId);if(!game)fail('Activity not found.',404);
      const attempt={id:id(),userId:user.sub,name:String(user.email||'').split('@')[0].slice(0,100),actorRole:user.role,gameId:game.id,answers:[],completed:false,revision:id(),createdAt:new Date().toISOString()};
      await db('wh_workspace','','POST',{id:attemptKey(attempt.id),data:attempt},true);
      return {attempt:summary(attempt),game:gameInfo(game),question:publicItem(item(game,0))};
    }
    if(!['decisionAnswer','decisionState'].includes(action))fail('Unknown action.',404);
    const attempt=await ownAttempt(b,user),game=gamesById.get(attempt.gameId),index=attempt.answers.length;
    if(action==='decisionState')return {attempt:summary(attempt),game:gameInfo(game),...(attempt.completed?{review:attempt.answers.map((answer,i)=>review(item(game,i),answer))}:{question:publicItem(item(game,index))})};
    if(!Number.isInteger(b.index)||b.index<0||b.index>=game.questions.length)fail('Invalid question.');
    if(b.index<index)return {attempt:summary(attempt),review:review(item(game,b.index),attempt.answers[b.index])};
    if(attempt.completed||b.index!==index)fail('Question changed. Reload and try again.',409);
    const q=item(game,index),count=q.blanks.length||1;
    if(!Array.isArray(b.values)||b.values.length!==count||b.values.some(value=>typeof value!=='string'||value.length>100||!value.trim()))fail('Enter an answer for each blank.');
    const values=b.values.map(value=>value.trim());
    const correct=q.blanks.length?q.blanks.every((options,i)=>options.some(option=>normalize(option)===normalize(values[i]))):normalize(q.answer)===normalize(values[0]);
    const answer={values,correct};
    const next={...attempt,revision:id(),answers:[...attempt.answers,answer],completed:index+1===game.questions.length};
    const rows=await db('wh_workspace','id=eq.'+attemptKey(attempt.id)+'&data->>revision=eq.'+attempt.revision,'PATCH',{data:next});
    if(!rows.length)fail('Answer already processed. Please retry.',409);
    return {attempt:summary(next),review:review(q,answer)};
  };
};
