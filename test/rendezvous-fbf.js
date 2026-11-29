'use strict';
// GPT-6.2 under JHR, 2026-11-29, Inox #42.
const assert=require('node:assert/strict');
const l8=require('../lib/port'); require('../lib/generator');
l8.debug(false);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function run(op,done){return l8.task(function(){this.step(function(){op.call(this);});this.step(function(v){done.call(this,v);});});}
async function main(){
  const p=l8.port(), acks=[];
  assert.deepEqual(p.try_get(),[false]); assert.equal(p.try_put(0),false);
  const input=p.in;
  const producers=[false,0,undefined].map((v,i)=>run(()=>p.put(v),()=>acks.push(i)));
  await delay(15); assert.equal(input.wasResolved,true); assert.equal(input.resolveValue,false);
  assert.deepEqual(acks,[]); assert(producers.every(t=>!t.done));
  for(const v of [false,0,undefined]) assert.deepEqual(p.try_get(),[true,v]);
  assert.equal(p.in.wasResolved,false); assert.deepEqual(p.try_get(),[false]);
  await delay(15); assert.deepEqual(acks,[0,1,2]); assert(producers.every(t=>t.done));
  const received=[]; const out=p.out;
  const consumers=[0,1,2].map(i=>run(()=>p.get(),v=>received.push([i,v])));
  await delay(15); assert.equal(out.wasResolved,true);
  for(const v of [false,0,undefined]) assert.equal(p.try_put(v),true);
  assert.equal(p.out.wasResolved,false); assert.equal(p.try_put('no'),false);
  await delay(15); assert.deepEqual(received,[[0,false],[1,0],[2,undefined]]); assert(consumers.every(t=>t.done));
  const p2=l8.port(), paired=[]; const sender=run(()=>p2.put('x'),()=>paired.push('ack'));
  await delay(15); const receiver=run(()=>p2.get(),v=>paired.push(v));
  await delay(15); assert(sender.done&&receiver.done); assert.equal(paired.length,2); assert(paired.includes('x'));
  const stale=l8.port(), st=run(()=>stale.put('obsolete'),()=>{});
  await delay(15); st.resume(); await delay(15); assert.deepEqual(stale.try_get(),[false]);
  const g=l8.generate(); assert.deepEqual(g.try_next(0),[false]); assert.deepEqual(g.try_yield(false),[false]);
  const back=[]; const gen=run(()=>g.yield(false),v=>back.push(v));
  await delay(15); assert.equal(g.get.wasResolved,true); assert.deepEqual(g.try_next(0),[true,false]);
  assert.equal(g.get.wasResolved,false); await delay(15); assert.deepEqual(back,[0]); assert(gen.done);
  const front=[]; const client=run(()=>g.next(undefined),v=>front.push(v));
  await delay(15); assert.equal(g.put.wasResolved,true); assert.deepEqual(g.try_yield(0),[true,undefined]);
  assert.equal(g.put.wasResolved,false); await delay(15); assert.deepEqual(front,[0]); assert(client.done);
  const exchange=l8.generate(), left=[],right=[];
  const consumer=run(()=>exchange.next('request'),v=>left.push(v));
  await delay(15); const producer=run(()=>exchange.yield('reply'),v=>right.push(v));
  await delay(15); assert(consumer.done&&producer.done); assert.deepEqual(left,['reply']); assert.deepEqual(right,['request']);
  for(const op of ['next','yield']){
    const closing=l8.generate(), unexpected=[]; const t=run(()=>closing[op](0),()=>unexpected.push(1));
    await delay(15); closing.close(); await delay(15); assert(t.done); assert.deepEqual(unexpected,[]);
    assert.deepEqual(closing.try_next(),[false]); assert.deepEqual(closing.try_yield(),[false]);
    assert.equal(closing.get.wasResolved,true); assert.equal(closing.put.wasResolved,true);
  }
  console.log('Port / Generator FBF PASS');
}
main().catch(e=>{console.error(e);process.exitCode=1});
