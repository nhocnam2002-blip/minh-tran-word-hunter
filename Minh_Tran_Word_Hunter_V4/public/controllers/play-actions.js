'use strict';

// Word Hunter player controls and result review actions. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhPlayActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, answer, authSession, changeStudentStar, csv, currentGame, isStarred, lobby, nextQuestion, readStudent, renderArena, reviewPage, seed, startGame, store, useReward}) {
  async function practiceAction({id}) {
    readStudent();state.studentConfig.practice=id;lobby(state.game,state.preview);return;
  }

  async function previewAction({}) {
    lobby(currentGame(),true);return;
  }

  async function demoAction({}) {
    lobby(seed().games[0],true);return;
  }

  async function playgameAction({g}) {
    lobby(g,true);return;
  }

  async function motionAction({id}) {
    readStudent();state.studentConfig.motion=id;lobby(state.game,state.preview);return;
  }

  async function startAction({}) {
    await startGame();return;
  }

  async function answerAction({id}) {
    await answer(id);return;
  }

  async function studycontinueAction({b}) {
    {const p=state.playing;if(!p?.studyQuestion||p.nextPending)return;p.nextPending=true;b.disabled=true;await nextQuestion(p);return;}
  }

  async function rewardAction({id}) {
    await useReward(id);return;
  }

  async function togglemotionAction({}) {
    state.studentConfig.motion=state.studentConfig.motion==='floating'?'static':'floating';renderArena();return;
  }

  async function lobbyAction({}) {
    lobby(state.game,state.preview);return;
  }

  async function starAction({id, b}) {
    {
       const result=state.lastResult,q=result?.review?.find(entry=>entry.question.id===id)?.question;
       if(!q)return;
       if(authSession.user?.role==='student'&&result.userId){
         b.disabled=true;
         try{await changeStudentStar(result,q,isStarred(result,q));}
         finally{if(state.lastResult===result&&b.isConnected)reviewPage(result,state.starView);}
       }else{state.stars[id]=!state.stars[id];store('stars',state.stars);reviewPage(result,state.starView);}
       return;
     }
  }

  async function starfilterAction({}) {
    state.starView=!state.starView;reviewPage(state.lastResult,state.starView);return;
  }

  async function replaywrongAction({}) {
    await startGame(state.lastResult.review.filter(x=>x.wrong.length||!x.solved).map(x=>x.question.id));return;
  }

  async function vocabexportAction({}) {
    csv([['Target','Context','Correct','Vietnamese','Explanation'],...state.lastResult.review.map(x=>[x.question.prompt,x.question.context,x.question.options.filter(o=>o.correct).map(o=>o.text).join('; '),x.question.vi,x.question.explanation])],'word-hunter-vocabulary.csv');return;
  }

  async function mistakeexportAction({}) {
    csv([['Target','Wrong answer','Trap','Explanation'],...state.lastResult.review.flatMap(x=>x.wrong.map(o=>[x.question.prompt,o.text,o.trap,o.explanation]))],'word-hunter-mistakes.csv');return;
  }
  return Object.freeze({
    'practice': practiceAction,
    'preview': previewAction,
    'demo': demoAction,
    'playgame': playgameAction,
    'motion': motionAction,
    'start': startAction,
    'answer': answerAction,
    'studycontinue': studycontinueAction,
    'reward': rewardAction,
    'togglemotion': togglemotionAction,
    'lobby': lobbyAction,
    'star': starAction,
    'starfilter': starfilterAction,
    'replaywrong': replaywrongAction,
    'vocabexport': vocabexportAction,
    'mistakeexport': mistakeexportAction
  });
}
return {create};
});
