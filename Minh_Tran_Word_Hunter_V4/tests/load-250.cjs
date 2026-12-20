const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(path.resolve(process.argv[2]));
const roomId = randomUUID();
const count = 250;
Object.assign(process.env, { SUPABASE_URL: 'https://reasy-load-test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic', SESSION_SECRET: 'synthetic-local-load-test-secret' });
const db = new PGlite();
const sql = (query, params=[]) => db.query(query, params);
const json = value => new Response(JSON.stringify(value));
const rpcs = {
  wh_consume_security_budget: ['text','integer','integer'],
  wh_session_turn: ['uuid'],
  wh_patch_session: ['uuid','integer','jsonb','jsonb'],
  wh_finalize_session: ['uuid','integer','jsonb'],
  wh_room_board_changes: ['text','text','jsonb']
};
global.fetch = async (url, req={}) => {
  const u = new URL(url);
  assert.equal(u.hostname, 'reasy-load-test.invalid');
  assert.ok(u.pathname.startsWith('/rest/v1/'));
  const table = u.pathname.split('/').at(-1);
  const body = req.body && JSON.parse(req.body);
  const id = u.searchParams.get('id')?.slice(3);
  if (rpcs[table]) {
    const types = rpcs[table];
    const args = Object.values(body).map((v,i)=>types[i]==='jsonb'?JSON.stringify(v):v);
    const placeholders = types.map((type,i)=>'$'+(i+1)+'::'+type).join(',');
    const {rows} = await sql('select public.'+table+'('+placeholders+') as value',args);
    return json(rows[0].value);
  }
  if (table==='wh_workspace') return json((await sql('select data from wh_workspace where id=$1',[id])).rows);
  if (table==='wh_sessions' && req.method==='POST') {
    return json((await sql('insert into wh_sessions(id,state,version) values($1,$2::jsonb,$3) returning id',[body.id,JSON.stringify(body.state),body.version])).rows);
  }
  if (table==='wh_sessions') return json((await sql('select id,state,version from wh_sessions where id=$1',[id])).rows);
  throw Error('Unexpected local endpoint: '+table);
};
const {handler} = require('../shared/api.cjs');
async function request(action, body, player) {
  const started=performance.now();
  const result=await handler({httpMethod:'POST',headers:{'cf-connecting-ip':'192.0.2.'+(player+1)},body:JSON.stringify({action,...body})});
  assert.equal(result.statusCode,200,action+': '+result.body);
  return {data:JSON.parse(result.body),ms:performance.now()-started};
}
async function wave(label, players, operation) {
  const start=performance.now();
  const results=await Promise.all(players.map(operation));
  const durations=results.map(r=>r.ms).sort((a,b)=>a-b);
  console.log(JSON.stringify({label,requests:results.length,elapsedMs:Math.round(performance.now()-start),p50Ms:Math.round(durations[Math.floor(durations.length*.5)]),p95Ms:Math.round(durations[Math.floor(durations.length*.95)]),maxMs:Math.round(durations.at(-1))}));
  return results.map(r=>r.data);
}
async function main(){
  await db.exec('create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);');
  for(const file of ['schema.sql','performance_migration.sql','security_migration.sql']) await db.exec(fs.readFileSync(path.join(__dirname,'..',file),'utf8'));
  const questions=Array.from({length:10},(_,i)=>({id:'q'+i,type:'synonym',prompt:'Test '+i,context:'Synthetic',options:[{id:'a',text:'Correct',correct:true},{id:'b',text:'Incorrect',correct:false}]}));
  const room={id:roomId,created:Date.now(),started:0,game:{id:'synthetic',title:'Synthetic 250',questions,scoring:true,points:100,bonus:50,attempts:4},settings:{}};
  await sql('insert into wh_workspace(id,data) values($1,$2::jsonb)',['room-'+roomId,JSON.stringify(room)]);
  const legacy=randomUUID();
  await sql('insert into wh_results(id,result) values($1,$2::jsonb)',[legacy,JSON.stringify({name:'Legacy test record',score:42})]);
  const players=Array.from({length:count},(_,i)=>i);
  const joined=await wave('join',players,i=>request('joinRoom',{roomId,name:'Player '+i},i));
  room.started=Date.now();
  await sql('update wh_workspace set data=$2::jsonb where id=$1',['room-'+roomId,JSON.stringify(room)]);
  const credentials=i=>({roomId,session:joined[i].session,guestToken:joined[i].guestToken});
  let states=await wave('start',players,i=>request('start',credentials(i),i));
  for(let q=0;q<10;q++){
    const answers=await wave('answer-'+(q+1),players,i=>request('answer',{...credentials(i),version:states[i].state.version,question:states[i].question.id,option:'a',advance:true},i));
    states=answers.map(a=>a.next);
  }
  const results=await wave('finish',players,i=>request('finish',credentials(i),i));
  assert.ok(results.every(r=>r.result.completed&&r.result.solved===10&&r.result.review.length===10));
  const board=(await sql('select wh_room_board_changes($1,$2,$3::jsonb) as value',['word',roomId,'{}'])).rows[0].value;
  assert.equal(board.changed.length,count);
  assert.ok(board.changed.every(r=>r.status==='finished'));
  assert.equal((await sql('select count(*)::int as n from wh_results')).rows[0].n,count+1);
  assert.equal((await sql('select result from wh_results where id=$1',[legacy])).rows[0].result.score,42);
  console.log('PASS: 250 completed sessions, 250 leaderboard entries, 2500 answers, 250 results, legacy result preserved.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.close());
