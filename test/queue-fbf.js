'use strict';
// GPT-6.2 under JHR, 2026-11-29, Inox #42.
const assert = require('node:assert/strict');
const l8 = require('../lib/queue');
l8.debug(false);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main(){
  const q = l8.queue(1);
  const ready = q.in, room = q.out;
  assert.equal(ready.wasResolved, false);
  assert.equal(room.wasResolved, true);
  for (const value of [false, 0, undefined]) {
    assert.equal(q.try_put(value), true);
    assert.equal(q.in.wasResolved, true);
    assert.equal(q.out.wasResolved, false);
    assert.equal(q.try_put('overflow'), false);
    const pending = q.out;
    assert.deepEqual(q.try_get(), [true, value]);
    assert.equal(pending.wasResolved, true);
    assert.equal(q.in.wasResolved, false);
    assert.deepEqual(q.try_get(), [false]);
  }
  assert.equal(ready.wasResolved,true);
  const bounded = l8.queue(1), sent = [];
  bounded.try_put('initial');
  const producers = [false,0].map(v => l8.task(function(){
    this.step(function(){bounded.put(v);});
    this.step(function(){sent.push(v);});
  }));
  await delay(15);
  assert.deepEqual(sent, []);
  assert.deepEqual(bounded.try_get(), [true,'initial']);
  assert.equal(bounded.try_put('overtake'),false);
  await delay(15);
  assert.deepEqual(sent,[false]);
  assert.equal(bounded.length,1);
  assert.deepEqual(bounded.try_get(),[true,false]);
  await delay(15);
  assert.deepEqual(sent,[false,0]);
  assert.deepEqual(bounded.try_get(),[true,0]);
  assert(producers.every(p=>p.done));
  const waiting = l8.queue(2), received = [];
  const consumers = [0,1].map(i => l8.task(function(){
    this.step(function(){waiting.get();});
    this.step(function(v){received.push([i,v]);});
  }));
  await delay(15);
  waiting.try_put(false);
  assert.deepEqual(waiting.try_get(),[false]);
  await delay(15);
  assert.deepEqual(received, [[0,false]]);
  waiting.try_put(0);
  await delay(15);
  assert.deepEqual(received,[[0,false],[1,0]]);
  assert(consumers.every(p=>p.done));
  assert.equal(waiting.length,0);
  const closing=l8.queue(1); closing.try_put('kept');
  const producer=l8.task(function(){this.step(function(){closing.put('never');});});
  await delay(15); closing.close(); await delay(15);
  assert.equal(producer.done,true); assert.equal(closing.length,1);
  assert.deepEqual(closing.queue,['kept']);
  assert.equal(closing.try_put(0),false); assert.deepEqual(closing.try_get(),[false]);
  const closedEmpty=l8.queue(1), skipped=[];
  const consumer=l8.task(function(){
    this.step(function(){closedEmpty.get();});
    this.step(function(){skipped.push('unexpected');});
  });
  await delay(15); const closingIn=closedEmpty.in; closedEmpty.close(); await delay(15);
  assert.equal(consumer.done,true); assert.deepEqual(skipped,[]);
  assert.equal(closingIn.wasResolved,true);
  const alreadyClosed=l8.queue(1); alreadyClosed.close();
  assert.equal(alreadyClosed.in.wasResolved,true);
  assert.equal(alreadyClosed.out.wasResolved,true);
  const multi=l8.queue(2); multi.try_put(false,0,undefined); multi.try_put('tail');
  assert.deepEqual(Array.from(multi.try_get()[1]),[false,0,undefined]);
  assert.equal(multi.in.wasResolved,true);
  assert.deepEqual(multi.try_get(),[true,'tail']);
  assert.equal(multi.in.wasResolved,false);
  console.log('MessageQueue FBF PASS');
}
main().catch(e=>{console.error(e);process.exitCode=1});
