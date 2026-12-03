'use strict';
const assert=require('node:assert/strict');
const l8=require('../lib/l8');require('../lib/generator');l8.debug(false);
const turn=()=>new Promise(r=>setImmediate(r));
const cases=[];
function test(name,fn){cases.push([name,fn]);}
test('old promise cannot wake a later occurrence of repeat Step',async()=>{
 let owner,n=0;const a=l8.promise(),b=l8.promise();
 l8.task(function(){this.repeat(function(){owner=this;if(++n===1)this.wait(a);else if(n===2)this.wait(b);else this.break;});});
 await turn();owner.resume();await turn();assert.equal(n,2);a.resolve('old');await turn();const seen=n;b.resolve(42);await turn();assert.equal(seen,2);assert.equal(n,3);
});
test('canceled wait removes native Promise handler',async()=>{
 const p=l8.promise(),t=l8.task(function(){this.step(function(){this.wait(p);});});await turn();t.cancel();await turn();assert.equal(t.done,true);assert.equal(p.allHandlers?.length||0,0);
});
test('cancel or early resume disarms sleep timer',async()=>{
 const real=global.setTimeout,handles=[];global.setTimeout=(fn,ms,...a)=>{const h=real(fn,ms,...a);if(ms===60000){handles.push(h);h.unref();}return h;};
 try{const a=l8.task(function(){this.step(function(){this.sleep(60000);});}),b=l8.task(function(){this.step(function(){this.sleep(60000);});});await turn();a.cancel();b.resume();await turn();assert.equal(handles.length,2);assert(handles.every(h=>h._destroyed));}
 finally{global.setTimeout=real;handles.forEach(clearTimeout);}
});
test('false and undefined failure remain typed through task completion',async()=>{
 for(const reason of [false,undefined,0,null,'']){const p=l8.promise();let observed=Symbol();const t=l8.task(function(){this.step(function(){this.wait(p);});});t.then(()=>{observed='success'},e=>{observed=e});await turn();p.reject(reason);await turn();assert.equal(observed,reason);assert.equal(t.succeed,false);assert.equal(t.fail,true);}
});
test('old generator completion cannot erase a newer binding',async()=>{
 const a=l8.promise(),b=l8.promise();let newest;const A=l8.Generator(function(){this.step(function(){this.wait(a);});}),B=l8.Generator(function(){this.step(function(){this.wait(b);});});
 const parent=l8.task(function(){this.step(function(){A();B();newest=this.optional.generator;});this.step(function(){this.pause();});});await turn();a.resolve(1);await turn();const retained=parent.optional.generator===newest;b.resolve(2);await turn();parent.resume();await turn();assert(retained);
});
test('obsolete proceed callback does not run user code during later repeat',async()=>{
 let owner,n=0,old,latest,calls=0;
 l8.task(function(){this.repeat(function(){owner=this;if(++n===1)old=this.proceed(()=>{calls++;});else if(n===2)latest=this.proceed(()=>{calls++;});else this.break;});});
 await turn();owner.resume();await turn();old();await turn();assert.equal(n,2);assert.equal(calls,0);latest();await turn();assert.equal(n,3);assert.equal(calls,1);
});
test('proceed returning a promise accepts callback only once',async()=>{
 let cb,calls=0;const p=l8.promise();const t=l8.task(function(){this.step(function(){cb=this.proceed(()=>{calls++;return p;});});});
 await turn();cb();cb();await turn();assert.equal(calls,1);p.resolve(42);await turn();assert(t.done);assert.equal(t.result,42);
});
test('interrupted join removes observer and cannot resume later pause',async()=>{
 const p=l8.promise();let child;
 const t=l8.task(function(){this.spawn(function(){child=this;this.step(function(){this.wait(p);});});this.step(function(){this.join();});this.step(function(){this.pause();});});
 await turn();assert.equal(child.promise.allHandlers.length,1);t.resume();await turn();assert.equal(child.promise.allHandlers.length,0);p.resolve(1);await turn();assert(t.paused);t.resume();await turn();assert(t.done);
});
test('late Task promise observation retains failure or success',async()=>{
 for(const reason of [false,undefined]){const t=l8.task(function(){throw reason;});await turn();let result=Symbol();t.then(()=>{result='success'},e=>{result=e});await turn();assert.equal(result,reason);}
 const t=l8.task(function(){return 42;});await turn();let result;t.then(v=>{result=v});await turn();assert.equal(result,42);
});
test('observer created in final callback sees actual terminal failure',async()=>{
 let result=Symbol();const t=l8.task(function(){this.step(function(){return 42;});this.final(function(){this.then(()=>{result='success'},e=>{result=e});throw false;});});await turn();assert.equal(result,false);assert(t.fail);
});
(async()=>{let failures=0;for(const [name,fn] of cases){try{await fn();console.log('PASS',name);}catch(e){failures++;console.error('FAIL',name,e.message);}}console.log(`${cases.length-failures}/${cases.length}`);process.exitCode=failures?1:0;})();
