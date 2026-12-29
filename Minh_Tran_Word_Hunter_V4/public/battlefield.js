'use strict';
window.WhBattlefield=(()=>{
  let dispose=()=>{};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const names={exam:'Word Hunter',scan:'Scanning Zone',decision:'Critical Strike',studio:'Reading Studio',escape:'Escape Room'};
  const button=(text,action,cls='ghost')=>`<button type="button" class="${cls}" data-battle="${action}">${text}</button>`;
  const medals={1:"gold",2:"silver",3:"bronze"};
  function leaderboardRow(row){
    const medal=medals[row.rank];
    const rank=esc(row.rank);
    return `<tr class="${row.me?'battle-me':''}"${medal?` data-medal="${medal}"`:''}>
      <td>${medal?`<strong class="battle-medal">${rank}</strong>`:rank}</td>
      <td>${esc(row.name)}${row.me?'<span class="battle-you">You</span>':''}</td>
      <td><strong>${esc(row.level)}</strong></td><td>${esc(row.title||'—')}</td><td>${esc(row.totalExp)}</td></tr>`;
  }
  function mount(root,{api,user,roomId}){
    dispose();const abort=new AbortController(),{signal}=abort;
    let tab='Friendly',maps=[],room=null,me=null,question=null,passage='',busy=false,poll,ticker,waiting=false,matching=false,lastKey='',selected=[],pending=null,feedback='',hint='',range=null,scanSelection=null;
    const call=(action,payload={})=>api(action,payload,true);
    let expChange=null,homeRequest=0;
    const alive=()=>!signal.aborted&&root.isConnected;
    const clear=()=>{clearInterval(poll);clearInterval(ticker);};
    dispose=()=>{clear();abort.abort();if(waiting)void call('battleCancel').catch(()=>{});};
    const show=html=>{if(alive())root.innerHTML=html;};
    const setStatus=value=>{const el=root.querySelector('[data-battle-status]');if(el)el.textContent=value;};
    function tabs(){return `<nav class="battle-tabs">${['Friendly','Tournament','Leaderboard'].map(name=>button(name,'tab-'+name,tab===name?'primary':'ghost')).join('')}</nav>`;}
    async function home(){
      if(!alive())return;
      const request=++homeRequest;
      clear();room=null;lastKey='';history.replaceState({},'','/battlefield');
      show(tabs()+'<div class="panel">Loading Battlefield…</div>');
      if(tab==='Leaderboard'){
        const result=await call('battleRankings');
        if(request!==homeRequest)return;
        const mine=result.mine;
        show(tabs()+`<section class="battle-hero"><h2>Level Leaderboard</h2>${user.demoStudent?'<p>Demo account · Unranked</p>':mine?`<p>Level <strong>${mine.level}</strong> · ${mine.totalExp} EXP${mine.rank?` · Rank #${mine.rank}`: ''}</p>`: ''}</section>
          <section class="panel"><div class="tablewrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Level</th><th>Title</th><th>EXP</th></tr></thead>
          <tbody>${result.rows.map(leaderboardRow).join('')||'<tr><td colspan="5">No players have earned EXP yet.</td></tr>'}</tbody></table></div></section>`);return;
      }
      const exp=user.role==='student'?await call('studentExp').catch(()=>null):null;
      if(request!==homeRequest)return;
      const locked=exp?.totalExp===0&&!user.demoStudent;
      const lockMessage='<p>Earn EXP in a learning mode to join or create a battle.</p>';
      if(tab==='Tournament'){
        show(tabs()+`<section class="battle-hero battle-arena"><h2>Online Arena</h2><p>Random opponent. Random map. Win +40 EXP · Loss −15 EXP.</p>${user.role==='student'?(locked?lockMessage:button('⚔ Find opponent','match','primary')):'<p>Ranked matches are available to Student accounts.</p>'}</section><p role="status" data-battle-status></p>`);return;
      }
      if(!maps.length)maps=(await call('battleMaps')).maps;
      if(request!==homeRequest)return;
      show(tabs()+`<section class="battle-hero"><h2>Challenge your friends</h2><p>Play head-to-head or compete in two teams. Win +35 EXP · Loss −15 EXP.</p>${locked?lockMessage:''}</section><div class="battle-create"><section class="panel game-card"><h2>Create battle</h2><form data-battle-create><label class="field"><span>Match type</span><select name="mode"><option value="duel">Duel · 1 vs 1</option><option value="team">Team battle</option></select></label><label class="field"><span>Map library</span><select name="kind">${Object.entries(names).map(([kind,label])=>`<option value="${kind}">${label}</option>`).join('')}</select></label><label class="field"><span>Map</span><select name="mapId"></select></label><label class="field"><span>Time limit (minutes)</span><input type="number" min="1" max="60" name="minutes" value="10" required></label><label class="checkline"><input type="checkbox" name="helps" checked> Allow help tools</label><button type="submit" class="primary" ${locked?'disabled':''}>Create room</button></form></section><section class="panel game-card"><h2>Join with a code</h2><form data-battle-join><label class="field"><span>Room code</span><input name="code" maxlength="8" placeholder="8-character code" required></label><button type="submit" class="primary" ${locked?'disabled':''}>Join battle</button></form></section></div><p role="status" data-battle-status></p>`);
      updateMaps();
    }
    function updateMaps(){
      const form=root.querySelector('[data-battle-create]');if(!form)return;
      form.elements.mapId.innerHTML=maps.filter(map=>map.kind===form.elements.kind.value).map(map=>`<option value="${esc(map.id)}">${esc(map.title)} · ${map.count} questions</option>`).join('');
    }
    const canRemove=()=>isHost()&&['teacher','admin'].includes(user.role)&&room.kind==='Friendly'&&['waiting','active'].includes(room.status);
    function teams(){
      return [1,2].map(team=>{const players=room.players.filter(p=>p.team===team),score=players.reduce((n,p)=>n+p.score,0);
        return `<article class="battle-team team-${team}"><h3>Team ${team===1?'Blue':'Red'} <strong>${score}</strong></h3>${players.map(p=>`<div class="battle-player"><span>${esc(p.name)}${p.id===me?.id?' (You)':''}</span><small>${room.status==='waiting'?'Ready':p.index+'/'+room.map.count+' · '+p.score+' pts'}</small>${room.status==='waiting'&&isHost()? `<button type="button" class="tiny ghost" data-battle="switch-team" data-player="${esc(p.id)}" data-team="${team===1?2:1}">Move</button>`:''}${canRemove()?'<button type="button" class="ghost live-remove-student" data-battle="remove-student" data-player="'+esc(p.id)+'" title="Remove from room" aria-label="Remove '+esc(p.name)+' from room">×</button>':''}</div>`).join('')||'<p>Waiting for players…</p>'}</article>`;}).join('');
    }
    let hostId='';
    function isHost(){return hostId===room?.host;}
    function header(){return `<section class="battle-hero"><div class="row"><span class="tag">${esc(room.kind)} · ${esc(room.mode)}</span><span class="grow"></span>${button('← Battlefield','back')}</div><h2>${esc(room.map.title)}</h2><p>${esc(names[room.map.kind])} · ${room.map.count} questions · ${room.helps?'Help enabled':'No help tools'}</p><div data-battle-clock></div></section><div class="battle-teams" data-battle-teams>${teams()}</div>`;}
    function render(force=false){
      if(!room||!alive())return;
      const key=[room.status,me?.index,me?.finishedAt,room.winner,question?.prompt].join('|');
      if(!force&&key===lastKey){const board=root.querySelector('[data-battle-teams]');if(board)board.innerHTML=teams();tick();return;}
      lastKey=key;
      let body='';
      if(room.status==='waiting'){
        body=`<section class="panel"><h2>Battle lobby</h2><p>Room code <strong class="battle-code">${esc(room.code)}</strong></p><label class="field"><span>Invite link</span><input readonly value="${location.origin}/battlefield/${room.id}"></label><div class="row">${button('Copy link','copy')}${isHost()?button('Random teams','random')+button('Start battle','start','primary'):'Waiting for the host…'}</div></section>`;
      }else if(room.status==='finished'){
        body=`<section class="battle-victory"><div class="battle-trophy">🏆</div><h2>${room.winner===0?'Draw!':(room.winner===me?.team?'Victory!':me?'Battle finished':'Team '+(room.winner===1?'Blue':'Red')+' wins!')}</h2><p>${room.winner?'Winning team: '+(room.winner===1?'Blue':'Red'):'Both teams scored equally.'}</p>${expChange===null?'':`<p class="battle-points">${expChange>0?'+':''}${expChange} EXP</p>`}${button('View Leaderboard','tab-Leaderboard','primary')}</section>`;
      }else if(Date.now()<room.startedAt||me&&!me.finishedAt&&!question){
        body='<section class="battle-countdown"><div>⚔</div><h2>Get ready!</h2><strong data-battle-countdown></strong></section>';
      }else if(!me||me.finishedAt){body='<section class="panel"><h2>Battle in progress</h2><p>Waiting for the other players to finish.</p></section>';}
      else if(question){
        const q=question;
        const optionHtml=q.options?.length?`<div class="battle-options">${q.options.map(o=>`<button type="button" class="ghost battle-option" data-battle="option" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>`:q.format==='scan'?'<p>Select the matching words in the passage, then confirm.</p>':Array.from({length:q.blankCount||1},(_,i)=>`<label class="field"><span>Answer ${i+1}</span><input name="answer" required maxlength="2000" autocomplete="off"></label>`).join('');
        body=`<div class="battle-play"><section class="panel"><span class="tag">Question ${me.index+1} / ${room.map.count}</span><h2>${esc(q.prompt)}</h2>${q.context?`<p>${esc(q.context)}</p>`:''}${q.original?`<p>${esc(q.original)}</p>`:''}${q.image?`<img class="battle-diagram" src="${esc(q.image)}" alt="Question diagram">`:''}<form data-battle-answer>${optionHtml}<div class="row"><button class="primary" type="submit">Submit answer</button>${room.helps?button('Hint','hint'):''}</div></form><p data-battle-feedback role="status">${esc(feedback)}</p><p data-battle-hint>${esc(hint)}</p></section>${passage?`<article class="panel"><h3>Passage</h3><div class="battle-passage" data-battle-passage>${esc(passage)}</div></article>`:''}</div>`;
      }
      show(header()+body+'<p role="status" data-battle-status></p>');tick();
    }
    function tick(){
      if(!room||room.status!=='active')return;
      const now=Date.now(),left=Math.max(0,Math.ceil((room.deadline-now)/1000)),clock=root.querySelector('[data-battle-clock]');
      if(clock)clock.textContent='Time left '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      const countdown=root.querySelector('[data-battle-countdown]');
      if(countdown){countdown.textContent=now<room.startedAt?Math.ceil((room.startedAt-now)/1000):'GO!';}
    }
    function receive(value,force=false){
      if(!alive())return;
      room=value.room;me=value.me;question=value.question;hostId=value.actor||hostId;
      expChange=Number.isFinite(value.expChange)?value.expChange:null;
      if(value.passage!==undefined)passage=value.passage;
      if(value.feedback){feedback=value.feedback.correct===undefined?'':value.feedback.correct?'Correct! +'+value.feedback.points:'Incorrect · 0 points';}
      render(force);
    }
    async function enter(id){
      if(!alive())return;
      homeRequest++;
      clear();waiting=false;selected=[];pending=null;feedback='';hint='';range=null;lastKey='';history.replaceState({},'','/battlefield/'+id);
      const joined=await call('battleJoin',{roomId:id,includePassage:true});
      if(!alive())return;
      receive(joined,true);
      poll=setInterval(()=>void refresh(),2000);ticker=setInterval(tick,250);
    }
    async function refresh(){
      if(!alive()||!room||busy||document.hidden||room.status==='finished')return;
      busy=true;
      try{receive(await call('battleState',{roomId:room.id}));}
      catch(error){
        if(error.status===403){clear();room=null;show(tabs()+'<section class="panel" role="status">'+esc(error.message)+'</section>');}
        else setStatus(error.message);
      }finally{busy=false;}
    }
    async function match(){
      if(!waiting||matching)return;
      matching=true;
      try{const result=await call('battleMatch');if(!alive()||!waiting)return;if(result.roomId){clear();await enter(result.roomId);}else setStatus('Searching for a student…');}
      catch(e){setStatus(e.message);}
      finally{matching=false;}
    }
    document.addEventListener('selectionchange',()=>{
      if(question?.format!=='scan')return;
      const selection=window.getSelection(),node=root.querySelector('[data-battle-passage]');
      if(!node||!selection?.rangeCount||selection.isCollapsed)return;
      const r=selection.getRangeAt(0);if(!node.contains(r.startContainer)||!node.contains(r.endContainer))return;
      const before=r.cloneRange();before.selectNodeContents(node);before.setEnd(r.startContainer,r.startOffset);const text=r.toString();
      scanSelection={start:before.toString().length+text.length-text.trimStart().length,end:before.toString().length+text.trimEnd().length};
    },{signal});
    root.addEventListener('change',e=>{if(e.target.name==='kind')updateMaps();},{signal});
    root.addEventListener('submit',async e=>{
      if(!e.target.matches('[data-battle-create],[data-battle-join],[data-battle-answer]'))return;
      e.preventDefault();if(busy)return;busy=true;
      try{
        const form=new FormData(e.target);
        if(e.target.matches('[data-battle-create]')){const r=await call('battleCreate',{...Object.fromEntries(form),helps:form.has('helps'),minutes:Number(form.get('minutes'))});await enter(r.roomId);}
        else if(e.target.matches('[data-battle-join]')){const r=await call('battleFind',{code:form.get('code')});await enter(r.roomId);}
        else{
          let value;
          if(question.format==='scan'){
            if(!scanSelection)throw Error('Select words in the passage.');
            value=scanSelection;
          }else value=question.options?.length?selected:form.getAll('answer');
          if(!pending)pending={roomId:room.id,index:me.index,value,request:crypto.randomUUID()};
          const r=await call('battleAnswer',pending);pending=null;selected=[];scanSelection=null;hint='';range=null;receive(r,true);
        }
      }catch(error){setStatus(error.message);}finally{busy=false;}
    },{signal});
    root.addEventListener('click',async e=>{
      const target=e.target.closest('[data-battle]');if(!target||busy)return;const action=target.dataset.battle;
      if(action==='option'){const value=target.dataset.value;if(question.format==='many'){selected=selected.includes(value)?selected.filter(v=>v!==value):[...selected,value];}else selected=[value];for(const el of root.querySelectorAll('[data-battle=option]'))el.classList.toggle('selected',selected.includes(el.dataset.value));return;}
      busy=true;
      try{
        if(action.startsWith('tab-')||action==='back'){if(waiting)await call('battleCancel');waiting=false;tab=action==='back'?'Friendly':action.slice(4);await home();}
        else if(action==='match'){waiting=true;target.disabled=true;setStatus('Searching for a student…');target.after(Object.assign(document.createElement('button'),{textContent:'Cancel search',className:'ghost'}));target.nextSibling.dataset.battle='cancel';poll=setInterval(()=>void match(),3500);void match();}
        else if(action==='cancel'){waiting=false;await call('battleCancel');await home();}
        else if(action==='copy'){await navigator.clipboard.writeText(location.origin+'/battlefield/'+room.id);setStatus('Link copied.');}
        else if(action==='start'||action==='random'||action==='switch-team')receive(await call(action==='start'?'battleStart':action==='random'?'battleRandom':'battleTeam',{roomId:room.id,playerId:target.dataset.player,team:Number(target.dataset.team)}),true);
        else if(action==='remove-student'&&canRemove()){
          if(confirm('Remove this student from the room?'))receive(await call('battleRemoveStudent',{roomId:room.id,playerId:target.dataset.player}),true);
        }
        else if(action==='hint'){const r=await call('battleHint',{roomId:room.id});hint=r.feedback?.hint||'';range=r.feedback?.range;if(range){const node=root.querySelector('[data-battle-passage]');if(node)node.innerHTML=esc(passage.slice(0,range.start))+'<mark>'+esc(passage.slice(range.start,range.end))+'</mark>'+esc(passage.slice(range.end));}root.querySelector('[data-battle-hint]').textContent=hint;}
      }catch(error){setStatus(error.message);}finally{busy=false;}
    },{signal});
    void (roomId?enter(roomId):home()).catch(error=>show(tabs()+'<section class="panel">'+esc(error.message)+'</section>'));
  }
  return {mount,unmount:()=>{const cleanup=dispose;dispose=()=>{};cleanup();}};
})();
