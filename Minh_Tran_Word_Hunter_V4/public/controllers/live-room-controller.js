'use strict';

// Word Hunter host controller owns room creation, the leaderboard and its polling
// lifecycle, podium presentation and all corresponding delegated actions.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhLiveRoomController = factory();
})(typeof window === 'object' ? window : null, () => {
function create({$, api, copy, load, store, teacher, esc, duration, allowedModes, practiceLabels,
    modal, closemodal, Board, location, document}) {
  let teacherRoomId='';
  let roomBoardTimer;
  let roomBoardCache;
  let roomBoardLoading=false;
  let podiumBoard=[];
  let removingStudent=false;
  function roomLink(id) {
    const url=new URL(location.href);
    url.search=''; url.hash=''; url.searchParams.set('room',id);
    return url.href;
  }
  function liveRoomDesign(g) {
    const modes=allowedModes(g);
    modal({title:'Thiết lập Live Room',body:`<p>${esc(g.title)} · ${g.questions.length} câu trong bài gốc</p>
      <div class="grid">
        <label class="field"><span>Dạng câu hỏi</span><select id="roomPractice">${modes.map(t=>`<option value="${esc(t)}">${esc(practiceLabels[t])}</option>`).join('')}</select></label>
        <label class="field"><span>Hiển thị đáp án</span><select id="roomMotion"><option value="static">Static · cố định</option><option value="floating">Floating · di chuyển</option></select></label>
        <label class="field"><span>Tốc độ di chuyển</span><select id="roomSpeed"><option>Slow</option><option selected>Normal</option><option>Fast</option></select></label>
        <label class="checkline"><input id="roomSound" type="checkbox" checked> Âm thanh</label>
        <label class="checkline"><input id="roomMascot" type="checkbox" ${g.mascot!==false?'checked':''}> Linh vật</label>
      </div>
      <p>Phòng dùng giới hạn thời gian, số lần thử, điểm trừ và trợ giúp của bài đã lưu. Câu đúng ngay lần đầu có thể nhận thêm tối đa bằng điểm gốc, giảm dần trong 10 giây.</p>
      <button class="primary" data-act="createroom" data-id="${esc(g.id)}">Tạo phòng</button>`});
  }
  function openRoomBoard(room) {
    closemodal();
    teacherRoomId=room.id;
    roomBoardCache=new Board((a,b)=>Number(a.status==='waiting')-Number(b.status==='waiting')||b.score-a.score||b.first-a.first||b.accuracy-a.accuracy||(a.seconds??Infinity)-(b.seconds??Infinity)||a.id.localeCompare(b.id));
    const boardView=modal({title:'Live Room · '+esc(room.title),body:`<div class="race-controls"><label class="field"><span>Link gửi cho học sinh</span><input id="roomShareLink" readonly value="${esc(roomLink(room.id))}"></label>
      <div class="row"><button class="ghost" data-act="fullscreenroom" ${document.fullscreenEnabled?'':'hidden'}>⛶ Toàn màn hình</button><button class="ghost" data-act="copyroom">Sao chép link</button><button class="primary" data-act="launchroom" ${room.started?'hidden':''}>Bắt đầu cuộc đua</button><button class="primary race-reveal" data-act="revealroom" hidden>Công bố kết quả</button></div></div>
      ${room.revealed?'':`<reasy-music phase="${room.started?'play':'lobby'}"></reasy-music>`}
      <div id="roomRevealConfirm" class="notice" hidden><p>Chốt thứ hạng theo điểm hiện tại và đóng phòng với lượt mới.</p><div class="row"><button class="primary" data-act="confirmreveal">Chốt và công bố</button><button class="ghost" data-act="cancelreveal">Hủy</button></div></div><section id="roomPodium" class="race-podium" hidden aria-labelledby="podiumTitle"></section><p id="roomStatus" role="status">${room.started?'Đang diễn ra':'Đang chờ giáo viên bắt đầu'}</p>
      <div class="tablewrap race-table"><table><thead><tr><th>Hạng</th><th>Học sinh</th><th>Điểm</th><th>Chính xác</th><th>Tiến độ</th><th>Đúng lần đầu</th><th>Thời gian</th></tr></thead><tbody id="roomBoardRows"></tbody></table></div>`});
    boardView.classList.add('race-overlay');
    const panel=boardView.querySelector('.modal');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    const heading=panel.querySelector('h2');
    heading.id='raceTitle';
    panel.setAttribute('aria-labelledby',heading.id);
    boardView.querySelector('[data-act=closemodal]').setAttribute('aria-label','Đóng bảng đua');
    void refreshRoomBoard(room.id);
  }
  async function refreshRoomBoard(id) {
    if(teacherRoomId!==id||!$('#roomBoardRows'))return;
    if(document.hidden||roomBoardLoading){roomBoardTimer=setTimeout(()=>void refreshRoomBoard(id),2000);return;}
    roomBoardLoading=true;
    const cache=roomBoardCache;
    try {
      const result=await api('roomBoard',{id,versions:cache.versions},true);
      const rows=$('#roomBoardRows');
      if(!rows||teacherRoomId!==id||cache!==roomBoardCache)return;
      const room=result.room,board=cache.apply(result);
      const music=rows.closest('.modal')?.querySelector('reasy-music');
      if(room.revealed)music?.remove();
      else music?.setAttribute('phase',room.started?'play':'lobby');
      rows.innerHTML=board.map((r,i)=>`<tr class="race-place-${r.status!=='waiting'&&i<3?i+1:'other'}"><td><span class="race-rank">${r.status==='waiting'?'—':i+1}</span></td><td class="race-name"><span class="live-student-name">${esc(r.name)}${!room.revealed&&r.id?`<button type="button" class="ghost live-remove-student" data-act="roomremovestudent" data-id="${esc(r.id)}" title="Loại khỏi phòng" aria-label="Loại ${esc(r.name)} khỏi phòng">×</button>`:''}</span></td><td class="race-score">${esc(r.score)}</td><td><span class="race-accuracy">${r.accuracy}%</span></td><td><span class="race-progress ${r.status==='finished'?'finished':''}">${r.status==='waiting'?'Đang chờ':r.done+'/'+r.total+(r.status==='finished'?' · Hoàn thành':'')}</span></td><td>${r.first}</td><td>${r.seconds==null?'—':duration(r.seconds)}</td></tr>`).join('')||'<tr><td colspan="7">Chưa có lượt chơi.</td></tr>';
      podiumBoard=board;
      const waiting=board.filter(r=>r.status==='waiting').length;
      $('#roomStatus').textContent=room.revealed?'Đã công bố · '+board.length+' lượt xếp hạng':room.started?'Đang diễn ra · '+board.length+' học sinh':'Đang chờ giáo viên bắt đầu · '+waiting+' học sinh đã vào phòng';
      const reveal=$('[data-act=revealroom]');
      reveal.hidden=!room.started||!board.some(r=>r.status!=='waiting');
      reveal.textContent=room.revealed?'Chiếu lại bục vinh danh':'Công bố kết quả';
      reveal.dataset.revealed=String(room.revealed);
      $('[data-act=launchroom]').hidden=!!room.started;
    }catch(error){if(teacherRoomId===id&&cache===roomBoardCache&&$('#roomStatus'))$('#roomStatus').textContent='Chưa tải được bảng xếp hạng. Đang thử lại…';}
    finally{if(cache===roomBoardCache)roomBoardLoading=false;}
    if(teacherRoomId===id&&cache===roomBoardCache&&$('#roomBoardRows')&&$('[data-act=revealroom]').dataset.revealed!=='true')roomBoardTimer=setTimeout(()=>void refreshRoomBoard(id),2000);
  }
  function showRacePodium(board){
    const podium=$('#roomPodium');
    if(!podium||!board.length)return;
    const top=board.slice(0,3);
    podium.hidden=false;
    podium.innerHTML=`<div class="race-sparks" aria-hidden="true"></div><h2 id="podiumTitle">Bục vinh danh</h2>
      <div class="podium-grid" data-count="${top.length}">${[1,0,2].filter(i=>top[i]).map(i=>`<article class="podium-place podium-place-${i+1}"><span class="podium-medal" aria-label="Hạng ${i+1}">${['🥇','🥈','🥉'][i]}</span><strong>${esc(top[i].name)}</strong><span>${top[i].score} điểm</span></article>`).join('')}</div>
      <button class="ghost" data-act="hidepodium">Xem bảng xếp hạng</button>`;
    podium.scrollIntoView({block:'start'});
    podium.querySelector('button').focus({preventScroll:true});
  }
  async function designroomAction({g}) {
    liveRoomDesign(g);return;
  }

  async function createroomAction({b, id}) {
    {
      b.disabled=true;
      try{const {room}=await api('createRoom',{gameId:id,practice:$('#roomPractice').value,motion:$('#roomMotion').value,speed:$('#roomSpeed').value,sound:$('#roomSound').checked,mascot:$('#roomMascot').checked},true);store('lastLiveRoom',room);teacher();openRoomBoard(room);}finally{b.disabled=false;}
      return;
    }
  }

  async function openlastroomAction({}) {
    {const room=load('lastLiveRoom',null);if(room)openRoomBoard(room);return;}
  }

  async function launchroomAction({b}) {
    {
      const roomId=teacherRoomId;b.disabled=true;
      try{const {room}=await api('startRoom',{id:roomId},true);store('lastLiveRoom',room);clearTimeout(roomBoardTimer);await refreshRoomBoard(roomId);}finally{b.disabled=false;}
      return;
    }
  }

  async function fullscreenroomAction({}) {
    {
      const overlay=$('.race-overlay');
      if(!overlay)return;
      if(document.fullscreenElement===overlay)await document.exitFullscreen();
      else if(overlay.requestFullscreen)await overlay.requestFullscreen();
      return;
    }
  }

  async function revealroomAction({b}) {
    {
      if(b.dataset.revealed==='true'){showRacePodium(podiumBoard);return;}
      $('#roomRevealConfirm').hidden=false;
      $('[data-act=confirmreveal]').focus();
      return;
    }
  }

  async function cancelrevealAction({}) {
    $('#roomRevealConfirm').hidden=true;$('[data-act=revealroom]').focus();return;
  }

  async function confirmrevealAction({b}) {
    {
      const idRoom=teacherRoomId;
      if(!idRoom)return;
      b.disabled=true;
      try{
        const {board}=await api('revealRoom',{id:idRoom},true);
        if(teacherRoomId!==idRoom)return;
        clearTimeout(roomBoardTimer);
        await refreshRoomBoard(idRoom);
        const confirmation=$('#roomRevealConfirm');
        if(confirmation)confirmation.hidden=true;
        showRacePodium(board);
      }finally{b.disabled=false;}
      return;
    }
  }

  async function hidepodiumAction({}) {
    $('#roomPodium').hidden=true;$('[data-act=revealroom]').focus();return;
  }

  async function copyroomAction({}) {
    await copy(roomLink(teacherRoomId));return;
  }

  async function roomremovestudentAction({b,id}) {
    const roomId=teacherRoomId;
    if(!roomId||removingStudent||!window.confirm('Loại học sinh này khỏi phòng?'))return;
    removingStudent=true;b.disabled=true;
    try{
      await api('roomRemoveStudent',{id:roomId,session:id},true);
      if(teacherRoomId!==roomId)return;
      clearTimeout(roomBoardTimer);
      await refreshRoomBoard(roomId);
    }finally{removingStudent=false;b.disabled=false;}
  }

  const actions = Object.freeze({
    'roomremovestudent': roomremovestudentAction,
    'designroom': designroomAction,
    'createroom': createroomAction,
    'openlastroom': openlastroomAction,
    'launchroom': launchroomAction,
    'fullscreenroom': fullscreenroomAction,
    'revealroom': revealroomAction,
    'cancelreveal': cancelrevealAction,
    'confirmreveal': confirmrevealAction,
    'hidepodium': hidepodiumAction,
    'copyroom': copyroomAction
  });
  function close() {
    clearTimeout(roomBoardTimer);teacherRoomId='';roomBoardCache=null;roomBoardLoading=false;podiumBoard=[];
  }
  function install() {
    document.addEventListener('fullscreenchange',()=>{
      const button=$('[data-act=fullscreenroom]');
      if(button)button.textContent=document.fullscreenElement?'Thoát toàn màn hình':'⛶ Toàn màn hình';
    });
  }
  return {actions, install, close, openRoomBoard};
}
return {create};
});
