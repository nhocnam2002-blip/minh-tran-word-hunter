'use strict';
(()=>{
 const host=()=>{online=true;token='qa';currentUser={role:'admin',email:'admin@example.test'};};
 const learner=()=>{online=true;token='qa';currentUser={role:'student',email:'student@example.test'};};
 const progress=()=>{host();page='progress';teacher();void refreshOnlineProgress();};
 document.getElementById('qa-progress').onclick=progress;
 document.getElementById('qa-feedback').onclick=()=>{host();page='feedback';void showFeedbackInbox();};
 document.getElementById('qa-scan').onclick=()=>{learner();studentPage='scanning';student();document.getElementById('scanningZone').innerHTML='<section class="scan-play-head"><h2>Garden scan</h2></section><div class="scan-play-grid"><div class="scan-clue-panel"><ol class="scan-completed"><li><strong>rainwater</strong><span class="scan-meaning"> · nước mưa</span></li></ol></div><article class="scan-reading">A garden collects rainwater.</article></div>';};
 document.getElementById('qa-decision').onclick=()=>{learner();studentPage='decision';student();document.getElementById('decisionApp').innerHTML='<h2>Critical example</h2><div data-decision-source="0:question">The garden collects rainwater.</div><p data-decision-source="0:passage">Water from the roof is stored in a tank.</p>';};
 document.getElementById('qa-stars').onclick=async()=>{learner();studentPage='starred';student();await loadStudentStars();student();};
 addEventListener('load',()=>setTimeout(progress,300));
})();
