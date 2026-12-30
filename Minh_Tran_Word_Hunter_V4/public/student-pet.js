(function(){
 'use strict';

 const names={
  cow:['Mèo Bò Sữa','Cow Cat'],tiger:['Mèo Con Cọp','Tiger Kitten'],chubby:['Mèo Mập','Chubby Cat'],
  kibble:['Hạt','Kibble'],jerky:['Ức gà khô','Dried chicken breast'],soup:['Súp thưởng','Treat soup'],pate:['Patê','Pâté'],shrimp:['Tôm luộc','Cooked shrimp'],
  tank:['Áo ba lỗ','Tank top'],hoodie:['Áo hoodie','Hoodie'],jersey:['Áo cầu thủ','Football jersey'],
  wand:['Cần câu mèo','Feather wand'],ball:['Bóng mèo','Toy ball'],scratch:['Tháp cào móng','Scratching tower'],
  house:['Nhà mèo','Cat house'],mouse:['Chuột giả','Toy mouse']
 };
 const sources={kibble:'Word Hunter',jerky:'Scanning Zone',soup:'Decoding Lab',pate:'Reading Studio',shrimp:'Escape Room'};
 const art=id=>'/pet-art/'+(id==='jerky'?'dried-chicken-breast':id)+'.webp';
 const picture=(id,lazy=true)=>'<img src="'+art(id)+'" alt="" width="300" height="300"'+(lazy?' loading="lazy"':'')+'>';
 const button=(operation,target,label,disabled=false)=>'<button type="button" class="ghost" data-pet-op="'+operation+'" data-pet-target="'+target+'"'+(disabled?' disabled':'')+'>'+label+'</button>';

 function mood(energy){
  return energy>75?'energetic':energy>50?'relaxed':energy>25?'tired':energy>0?'exhausted':'hungry';
 }
 const previewCats=['cow','tiger','chubby'];
 const previewLevels=[100,75,50,25,0];
 const moods={
  energetic:['Tràn đầy sức sống','Energetic'],relaxed:['Thư thái','Relaxed'],
  tired:['Mệt mỏi','Tired'],exhausted:['Uể oải','Exhausted'],hungry:['Đói bụng','Hungry']
 };
 function mount(root,{api,language,user,celebrations,decoderEnabled,onEnergyTick}){
  const vi=language==='vi';
  const t=(a,b)=>vi?a:b;
  const name=id=>names[id]?.[vi?0:1]||'';
  const guideKey='pet-guide:'+(user.sub||user.email);
  let guideOpen=!window.WhCoreUtils.load(guideKey,false);
  const petPages={home:t('Nhà mèo','Cat room'),inventory:t('Kho','Inventory'),shop:'Shop'};
  const level=n=>t('Cấp ','Level ')+n;
  const actions=window.WhPetActions;
  const actionLevel=()=>actions.highestLevel(state);
  const allowAction=operation=>{
   if(!state?.unlocked)return false;
   if(actions.unlocked(operation,actionLevel()))return true;
   status(t('Mở khóa ở cấp ','Unlocks at level ')+actions.required(operation));
   return false;
  };
  function actionButton(action,id){
   const locked=!actions.unlocked(action.id,actionLevel());
   const label=t(action.vi,action.en);
   return '<button type="button" class="ghost'+(locked?' pet-action-locked':'')+'" data-pet-op="'+action.id+'" data-pet-target="'+id+'"'+
    (locked?' disabled title="'+t('Mở khóa ở cấp ','Unlocks at level ')+action.level+'"':'')+'>'+
    label+(locked?' <span class="pet-action-level">🔒 '+level(action.level)+'</span>':'')+'</button>';
  }
  const pageButton=(page,label)=>'<button type="button" class="ghost" data-pet-page="'+page+'">'+label+'</button>';
  let state,page='home',busy=false,message='',energyTimer,receivedAt,visible=false;
  let preview=null;
  const canPreview=()=>user.role==='student'&&user.demoStudent===true&&state?.demo===true;
  let world,worldLoading=false,worldFailed=false,pendingAction,observer;
  const worldHost=document.createElement('div');
  worldHost.className='pet-world';

  function status(text,error=false){
   message=text;
   const line=root.querySelector('[data-pet-status]');
   if(line){line.textContent=text;line.classList.toggle('pet-error',error);}
  }

  function card(id,detail,action){
   return '<article class="pet-card">'+picture(id)+'<div><h3>'+name(id)+'</h3><p>'+detail+'</p>'+action+'</div></article>';
  }

  function careGuide(){
   const ways=Object.entries(sources).filter(([id])=>id!=='soup'||decoderEnabled);
   const reward=(id,source,label)=>'<li>'+picture(id,false)+'<span><b>'+label+'</b><small>'+source+'</small></span></li>';
   return '<details class="pet-care"'+(guideOpen?' open':'')+'><summary>'+
    '<span>'+t('Cẩm nang chăm mèo','Cat care guide')+'</span></summary>'+
    '<div class="pet-care-body"><p>'+t('Hoàn thành mỗi bài để nhận một phần thức ăn. Thắng một trận Battlefield để nhận 1 xu.','Finish an activity to earn one serving of food. Win a Battlefield match to earn 1 coin.')+'</p>'+
    '<ul>'+ways.map(([id,source])=>reward(id,source,name(id)+' · +'+state.foodEnergy[id])).join('')+reward('coin','Battlefield',t('1 xu mỗi trận thắng','1 coin per win'))+'</ul>'+
    '<p>'+t('Cứ 6 giờ, mỗi bé tặng bạn EXP rồi giảm 25 năng lượng, kể cả khi bạn offline.','Every 6 hours, each cat gives you EXP, then loses 25 energy, even while you’re offline.')+'</p>'+
    '<div class="pet-rates">'+[[t('Trên 80','Over 80'),5],['60–80',3],['40–59',1],[t('Dưới 40','Under 40'),0]].map(([range,exp])=>
     '<span>'+range+' <b>'+exp+' EXP</b></span>').join('')+'</div>'+
    '<p>'+t('Vào Kho để cho bé ăn. Khi hết năng lượng, bé sẽ lăn ra xin ăn. Dùng xu trong Shop để mua áo, đồ chơi và nhà cho bé.','Feed your cat from Inventory. At zero energy, your cat rolls over for food. Spend coins in the Shop on outfits, toys and a cat house.')+'</p>'+
    '<div class="pet-care-actions">'+pageButton('inventory',t('Mở kho thức ăn','Open food inventory'))+
    pageButton('shop',t('Ghé Shop','Visit shop'))+'</div></div></details>';
  }

  function energyBar(pet){
   const label=t('Năng lượng','Energy');
   const tone=mood(pet.energy);
   return '<span class="pet-meter" data-energy-tone="'+tone+'"><span>'+t(...moods[tone])+' <b>'+pet.energy+' / 100</b></span>'+
    '<progress aria-label="'+label+'" value="'+pet.energy+'" max="100"></progress></span>';
  }

  function energyPanel(pet){
   const next=pet.energy>0
    ? '<b>+'+pet.nextReward+' EXP</b> '+t('sau','in')+' <span data-pet-countdown></span>'
    : t('Cho bé ăn để tạo EXP','Feed your cat to earn EXP');
   return '<div class="pet-energy">'+energyBar(pet)+'<div><span>'+next+'</span><span>'+
    t('Đã tạo ','Earned ')+pet.earnedExp+' EXP</span></div></div>';
  }

  function previewControls(){
   const choice=(operation,value,label,selected)=>'<button type="button" class="ghost" data-pet-op="'+operation+
    '" data-pet-target="'+value+'" aria-pressed="'+selected+'">'+label+'</button>';
   return '<p>'+t('Xem thử năng lượng. Chọn mèo và mức để xem bé phản ứng.',
    'Energy preview. Choose a cat and energy level to see its reaction.')+'</p>'+
    '<div class="pet-preview-options" role="group" aria-label="'+t('Chọn mèo','Choose a cat')+'">'+
    previewCats.map(cat=>choice('previewCat',cat,name(cat),cat===preview.breed)).join('')+'</div>'+
    '<div class="pet-preview-options" role="group" aria-label="'+t('Chọn năng lượng','Choose energy')+'">'+
    previewLevels.map(energy=>choice('previewEnergy',energy,energy+'% · '+t(...moods[mood(energy)]),energy===preview.energy)).join('')+'</div>'+
    button('closeEnergyPreview','',t('Thoát xem thử','Exit preview'));
  }

  function home(){
   const id=preview?.breed??state.active;
   const pet=preview??state.cats[id].pet;
   const hungry=pet.energy===0;
   const cats=Object.entries(state.cats).filter(([,cat])=>cat.pet);
   const gear=preview?'':Object.entries(state.items).map(([item])=>{
    const {kind}=state.shop[item];
    const label={
     equip:pet.outfit===item?t('Cởi áo','Take off'):t('Mặc áo','Equip'),
     play:t('Chơi cùng','Play'),
     place:state.placed[item]?t('Cất đi','Put away'):t('Đặt trong phòng','Place in room')
    }[kind];
    const use=state.placed[item]?button('play',item,item==='house'?t('Vào nhà','Enter house'):t('Cào móng','Scratch')):'';
    return card(item,state.placed[item]?t('Đang đặt trong phòng','In the room'):'','<div class="pet-item-actions">'+button(kind,item,label)+use+'</div>');
   }).join('');
   const camera=(op,label,icon)=>'<button type="button" class="ghost" data-pet-op="'+op+'" title="'+label+'" aria-label="'+label+'">'+icon+'</button>';
   return '<section class="pet-home"><div class="pet-stage" data-pet-cat="'+id+'" data-hungry="'+hungry+'">'+
    '<div class="pet-loading" role="status">'+t('Đang mở phòng 3D…','Opening the 3D room…')+'</div>'+
    '<div class="pet-camera">'+camera('zoomOut',t('Thu nhỏ','Zoom out'),'−')+camera('zoomIn',t('Phóng to','Zoom in'),'+')+
    camera('reset',t('Đặt lại góc nhìn','Reset view'),'↺')+'</div>'+
    '<span class="pet-camera-hint">'+t('Kéo để xoay · Chạm để vuốt ve','Drag to rotate · Tap to pet')+'</span></div>'+
    '<div class="pet-details"><h2>'+name(id)+'</h2>'+(preview?energyBar(pet):energyPanel(pet))+
    '<p class="pet-mood'+(hungry?' pet-hungry':'')+'">'+(hungry?t('Ọt ọt… Bé đang lăn ra xin ăn!','Your cat flopped over asking for food!'):t('Bé đang nhìn quanh','Your cat is looking around'))+'</p>'+
    (preview?previewControls():
    '<div class="pet-live-controls">'+actions.entries.map(action=>actionButton(action,id)).join('')+
    button('wake',id,t('Gọi dậy','Wake up'))+'</div>'+
    '<p>'+t('Bữa đã ăn','Meals')+' <strong>'+pet.meals+'</strong> · '+t('Lượt chơi','Play sessions')+' <strong>'+pet.plays+'</strong></p>'+
    (pet.outfit?'<p class="pet-accessory">'+picture(pet.outfit)+' '+t('Đang mặc','Wearing')+' '+name(pet.outfit)+'</p>':'')+
    Object.keys(state.placed).filter(item=>state.placed[item]).map(item=>'<p class="pet-accessory">'+picture(item)+' '+name(item)+'</p>').join('')+
    pageButton('inventory',t('Cho ăn','Feed'))+
    (canPreview()?'<div class="pet-preview-options">'+button('openEnergyPreview','',t('Xem thử 5 mức năng lượng','Preview 5 energy states'))+'</div>':''))+'</div></section>'+
    (!preview&&cats.length>1?'<section><h2>'+t('Mèo của bạn','Your cats')+'</h2><div class="pet-grid">'+cats.map(([cat,entry])=>card(cat,energyBar(entry.pet),button('select',cat,id===cat?t('Đang chăm','Active cat'):t('Chăm bé này','Select cat'),id===cat))).join('')+'</div></section>':'')+
    (gear?'<section><h2>'+t('Đồ dùng đã mua','Owned equipment')+'</h2><div class="pet-grid">'+gear+'</div></section>':'');
  }

  function inventory(){
   const pet=state.cats[state.active].pet;
   const full=pet.energy===100;
   return '<section><h2>'+t('Kho thức ăn','Food inventory')+'</h2><div class="pet-feeding"><strong>'+name(state.active)+'</strong>'+energyPanel(pet)+'</div><div class="pet-grid">'+Object.entries(sources).map(([id,source])=>{
    const count=state.food[id];
    const action=full&&state.demo?button('previewFeed',id,t('Xem thử','Preview')) :
     button('feed',id,full?t('Bé đã no','Full'):t('Cho ăn','Feed'),!count||full);
    return card(id,source+' · <strong>×'+count+'</strong><br><b class="pet-restore">+'+state.foodEnergy[id]+t(' năng lượng',' energy')+'</b>',action);
   }).join('')+'</div></section>';
  }

  function store(){
   const coins=n=>n+' '+t('xu','coins');
   const buy=(id,cost,owned)=>button('buy',id,owned?t('Đã sở hữu','Owned'):t('Mua','Buy'),owned||state.coins<cost);
   return '<section><h2>'+t('Nhận thêm mèo','Adopt cats')+'</h2><div class="pet-grid">'+
    Object.entries(state.cats).filter(([id])=>id!=='cow').map(([id,cat])=>card(id,coins(cat.cost)+' · '+t('Quà cấp ','Gift at level ')+cat.level,buy(id,cat.cost,!!cat.pet))).join('')+
    '</div></section><section><h2>'+t('Quần áo và đồ chơi','Clothes and toys')+'</h2><div class="pet-grid">'+
    Object.entries(state.shop).map(([id,item])=>card(id,coins(item.cost),buy(id,item.cost,!!state.items[id]))).join('')+
    '</div></section>';
  }

  function updateClock(){
   clearTimeout(energyTimer);
   if(!root.isConnected||!visible||!state?.unlocked)return;
   const elapsed=Date.now()-receivedAt;
   const next=Math.min(...Object.values(state.cats).filter(cat=>cat.pet?.energy>0).map(cat=>cat.pet.nextTickIn));
   if(!Number.isFinite(next))return;
   if(elapsed>=next){
    if(busy){energyTimer=setTimeout(updateClock,1000);return;}
    void refresh();
    onEnergyTick?.();
    return;
   }
   const clock=root.querySelector('[data-pet-countdown]');
   let delay=next-elapsed;
   if(clock){
    const remaining=state.cats[state.active].pet.nextTickIn-elapsed;
    const minutes=Math.ceil(remaining/60000);
    const hours=Math.floor(minutes/60);
    const duration=[];
    if(hours)duration.push(hours+t(' giờ','h'));
    if(minutes%60)duration.push((minutes%60)+t(' phút','m'));
    clock.textContent=duration.join(' ');
    delay=Math.min(delay,remaining%60000||60000);
   }
   energyTimer=setTimeout(updateClock,delay);
  }

  function render(){
   if(!root.isConnected)return;
   clearTimeout(energyTimer);
   const live='<p class="pet-status" data-pet-status role="status"></p>';
   if(!state.unlocked){
    root.innerHTML='<section class="pet-home pet-locked">'+picture('cow')+'<div class="pet-details"><h2>'+t('Mở khóa Pet ở cấp 5','Unlock Pet at level 5')+'</h2><p>'+t('Bạn sẽ nhận Mèo Bò Sữa khi đạt cấp 5.','You’ll receive Cow Cat at level 5.')+'</p><strong>'+level(state.level)+' / 5</strong></div></section>';
    return;
   }
   root.innerHTML='<header class="pet-header"><nav aria-label="Pet">'+Object.entries(petPages).map(([id,label])=>
    '<button type="button" class="ghost" data-pet-page="'+id+'" aria-pressed="'+(page===id)+'">'+label+'</button>').join('')+
    '</nav><span class="pet-coins" title="'+t('Thắng một trận Battlefield nhận một xu','Win a Battlefield match to earn one coin')+'">'+picture('coin')+' '+state.coins+' '+(state.demo?t('xu mẫu','demo coins'):t('xu','coins'))+'</span></header>'+live+
    '<div class="pet-content">'+(page==='home'?careGuide():'')+{home,inventory,shop:store}[page]()+'</div>';
   const guide=root.querySelector('.pet-care');
   if(guide){
    if(visible&&guide.open)window.WhCoreUtils.store(guideKey,true);
    guide.ontoggle=()=>{if(guide.isConnected)guideOpen=guide.open;};
   }
   status(message);
   syncWorld();
   updateClock();
  }

  function showRoomError(){
   const panel=root.querySelector('.pet-loading');
   if(!panel)return;
   panel.innerHTML='<span>'+t('Phòng 3D cần trình duyệt hỗ trợ WebGL 2.','The 3D room needs a browser with WebGL 2.')+'</span>'+button('reloadWorld','',t('Thử lại','Try again'));
  }

  function syncWorld(){
   const stage=page==='home'&&root.querySelector('.pet-stage');
   if(!stage||!visible){
    world?.active(false);
    return;
   }
   if(world){
    const pet=preview??state.cats[state.active].pet;
    stage.prepend(worldHost);
    stage.dataset.worldReady='true';
    world.update({breed:preview?.breed??state.active,outfit:pet.outfit,room:preview?{}:state.placed,mood:mood(pet.energy),preview});
    world.active(true);
    if(pendingAction){
     world.interact(...pendingAction);
     pendingAction=null;
    }
    return;
   }
   if(worldFailed){showRoomError();return;}
   if(worldLoading)return;
   worldLoading=true;
   import('/pet-world.mjs?v=energy-preview-1').then(({mountPetWorld})=>{
    if(!root.isConnected)return;
    world=mountPetWorld(worldHost,{
     onPet:()=>{if(!preview&&allowAction('pet')){status(t('Bé thích được bạn vuốt ve!','Your cat enjoyed the pets!'));react('pet');}},
     onDrink:()=>{if(!preview&&allowAction('drink'))react('drink');},
     onBehavior:behavior=>{
      const label=root.querySelector('.pet-mood');
      const messages={
       sit:t('Bé đang ngồi','Your cat is sitting'),
       lie:t('Bé đang nằm nghỉ','Your cat is lying down'),
       groom:t('Bé đang liếm chân rửa mặt','Your cat is washing its face'),
       wake:t('Bé đang thức dậy','Your cat is waking up'),
       run:t('Bé đang chạy','Your cat is running'),
       walk:t('Bé đang đi dạo','Your cat is walking'),
       jump:t('Bé đang nhảy','Your cat is jumping'),
       pet:t('Bé thích được vuốt ve','Your cat loves the attention'),
       sleep:t('Bé đang ngủ trong nhà','Your cat is asleep in its house'),
       feed:t('Bé đang ăn','Your cat is eating'),
       drink:t('Bé đang uống nước','Your cat is drinking'),
       house:t('Bé đang vào nhà','Your cat is going into its house'),
       idle:t('Bé đang nhìn quanh','Your cat is looking around'),
       hungry:t('Ọt ọt… Bé đang lăn ra xin ăn!','Your cat flopped over asking for food!')
      };
      if(label)label.textContent=messages[behavior]??t('Bé đang chơi','Your cat is playing');
     }
    });
    observer=new MutationObserver(()=>{
     if(!root.isConnected){clearTimeout(energyTimer);observer.disconnect();world.dispose();}
    });
    observer.observe(document.body,{childList:true,subtree:true});
    syncWorld();
   }).catch(error=>{
    console.warn('Pet 3D',error);
    observer?.disconnect();world?.dispose();world=null;
    worldFailed=true;pendingAction=null;worldHost.replaceChildren();
    const target=root.querySelector('.pet-stage');
    if(target)delete target.dataset.worldReady;
    showRoomError();
   }).finally(()=>{worldLoading=false;});
  }

  function react(kind,item){
   if(actions.required(kind)&&!allowAction(kind))return;
   const stage=root.querySelector('.pet-stage');
   if(!stage)return;
   if(world&&visible&&!worldHost.dataset.worldLost){world.interact(kind,item);return;}
   if(worldLoading)pendingAction=[kind,item];
  }

  async function refresh(){
   if(busy)return;
   busy=true;
   if(!state)root.innerHTML='<p role="status">'+t('Đang mở Pet…','Loading Pet…')+'</p>';
   try{
    state=await api('studentPet',{},true);
    receivedAt=Date.now();
    if(state.gifts?.length){page='home';guideOpen=true;}
    render();
    if(root.isConnected&&visible&&state.unlocked){
     celebrations?.room(user,language,state,()=>root.querySelector(state.gifts?.length?'.pet-care':'.pet-live-controls')?.scrollIntoView({block:'nearest'}));
    }
   }
   catch{
    root.innerHTML='<p class="pet-error" role="alert">'+t('Chưa tải được Pet.','Could not load Pet.')+'</p>'+button('retry','',t('Thử lại','Try again'));
   }finally{busy=false;}
  }

  root.onclick=async event=>{
   const tab=event.target.closest('[data-pet-page]');
   const action=event.target.closest('[data-pet-op]');
   if(busy||(!tab&&!action))return;
   if(tab){
    preview=null;page=tab.dataset.petPage;message='';render();
    root.querySelector('.pet-header [data-pet-page="'+page+'"]')?.focus();
    return;
   }
   const {petOp:operation,petTarget:target}=action.dataset;
   if(['openEnergyPreview','previewCat','previewEnergy','closeEnergyPreview'].includes(operation)){
    if(!canPreview())return;
    if(operation==='openEnergyPreview')preview={breed:state.active,energy:100};
    else if(!preview)return;
    else if(operation==='previewCat'&&previewCats.includes(target))preview={...preview,breed:target};
    else if(operation==='previewEnergy'&&previewLevels.includes(Number(target)))preview={...preview,energy:Number(target)};
    else if(operation==='closeEnergyPreview')preview=null;
    else return;
    pendingAction=null;
    render();
    world?.enableAudio();
    const focusOp=operation==='openEnergyPreview'?'previewCat':operation==='closeEnergyPreview'?'openEnergyPreview':operation;
    const focusTarget=operation==='openEnergyPreview'?preview.breed:target;
    root.querySelector('[data-pet-op="'+focusOp+'"][data-pet-target="'+focusTarget+'"]')?.focus({preventScroll:true});
    return;
   }
   if(preview&&!['zoomIn','zoomOut','reset','reloadWorld'].includes(operation))return;
   if(operation==='retry'){await refresh();return;}
   if(operation==='previewFeed'){
    page='home';message='';render();react('feed',target);return;
   }
   if(operation==='reloadWorld'){
    worldFailed=false;render();return;
   }
   if(['run','jump','drink','groom','sit','lie','wake','zoomIn','zoomOut','reset'].includes(operation)){
    react(operation,target);return;
   }
   if(operation==='pet'){
    if(!allowAction(operation))return;
    status(t('Bé thích được bạn vuốt ve!','Your cat enjoyed the pets!'));
    react('pet');return;
   }
   busy=true;
   action.disabled=true;
   status(t('Đang lưu…','Saving…'));
   try{
    state=await api('studentPetAction',{operation,target,cat:state.active},true);
    receivedAt=Date.now();
    if(['feed','equip','play','place'].includes(operation)||(operation==='buy'&&target==='house'))page='home';
    const adopted=operation==='buy'&&Object.hasOwn(state.cats,target);
    if(operation==='select')page='home';
    message={
     feed:t('Bé vừa ăn '+name(target).toLowerCase()+'!', 'Your cat just ate '+name(target).toLowerCase()+'!'),
     buy:t('Đã mua ','Purchased ')+name(target),
     play:t('Bé đang chơi với bạn!','Your cat is playing with you!'),
     equip:t('Đã cập nhật trang phục.','Outfit updated.'),
     place:t('Đã cập nhật phòng.','Room updated.')
    }[operation]||'';
    render();
    if(adopted&&visible&&root.isConnected){
     celebrations?.purchase(user,language,target,()=>{
      page='home';render();
      root.querySelector('[data-pet-op="select"][data-pet-target="'+target+'"]')?.click();
     });
    }
    if(['feed','play','equip'].includes(operation)||(operation==='place'&&state.placed[target])){
     root.querySelector('.pet-stage')?.scrollIntoView({block:'nearest'});
     react(operation,target);
    }
    if(['feed','equip','play'].includes(operation))root.querySelector('.pet-live-controls [data-pet-op="pet"]')?.focus({preventScroll:true});
    else root.querySelector('[data-pet-op="'+operation+'"][data-pet-target="'+target+'"]:not(:disabled)')?.focus();
   }catch(error){
    if(operation==='feed'&&error.status===409){
     busy=false;
     message=t('Mèo hoặc kho vừa thay đổi. Kiểm tra lại trước khi cho ăn.','Your cat or inventory changed. Check before feeding.');
     await refresh();
     return;
    }
    status(t('Chưa lưu được thao tác. Hãy thử lại.','Could not save this action. Please try again.'),true);
    action.disabled=false;
   }finally{busy=false;}
  };
  return {refresh,setVisible(value){
   visible=value;
   if(!visible)clearTimeout(energyTimer);
   syncWorld();
  }};
 }

 window.WhPet={mount,mood};
})();
