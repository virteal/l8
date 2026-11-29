//  generator.js
//    next()/yield() protocol
//
// 13/04/08, JHR, extracted from l8.js
//
"use strict";

// This file adds methods to the l8 global object
var l8 = require( "l8/lib/l8.js" )
module.exports = l8

function Generator(){
  this.task       = null // generator task, the one that yields
  this.exchange   = new (require("./rendezvous.js"))()
  this.closed     = false
  return this
}

var ProtoGenerator = Generator.prototype

l8.proto.generate = function(){
// Make a new generator.
  return new Generator()
}

l8.proto.Generator = function( block ){
// Return a "Generator Constructor".
// This function behaves much like l8.Task() does but the returned
// value is a Generator Task, not just a regular Task. I.e. it can "yield".
  return function(){
    var args = arguments
    var parent = l8.current
    var gen = l8.generate()
    var task = l8._spawn( function(){
      block.apply( task, args)
    })
    gen.task = task
    var closer = function(){
      if( task.optional.generator ){
        gen.close()
        task.optional.generator = null
      }
      if( parent.optional.generator ){
        gen.close()
        parent.optional.generator = null
      }
    }
    task.then(   closer, closer)
    parent.then( closer, closer)
    parent.optional.generator = task.optional.generator = gen
    return task
  }
}

l8.proto.yield = function( val ){
// Yield a new result for the active generator's consumer.
// See also Generator.yield() when in need of nested generator.
// See also l8.next() about how to receive results.
  var task = l8.current
  var gen
  var gen_task = task
  while( gen_task ){
    gen = gen_task.optional.generator
    if( gen ){
      gen.yield( val)
      return task
    }
    gen_task = gen_task.parentTask
  }
  task.raise( new Error( "Cannot yield(), not a l8 generator"))
  return task
}

l8.proto.next = function( val ){
// l8.next()
// Consume another result from the active peer generator.
// See also Generator.next() when in need of nested generators.
  var task = l8.current
  var gen
  var gen_task = task
  while( gen_task ){
    gen = gen_task.optional.generator
    if( gen ){
      gen.next( val)
      return task
    }
    gen_task = gen_task.parentTask
  }
  task.raise( new Error( "Cannot generate(), not a l8 generator"))
  return task
}

ProtoGenerator.__defineGetter__( "promise", function(){
// The "can next()" promise of a generator.
// The default promise of a generator is the promise resolved when the consumer
// can get a new result without blocking.
// See also Generator.set about the promise resolved when the generator can
// yield a new result without being blocked.
  return this.get
})

ProtoGenerator.then = function( callback, errback ){
// A generator is also a promise, resolved when the generator yields a result.
// After the generator yields a result and resolve its promise, a new promise
// becomes pending.
  return this.get.then( callback, errback)
}

ProtoGenerator.next = function( msg ){
// Consumer sends a value to the producer and receives the yielded value.
  this.exchange.exchange(1, msg)
  return this
}

ProtoGenerator.try_next = function( msg ){
  return this.exchange.claim(1, msg)
}

ProtoGenerator.yield = function( msg ){
  this.task = l8.current
  this.exchange.exchange(0, msg)
  return this
}

ProtoGenerator.try_yield = function( msg ){
  return this.exchange.claim(0, msg)
}

ProtoGenerator.signal = ProtoGenerator.try_yield
ProtoGenerator.close = function generator_close(){
  if( this.closed )return this
  this.closed = true
  this.exchange.close()
  return this
}

ProtoGenerator.__defineGetter__( "get", function(){
  return this.exchange.promise(0)
})

ProtoGenerator.__defineGetter__( "put", function(){
  return this.exchange.promise(1)
})
