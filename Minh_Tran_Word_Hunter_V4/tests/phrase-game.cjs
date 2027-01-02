'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const bank=require('../shared/phrase-bank.json');
const {review}=require('../shared/phrase-game.cjs');

function fixture(){
  const store=new Map();
  let seq=0;
  const decoder=require('../shared/decoding-lab.cjs')({
    auth:{requireUser:async event=>event},id:()=>String(++seq),
    fail:(msg,status=400)=>{throw Object.assign(Error(msg),{status});},
    db:async(table,q,method='GET',body)=>{
      assert.equal(table,'wh_workspace');
      const key=body?.id||q.split('&')[0].slice(6);
      const row=store.get(key);
      if(method==='GET')return row?[structuredClone(row)]:[];
      if(method==='POST'&&row)return [];
      if(method==='PATCH'&&!q.endsWith('&data->>revision=eq.'+row.data.revision))return [];
      store.set(key,structuredClone(body));return [body];
    }
  });
  const user={sub:'demo',role:'student',demoStudent:true};
  const run=(b,u=user)=>decoder.run('decoderPhrase',b,u);
  const act=(data,op,choice)=>run({op,game:data.play.game,revision:data.revision,choice});
  return {run,act,store};
}

test('Phrase has 90 distinct phrases with position and translation keys linked to ten lessons',()=>{
  const all=new Set(),lessons=new Set();
  for(const [key,missions] of Object.entries(bank)){
    assert.equal(missions.length,3);
    for(const m of missions){
      assert.equal(m.cards.length,15);
      for(const c of m.cards){
        all.add(c.phrase);lessons.add(c.lesson);
        assert.ok(c.reason.length>10);
        if(key==='spot'){
          assert.deepEqual(c.options,c.phrase.split(/\s+/));
          assert.ok(c.options[c.correct].includes(c.head));
        }else{
          assert.equal(c.options.length,3);
          assert.ok(c.phrase.includes(c.head)&&c.options[c.correct].includes(c.emphasis));
          assert.equal(c.notes[c.correct],null);
          assert.equal(c.notes.filter(Boolean).length,2);
        }
      }
    }
  }
  assert.equal(all.size,90);assert.equal(lessons.size,10);
});

test('Phrase checks access, isolation, replay, double submission and revision before writing',async()=>{
  const {run,act}=fixture();
  for(const role of ['teacher','student'])await assert.rejects(run({op:'list'},{sub:'blocked',role}),{status:403});
  await assert.rejects(run({op:'open',game:'unmask'}),{status:403});
  const a=await run({op:'open',game:'spot'});
  assert.equal(a.play.feedback,undefined);
  await assert.rejects(act(a,'pick',-1));
  const first=await Promise.allSettled([act(a,'pick',0),act(a,'pick',0)]);
  assert.equal(first.filter(x=>x.status==='fulfilled').length,1);
  const b=await run({op:'open',game:'spot'});
  assert.equal(b.play.errors,1);assert.equal(b.play.feedback,undefined);
  assert.deepEqual(await act(b,'pick',0),b);
  assert.equal((await run({op:'open',game:'spot'},{role:'admin',sub:'other'})).play.errors,0);
  await assert.rejects(act(a,'pick',1),{status:409});
  await assert.rejects(act(b,'restart'),{status:409});
  const c=await act(b,'pick',1);
  assert.equal(c.play.done,1);
  await assert.rejects(act(c,'pick',1),{status:409});
  assert.deepEqual(await run({game:'spot',op:'open'}),c);
});

test('Both games carry mistakes across missions, reveal only earned letters and restart independently',async()=>{
  const {run,act,store}=fixture();
  for(const game of ['spot','unmask']){
    let d=await run({op:'open',game});
    assert.equal(d.play.errors,0);
    const cards=bank[game].flatMap(x=>x.cards);
    const name=n=>'JACKERMAN'.slice(0,Math.floor(n/5)).padEnd(9,'*');
    for(let i=0;i<45;i++){
      const card=cards[i];
      assert.equal(d.play.i,i);
      assert.equal(d.play.feedback,undefined);
      if(game==='unmask')assert.equal(d.play.name,name(i));
      if([1,7,13,19,23].includes(i)){
        const miss=(card.correct+1)%card.options.length;
        d=await act(d,'pick',miss);
        assert.equal(d.play.done,i);
        if(game==='unmask')assert.equal(d.play.clue,card.notes[miss]);
      }
      if(i===30)assert.equal(d.play.errors,5);
      d=await act(d,'pick',card.correct);
      assert.equal(d.play.feedback.head,card.head);assert.equal(d.play.done,i+1);
      if(game==='unmask')assert.equal(d.play.name,name(i+1));
      assert.equal(!!d.play.finish,(i+1)%15===0);
      if(i<44)d=await act(d,'next');
    }
    assert.equal(d.progress.find(x=>x.key===game).won,true);
    if(game==='unmask'){
      d=await act(d,'restart');
      for(let i=0;i<3;i++){
        const correct=cards[i].correct;
        d=await act(d,'pick',(correct+1)%3);
        d=await act(d,'pick',(correct+2)%3);
        if(i<2)d=await act(await act(d,'pick',correct),'next');
      }
      assert.equal(d.play.errors,6);assert.equal(d.play.done,2);assert.equal(d.play.options,undefined);
      await assert.rejects(act(d,'pick',cards[2].correct));
      d=await act(d,'restart');
      assert.equal(d.play.name,'*********');assert.equal(d.play.errors,0);assert.equal(d.play.i,0);
      assert.equal(d.progress[0].done,45);
    }
  }
  const entries=store.get('word-phrase-demo').data.entries;
  assert.equal(review('spot','0',{}),undefined);
  assert.equal(review('spot','45',entries),undefined);
  assert.ok(review('spot','0',entries).options[1].correct);
  assert.ok(review('unmask','44',entries).explanation);
});
