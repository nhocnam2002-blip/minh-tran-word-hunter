'use strict';

const {winnerFor,matchExp}=require('./battlefield.cjs');
const {pendingGifts}=require('./student-pet.cjs');
const {energyAt}=require('./pet-energy.cjs');

const maxLevel = 130;
const expTiers = [
  {through:5, increase:10},
  {through:15, increase:15},
  {through:30, increase:20},
  {through:45, increase:25},
  {through:60, increase:30},
  {through:75, increase:35},
  {through:90, increase:40},
  {through:115, increase:45},
  {through:130, increase:50}
];
const levelThresholds = [0, 0];
let requiredExp = 30;
for (let level = 2; level <= maxLevel; level++) {
  levelThresholds.push(levelThresholds[level - 1] + requiredExp);
  requiredExp += expTiers.find(tier => level <= tier.through).increase;
}

function levelFor(totalExp) {
  const level = levelThresholds.findLastIndex(threshold => totalExp >= threshold);
  const threshold = levelThresholds[level];
  return {
    level,
    totalExp,
    exp: totalExp - threshold,
    nextExp: level === maxLevel ? 0 : levelThresholds[level + 1] - threshold
  };
}

function titleFor(games) {
  if (games >= 100) return 'Grand Scholar';
  if (games >= 50) return 'Scholarly Strategist';
  if (games >= 10) return 'Curious Explorer';
  return '';
}

function earnedExp(mode, row) {
  switch (mode) {
    case 'word':
      return row.attempts > 0 && row.total > 0 && row.completed !== false ? (row.accuracy > 80 ? 15 : 10) : 0;
    case 'scan':
      return Number.isFinite(row.wrong) ? (row.wrong < 20 ? 20 : 15) : 0;
    case 'decision':
      return row.answers?.length ? (row.answers.filter(answer => answer.correct === true).length * 5 > row.answers.length * 4 ? 25 : 20) : 0;
    case 'reading':
      if (!(row.count > 0)) return 0;
      if (row.mode === 'studio') {
        return row.answers?.some(Boolean) ? (row.score * 5 > row.count * 4 ? 30 : 25) : 0;
      }
      if (row.mode === 'escape' && row.index >= row.count) {
        return row.count * 5 >= (row.count + (row.wrong || 0)) * 4 ? 35 : 30;
      }
      return 0;
    default: return 0;
  }
}

function balances(events) {
  let exp=0,peak=0;
  events.sort((a,b)=>a.at-b.at||b.exp-a.exp);
  for(const event of events){
    exp=Math.max(0,exp+event.exp);
    peak=Math.max(peak,exp);
  }
  return {exp,peak};
}

const timestamp = value => (typeof value === 'number' ? value : Date.parse(value)) || 0;

async function visitRows(db, table, base, visit) {
  let query = base;
  for (;;) {
    const rows = await db(table,query);
    rows.forEach(visit);
    if (rows.length < 400) return;
    query = base+'&id=gt.'+encodeURIComponent(rows.at(-1).id);
  }
}

const sources = [
  {mode:'evidence', prefix:'word-escape-', fields:['awards','wins'], filters:'&data->>awards=not.is.null'},
  {mode:'evidence', prefix:'word-evidence-', fields:['awards','wins'], filters:'&data->>wins=gt.0'},
  {mode:'word', table:'wh_results', doc:'result', fields:['gameId','total','completed','accuracy','attempts'], filters:'&result->>attempts=gt.0&result->>gameId=not.is.null'},
  {mode:'scan', prefix:'scan-progress-', fields:['wrong'], filters:'&data->>completed=eq.true'},
  {mode:'scan', prefix:'scan-player-', fields:['wrong'], filters:'&data->>completed=eq.true'},
  {mode:'decision', prefix:'decision-attempt-', fields:['answers'], filters:'&data->>completed=eq.true'},
  {mode:'reading', prefix:'reading-attempt-', fields:['mode','score','count','index','wrong','answers'], filters:'&data->>submittedAt=gt.0'}
];

module.exports = function createStudentProgress({db, auth, consumeBudget, now=Date.now}) {
  let rankingCache;
  let rankingRequest;

  async function collect(userId, rewards, knownCats, at=now()) {
    const totals = new Map();

    function record(userId, exp, at, name, gameId) {
      if (!userId || !exp) return;
      const entry = totals.get(userId) || {events:[], games:new Set(), name:''};
      entry.events.push({exp,at});
      if (name && (!entry.name || name.localeCompare(entry.name) < 0)) entry.name = name;
      if (gameId) entry.games.add(gameId);
      totals.set(userId,entry);
    }

    const learning = sources.map(({mode, table='wh_workspace', prefix, doc='data', fields, filters}) => {
      const dates = mode==='word' ? ['at:created_at'] : ['completedAt:data->completedAt','createdAt:data->createdAt','submittedAt:data->submittedAt'];
      const select = ['id','userId:'+doc+'->>userId','name:'+doc+'->>name',...dates,...fields.map(field=>field+':'+doc+'->'+field)].join(',');
      const owner = '&'+doc+'->>userId='+(userId ? 'eq.'+encodeURIComponent(userId) : 'not.is.null');
      const prefixFilter = prefix ? '&id=like.'+prefix+'*' : '';
      const query = 'select='+select+'&order=id.asc&limit=400'+owner+prefixFilter+filters+'&'+doc+'->>removedAt=is.null';
      return visitRows(db,table,query,row=>{
        if(mode==='evidence'){
          for(const award of row.awards||[])record(row.userId,award.exp,award.at);
          if(rewards)rewards.food.soup+=row.wins||0;
          return;
        }
        const exp=earnedExp(mode,row);
        record(row.userId,exp,timestamp(row.at||row.completedAt||row.submittedAt||row.createdAt),row.name,mode==='word'?row.gameId:null);
        if(!rewards||!exp)return;
        if(mode==='word')rewards.food.kibble++;
        if(mode==='scan')rewards.food.jerky++;
        if(mode==='reading'&&row.mode==='studio')rewards.food.pate++;
        if(mode==='reading'&&row.mode==='escape')rewards.food.shrimp++;
      });
    });

    // A Pet action supplies the exact revision it will update. Other views
    // read the same cats for both passive EXP and outstanding level gifts.
    let ownedCats=knownCats || {};
    function recordCats(owner,cats){
      for(const pet of Object.values(cats)){
        for(const [time,exp] of energyAt(pet,at).energyAwards)record(owner,exp,time);
      }
    }
    async function collectPets(){
      if(knownCats)return recordCats(userId,knownCats);
      const prefix='student-pet-';
      const filter=userId?'eq.'+encodeURIComponent(prefix+userId):'like.'+prefix+'*';
      await visitRows(db,'wh_workspace','id='+filter+'&select=id,cats:data->cats&order=id.asc&limit=400',row=>{
        const cats=row.cats||{};
        if(userId)ownedCats=cats;
        recordCats(userId||row.id.slice(prefix.length),cats);
      });
    }
    const participant=userId?'&data->players=cs.'+encodeURIComponent(JSON.stringify([{id:userId}])):'';
    const columns='id,kind:data->>kind,status:data->>status,players:data->players,winner:data->winner,deadline:data->deadline,finishedAt:data->finishedAt';
    const ready='&or=(data->>status.eq.finished,and(data->>status.eq.active,data->>deadline.lte.'+at+'))';
    const battles=visitRows(db,'wh_workspace','id=like.battle-room-*&select='+columns+'&order=id.asc&limit=400'+participant+ready,room=>{
      if(!Array.isArray(room.players)||!['Friendly','Tournament'].includes(room.kind))return;
      const closed=room.status==='finished'||(room.status==='active'&&room.deadline>0&&room.deadline<=at);
      if(!closed)return;
      const winner=room.winner??winnerFor(room.players);
      if(!winner)return;
      const finishedAt=Math.min(room.finishedAt||Infinity,room.deadline||Infinity);
      for(const player of room.players){
        if(userId&&player.id!==userId)continue;
        record(player.id,matchExp(room.kind,winner,player.team),Number.isFinite(finishedAt)?finishedAt:0);
        if(rewards&&player.team===winner)rewards.coins++;
      }
    });
    await Promise.all([...learning,battles,collectPets()]);
    return {totals,ownedCats};
  }

  async function progress(userId,includeGifts=false,demo=false) {
    const {totals,ownedCats}=await collect(userId);
    const entry=totals.get(userId);
    const {exp,peak}=balances(entry?.events||[]);
    const result={...levelFor(exp),title:titleFor(entry?.games.size||0)};
    if(includeGifts){
      result.peakLevel=levelFor(peak).level;
      result.petGifts=pendingGifts(ownedCats,result.peakLevel,demo);
    }
    return result;
  }

  async function petProgress(userId,cats,at) {
    const rewards={coins:0,food:{kibble:0,jerky:0,soup:0,pate:0,shrimp:0}};
    const vault='id=eq.word-vault-'+encodeURIComponent(userId)+'&select=wins:data->wins';
    const decoder='id=like.decoder-attempt-*&data->>completed=eq.true&data->>removedAt=is.null&data->>userId=eq.'+encodeURIComponent(userId);
    const [{totals}]=await Promise.all([
      collect(userId,rewards,cats,at),
      db('wh_workspace',vault).then(rows=>{rewards.food.soup+=Number(rows[0]?.wins)||0;}),
      visitRows(db,'wh_workspace',decoder+'&select=id&order=id.asc&limit=400',()=>{rewards.food.soup++;})
    ]);
    const events=totals.get(userId)?.events||[];
    const {exp,peak}=balances(events);
    return {...rewards,level:levelFor(exp).level,peakLevel:levelFor(peak).level};
  }

  async function account(event,includeGifts=false) {
    const user = await auth.requireUser(event, ['student']);
    await consumeBudget('student-exp:'+user.sub, 45, 60);
    return progress(user.sub,includeGifts,user.demoStudent);
  }

  async function roomName(user, name, snapshot) {
    if (user?.role !== 'student') return name;
    try {
      const {level,title} = snapshot || await progress(user.sub);
      return name+' · Lv. '+level+(title ? ' · '+title : '');
    } catch (error) {
      console.error('Room level unavailable', error.status || error.name);
      return name;
    }
  }

  async function leaderboard() {
    const [{totals}, users] = await Promise.all([collect(), auth.listUsers()]);
    const ranked = users.filter(user => user.role === 'student' && !user.demoStudent && totals.has(user.id));
    const names = new Map();
    for (let i=0; i<ranked.length; i+=50) {
      const ids = ranked.slice(i,i+50).map(user => encodeURIComponent(user.id)).join(',');
      const profiles = await db('wh_student_profiles','student_id=in.('+ids+')&select=student_id,display_name');
      for (const profile of profiles) names.set(profile.student_id,profile.display_name);
    }
    return ranked.map(user => {
      const entry = totals.get(user.id);
      return {id:user.id, name:names.get(user.id)||entry.name||'Student', ...levelFor(balances(entry.events).exp), title:titleFor(entry.games.size)};
    }).sort((a,b) => b.level-a.level || b.totalExp-a.totalExp || a.id.localeCompare(b.id));
  }

  async function rankings(user) {
    await consumeBudget('level-leaderboard:'+user.sub,30,60);
    if (!rankingCache || rankingCache.until <= Date.now()) {
      if (!rankingRequest) rankingRequest = leaderboard().then(rows => {
        rankingCache = {rows, until:Date.now()+20_000};
        return rows;
      }).finally(() => { rankingRequest=null; });
      await rankingRequest;
    }
    const rows = rankingCache.rows;
    const index = user.role === 'student' ? rows.findIndex(row => row.id === user.sub) : -1;
    const publicRow = ({id, level, name, title, totalExp}, offset) => ({rank:offset+1, level, name, title, totalExp, me:id===user.sub});
    return {
      rows:rows.slice(0,100).map(publicRow),
      mine:index >= 0 ? publicRow(rows[index],index) : user.role === 'student' && !user.demoStudent ? {rank:null,...levelFor(0)} : null
    };
  }

  return {account, roomName, rankings, progress, petProgress};
};

module.exports.levelFor = levelFor;
module.exports.earnedExp = earnedExp;
