'use strict';

// Word Hunter library, assignments, protection, sharing and deletion. Dependencies are supplied by the composition root.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhCatalogActions = factory();
})(typeof window === 'object' ? window : null, () => {
function create({state, $, api, authSession, clone, copy, currentGame, downloadJSON, esc, linkFor, loadCloud, loadGame, modal, notify, pendingAssignments, pendingGameDeletes, pendingGameProtection, runtime, save, script, shareGame, store, student, teacher, uid, workspace}) {
  async function librarycategoryAction({id}) {
    if(id!=='vocabulary'&&id!=='paraphrase')return;
      if(authSession.user?.role==='student'){
        state.examLibraryCategory=id;
        store('examLibraryCategory',id);
        student();
      }else{
        state.libraryCategory=id;
        store('libraryCategory',id);
        teacher();
      }
      return;
  }

  async function toggleadminownedAction({g, id, scope}) {
    {
      if(authSession.user?.role!=='admin')throw Error('Admin access required.');
      if(!g||pendingGameProtection.has(id))return;
      const previous=g.adminOwned===true;
      const next=!previous;
      pendingGameProtection.add(id);
      g.adminOwned=next;
      teacher();
      const owner=authSession.snapshot();
      const request=workspace.enqueue(scope=>scope.request('setGameProtection',{id,protected:next}),owner);
      try{await request;if(authSession.isCurrent(owner))await loadCloud(owner)}
      catch(error){
        if(authSession.isCurrent(owner)){
          const current=workspace.data.games.find(game=>game.id===id);
          if(current)current.adminOwned=previous;
          if(authSession.user?.role==='admin')notify(error.message);
        }
      }finally{
        if(authSession.isCurrent(owner)){
          pendingGameProtection.delete(id);
          if(state.page==='library'&&$('.layout')&&authSession.user?.role==='admin')teacher();
        }
      }
      return;
    }
  }

  async function savegameAction({a}) {
    {const x=currentGame(a!=='savegame');workspace.data.games=workspace.data.games.filter(y=>y.id!==x.id);workspace.data.games.unshift(x);await save();state.editing=x.id;state.page='library';teacher();notify(a==='savegame'?'Draft saved.':'Game published.');if(a==='publishshare')await shareGame(x);return;}
  }

  async function editgameAction({g}) {
    loadGame(g);return;
  }

  async function duplicateAction({g}) {
    workspace.data.games.unshift({...clone(g),id:uid(),title:g.title+' (copy)',adminOwned:false,published:false,pinned:false,studentLibrary:false});await save();teacher();return;
  }

  async function pinAction({g}) {
    if(g.adminOwned&&authSession.user?.role!=='admin')throw Error('Duplicate this admin-managed game before changing it.');g.pinned=!g.pinned;await save();teacher();return;
  }

  async function renameAction({g}) {
    {const n=prompt('Game name',g.title);if(n===null)return;const f=prompt('Folder',g.folder||'');g.title=n.trim()||g.title;if(f!==null)g.folder=f;await save();teacher();return;}
  }

  async function togglepubAction({g}) {
    g.published=!g.published;if(!g.published)g.studentLibrary=false;await save();teacher();return;
  }

  async function assignlibraryAction({g, id, scope}) {
    {
      if(!g||pendingAssignments.has(id)||g.adminOwned&&authSession.user?.role!=='admin')return;
      const assigned=!g.studentLibrary;
      const previous={studentLibrary:g.studentLibrary,published:g.published};
      pendingAssignments.add(id);
      g.studentLibrary=assigned;
      if(assigned)g.published=true;
      teacher();
      const owner=authSession.snapshot();
      try{
        if(runtime.online){
          await workspace.enqueue(scope=>scope.request('setStudentAssignment',{id,assigned}),owner);
          if(authSession.isCurrent(owner))await loadCloud(owner);
        }else await save();
        if(authSession.isCurrent(owner))notify(assigned?'Assigned to the student library.':'Removed from the student library.');
      }catch(error){
        if(authSession.isCurrent(owner)){
          Object.assign(g,previous);
          if(authSession.user)notify(error.message);
        }
      }finally{
        if(authSession.isCurrent(owner)){
          pendingAssignments.delete(id);
          if(state.page==='library'&&$('.layout')&&(!runtime.online||authSession.user))teacher();
        }
      }
      return;
    }
  }

  async function deletegameAction({g, id, scope}) {
    {
      if(!g||g.adminOwned&&authSession.user?.role!=='admin')return;
      workspace.data.games=workspace.data.games.filter(game=>game.id!==id);
      teacher();
      if(!runtime.online){await save();return;}
      pendingGameDeletes.set(id,g);
      if(!state.gameDeleteBatch){
        // Group rapid clicks into one small request, ordered with existing workspace writes.
        const owner=authSession.snapshot();
        state.gameDeleteBatch=setTimeout(()=>{
          state.gameDeleteBatch=null;
          if(!authSession.isCurrent(owner))return;
          const batch=new Map(pendingGameDeletes);
          pendingGameDeletes.clear();
          if(!batch.size)return;
          void workspace.enqueue(async scope=>{
            try{
              const ids=[...batch.keys()];
              for(let i=0;i<ids.length;i+=200){
                const {deleted}=await scope.request('deleteGames',{ids:ids.slice(i,i+200)});
                for(const id of deleted)batch.delete(id);
              }
              if(batch.size)notify('Some games are protected and were kept.');await loadCloud(owner);
            }catch(error){if(scope.active())notify('Could not confirm game deletion: '+error.message);}
            finally{
              if(scope.active()){
                for(const [id,game] of batch)if(!workspace.data.games.some(item=>item.id===id))workspace.data.games.push(game);
                if(state.page==='library'&&$('.layout')&&authSession.user)teacher();
              }
            }
          },owner).catch(error=>{if(authSession.isCurrent(owner))notify(error.message);});
        },220);
      }
      return;
    }
  }

  async function sharegameAction({g}) {
    if(!g.published){g.published=true;await save();teacher()}await shareGame(g);return;
  }

  async function copylinkAction({g}) {
    await shareGame(g);return;
  }

  async function inviteAction({g}) {
    {const name=prompt('Student display name');if(!name?.trim())return;const r=await api('invite',{id:g.id,name:name.trim()},true);await copy(linkFor(g,r.invite));return;}
  }

  async function qrAction({g}) {
    {const url=linkFor(g);await script('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js','QRCode');modal({title:'Student QR code',body:`<div id="qrcode" style="display:grid;place-items:center;margin:15px"></div><p style="overflow-wrap:anywhere">${esc(url)}</p><button class="primary" id="qrCopy">Copy link</button>`});new QRCode($('#qrcode'),{text:url,width:220,height:220});$('#qrCopy').onclick=()=>copy(url);return;}
  }

  async function backupAction({}) {
    downloadJSON();return;
  }
  return Object.freeze({
    'librarycategory': librarycategoryAction,
    'toggleadminowned': toggleadminownedAction,
    'savegame': savegameAction,
    'publish': savegameAction,
    'publishshare': savegameAction,
    'editgame': editgameAction,
    'duplicate': duplicateAction,
    'pin': pinAction,
    'rename': renameAction,
    'togglepub': togglepubAction,
    'assignlibrary': assignlibraryAction,
    'deletegame': deletegameAction,
    'sharegame': sharegameAction,
    'copylink': copylinkAction,
    'invite': inviteAction,
    'qr': qrAction,
    'backup': backupAction
  });
}
return {create};
});
