'use strict';
window.WhCelebrations=(()=>{
  const names={cow:['Mèo Bò Sữa','Cow Cat'],tiger:['Mèo Con Cọp','Tiger Kitten'],chubby:['Mèo Mập','Chubby Cat']};
  const valid=ids=>Array.isArray(ids)?[...new Set(ids.filter(id=>Object.hasOwn(names,id)))]:[];
  const userId=user=>user.sub||user.email;
  const notifiedKey=user=>'pet-announced:'+userId(user);
  const starTargets='[data-act="studentsettings"],[data-settings-page="pet"]';

  function fireworks(){
    const sparks=[];
    for(let i=0;i<64;i++){
      const angle=i*2.4,radius=32+(i*29%39);
      const x=(Math.cos(angle)*radius).toFixed(1),y=(Math.sin(angle)*radius).toFixed(1);
      sparks.push('<i style="--dx:'+x+'vmin;--dy:'+y+'vmin;--delay:'+(i%8)*.046+'s;--spin:'+(140+i*19)+'deg"></i>');
    }
    return '<div class="rc-burst" aria-hidden="true">'+sparks.join('')+'</div>';
  }

  function award(level,mascot,vi){
    const wing='<path d="M94 69Q56 69 5 43Q8 73 52 81L23 79Q31 102 65 102L46 105Q61 122 95 119Z" fill="url(#rc-gold)" stroke="#924c14" stroke-width="2"/><path d="M13 52Q26 60 78 74M35 87L72 94M58 110H79" stroke="#fff2a3" fill="none" stroke-width="3" stroke-linecap="round"/>';
    return '<div class="rc-hero" aria-hidden="true"><div class="rc-rays"></div>'+
      '<div class="rc-wings"><svg viewBox="0 0 322 170"><defs><linearGradient id="rc-gold" x1="0" y1="0" x2=".21" y2="1"><stop stop-color="#fff7ae"/><stop offset=".47" stop-color="#ffca46"/><stop offset="1" stop-color="#f57519"/></linearGradient></defs>'+wing+
      '<g transform="translate(322,0) scale(-1,1)">'+wing+'</g></svg></div>'+
      '<div class="rc-friend">'+mascot+'</div><div class="rc-medal">'+
      (level?'<small>'+(vi?'Cấp':'Level')+'</small><b>'+level+'</b>':'<span class="rc-paw"><i></i><i></i><i></i><i></i></span>')+
      '</div><div class="rc-stars">✦ <span>★</span> ✦</div></div>';
  }

  function create({load,store,mascot,openPet}){
    let owner=null,language='en',pending=[],mapTarget=null,dialog=null,previousFocus=null,lastLevel=null,visibleActions=[],noticePreview=false;
    const visited=new Set(),displayed=new Set();
    function decorate(){
      const active=pending.length>0;
      document.documentElement.toggleAttribute('data-pet-gift',active);
      const description=language==='vi'?'Có mèo mới trong Pet':'New cat in Pet';
      for(const button of document.querySelectorAll(starTargets)){
        if(active)button.setAttribute('aria-description',description);
        else button.removeAttribute('aria-description');
      }
      if(!mapTarget)return;
      const home=mapTarget.querySelector('[data-area="home"]');
      if(home){
        if(active)home.setAttribute('aria-description',description);
        else home.removeAttribute('aria-description');
      }
      const stage=mapTarget.querySelector('.ra-stage');
      if(stage)stage.classList.toggle('ra-pet-gift',active);
    }
    function map(target,signal){
      mapTarget=target;
      signal.addEventListener('abort',()=>{if(mapTarget===target)mapTarget=null;},{once:true});
      decorate();
    }
    function dismiss(restore=true){
      if(!dialog)return;
      dialog.close();dialog.remove();dialog=null;visibleActions=[];noticePreview=false;
      if(restore&&previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
      previousFocus=null;
    }
    function reset(){
      dismiss(false);visited.clear();displayed.clear();owner=null;lastLevel=null;pending=[];decorate();mapTarget=null;
    }
    function identify(user,lang){
      // On a direct Adventure landing the map mounts before the first EXP response.
      if(owner!==null&&owner!==userId(user))reset();
      owner=userId(user);
      language=lang;
    }
    function newlyUnlocked(progress,seen,promoted){
      const actions=window.WhPetActions;
      const peak=actions.highestLevel(progress);
      if(!peak)return [];
      const key='pet-actions-level:'+owner;
      const announced=load(key,null);
      // First visit on a device establishes a baseline, just like level-up notices.
      // Never announce an already unlocked tier again after an EXP loss.
      const before=Number.isSafeInteger(announced)?announced:promoted?Math.max(0,Number(seen)||0):peak;
      if(peak>before||announced===null)store(key,Math.max(before,peak));
      return actions.between(before,peak);
    }
    function show(level,gifts,go,preview=false,unlockedActions=[]){
      if(dialog&&!preview&&!noticePreview){
        const combined=new Set([...visibleActions,...unlockedActions].map(action=>action.id));
        unlockedActions=window.WhPetActions.entries.filter(action=>combined.has(action.id));
      }
      const vi=language==='vi',t=(a,b)=>vi?a:b;
      const gift=gifts.length>0;
      const actionReward=unlockedActions.length>0;
      const reward=gift||actionReward;
      const title=level?t('Thăng cấp!','Level up!'):gift?t('Bạn mới đến rồi!','New companion!'):t('Hành động mới!','New cat action!');
      const actionDetail=actionReward?'<div class="rc-gift rc-pet-actions"><div><small>'+
        t('Mèo đã mở khóa hành động mới','New cat actions unlocked')+'</small><strong>'+
        unlockedActions.map(action=>action[vi?'vi':'en']).join(' · ')+'</strong></div></div>':'';
      const label=level?t('Cấp ','Level ')+level:'';
      const portraits=gifts.map(id=>'<img width="62" height="62" src="/pet-art/'+id+'.webp" alt="">').join('');
      const list=gifts.map(id=>names[id][vi?0:1]).join(' · ');
      const detail=gift?'<div class="rc-gift"><div class="rc-photos">'+portraits+'</div><div><small>'+
        t('Bạn đã nhận','You received')+'</small><strong>'+list+'</strong></div></div>':'';
      if(dialog)dismiss(false);
      visibleActions=unlockedActions;noticePreview=preview;
      previousFocus=document.activeElement;
      dialog=document.createElement('dialog');
      dialog.className='reasy-celebration';
      dialog.lang=language;
      dialog.id='levelUpNotice';
      dialog.setAttribute('aria-labelledby','rc-title');
      dialog.setAttribute('aria-describedby','rc-detail');
      dialog.innerHTML=fireworks()+'<div class="rc-panel"><button type="button" class="rc-close" aria-label="'+t('Đóng','Close')+'">×</button>'+
        award(level,mascot,vi)+'<h2 id="rc-title">'+title+'<span class="rc-a11y"> '+label+'</span></h2>'+
        '<div id="rc-detail"><p>'+t('Reasy chúc mừng bạn!','Congratulations from Reasy!')+'</p>'+detail+actionDetail+
        (gift&&!go?'<p class="rc-path">'+t('Theo dấu sao','Follow the stars')+' <b>★ Home → ★ Pet</b></p>':'')+'</div>'+
        '<div class="rc-actions">'+(reward?'<button class="rc-visit" type="button">'+(go?t('Chăm bé ngay','Care for your cat'):t('Đến Nhà mèo','Visit cat room'))+'</button>':'')+
        '<button class="rc-done" type="button" autofocus>'+(reward?t('Để sau','Later'):t('Tiếp tục','Continue'))+'</button></div></div>';
      const panel=dialog;
      panel.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
      panel.addEventListener('click',e=>{
        if(e.target.closest('.rc-visit')){dismiss(false);(go||openPet)();}
        else if(e.target===panel||e.target.closest('.rc-done,.rc-close'))dismiss();
      });
      document.body.append(panel);
      panel.showModal();
      if(gift&&!preview){
        for(const id of gifts)displayed.add(id);
        const key='pet-announced:'+owner;
        store(key,valid([...valid(load(key,[])),...gifts]));
      }
    }
    function update(user,progress,lang,earned){
      identify(user,lang);
      const key='student-level:'+owner;
      const seen=load(key,lastLevel);
      const level=progress.level;
      // Establish the baseline on a new device without celebrating old levels.
      const promoted=Number.isSafeInteger(level)&&level>0&&(seen!==null||earned)&&level>Number(seen);
      if(Number.isSafeInteger(level)){
        lastLevel=level;
        if(level!==seen)store(key,level);
      }
      if(Array.isArray(progress.petGifts))pending=valid(progress.petGifts).filter(id=>!visited.has(id));
      decorate();
      const announced=valid(load(notifiedKey(user),[]));
      const fresh=pending.filter(id=>!displayed.has(id)&&!announced.includes(id));
      const actions=newlyUnlocked(progress,seen,promoted);
      if(promoted||fresh.length||actions.length)show(promoted?level:0,fresh,undefined,false,actions);
    }
    function room(user,lang,state,go){
      identify(user,lang);
      for(const [id,cat] of Object.entries(state.cats))if(cat.pet)visited.add(id);
      pending=pending.filter(id=>!visited.has(id));
      decorate();
      const announced=valid(load(notifiedKey(user),[]));
      const fresh=valid(state.gifts).filter(id=>!displayed.has(id)&&!announced.includes(id));
      const seen=load('student-level:'+owner,lastLevel);
      const actions=newlyUnlocked(state,seen,seen!==null&&state.level>Number(seen));
      if(fresh.length||actions.length)show(0,fresh,go,false,actions);
    }
    return {update,reset,decorate,map,room,
      preview(user,lang,kind){
        if(user?.role!=='student'||user.demoStudent!==true||
          user.email?.toLowerCase()!=='nhocnam2002@gmail.com')return;
        if(kind!=='level'&&kind!=='cat')return;
        language=lang;
        show(kind==='level'?5:0,kind==='cat'?['cow']:[],undefined,true,kind==='level'?window.WhPetActions.between(0,5):[]);
      },
      purchase(user,lang,id,go){
        identify(user,lang);
        if(Object.hasOwn(names,id)){visited.add(id);show(0,[id],go);}
      },
      bringForward(){if(dialog){dialog.close();dialog.showModal();}}
    };
  }
  return {create};
})();
