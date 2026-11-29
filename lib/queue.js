//  queue.js
//    Message queues. Producer/Consumer protocol with buffering.
//
// 13/04/08, JHR, extracted from l8.js
//
"use strict";

// This file adds methods to the l8 global object
var l8 = require( "l8/lib/l8.js" )
module.exports = l8;
var Rendezvous = require("./rendezvous.js")

//global.__defineGetter__( "de", l8.getDebugFlag )
var de   = l8.de
var bug  = l8.bug
var mand = l8.mand

function MessageQueue( capacity ){
  this.capacity   = capacity || 100000
  this.queue      = new Array() // ToDo: preallocate this.capacity
  this.length     = 0
  this.getPromise = null // "in"  promise, ready when ready to .get()
  this.putPromise = null // "out" promise, ready when ready to .put()
  this.closed     = false
  this.putters    = []
  this.getters    = []
}
var ProtoMessageQueue = MessageQueue.prototype

l8.proto.queue = function task_queue( capacity ){
  return new MessageQueue( capacity)
}

ProtoMessageQueue.__defineGetter__( "promise", function(){
  return this.in
})

ProtoMessageQueue.then = function message_queue_then( callback, errback ){
  return this.in.then( callback, errback)
}

// FBF 2026-11-29 (Inox #42): readiness belongs to the current queue
// state, not to a previous full/nonempty interval. Change state first.
ProtoMessageQueue.enqueue = function( msg ){
  var reader = Rendezvous.takeLive(this.getters)
  if(reader){
    Rendezvous.deliver(reader, msg)
    return
  }
  this.queue.push( msg)
  ++this.length
  if( this.full )this.putPromise = null
  if( this.getPromise )this.getPromise.resolve()
}

ProtoMessageQueue.dequeue = function(){
  var msg = this.queue.shift()
  --this.length
  // Reserve the released slot for the oldest live waiting producer before
  // yielding to JS or waking a readiness observer. A try_put cannot steal it.
  var writer = Rendezvous.takeLive(this.putters)
  if(writer){
    this.queue.push(writer.value)
    ++this.length
    Rendezvous.deliver(writer, writer.value)
  }else{
    if( this.empty )this.getPromise = null
    if( this.putPromise )this.putPromise.resolve()
  }
  return msg
}

ProtoMessageQueue.put = function message_queue_put( msg ){
  var task = l8.current
  if( this.closed )return task.break
  if( arguments.length > 1 )msg = arguments
  if( !this.full ){
    this.enqueue( msg)
    return
  }
  task.pause()
  this.putters.push(Rendezvous.waiter(task, msg))
}

ProtoMessageQueue.try_put = function( msg ){
  if( this.closed || this.full )return false
  this.enqueue( arguments.length > 1 ? arguments : msg)
  return true
}

ProtoMessageQueue.signal = ProtoMessageQueue.try_put

ProtoMessageQueue.get = function message_queue_get(){
  var task = l8.current
  if( this.closed )return task.break
  if( !this.empty ){
    task.stepResult = this.dequeue()
    return this
  }
  task.pause()
  this.getters.push(Rendezvous.waiter(task, undefined))
  return this
}

ProtoMessageQueue.try_get = function(){
  if( this.closed || this.empty )return [false]
  return [true, this.dequeue()]
}

ProtoMessageQueue.__defineGetter__( "in", function(){
  var promise = this.getPromise
  if( promise )return promise
  this.getPromise = promise = l8.promise()
  if( this.closed || !this.empty ){
    promise.resolve()
  }
  return promise
})

ProtoMessageQueue.__defineGetter__( "out", function(){
  var promise = this.putPromise
  if( promise )return promise
  this.putPromise = promise = l8.promise()
  if( !this.full ){
    promise.resolve()
  }
  return promise
})

ProtoMessageQueue.__defineGetter__( "empty", function(){
  return this.length === 0 || this.closed
})

ProtoMessageQueue.__defineGetter__( "full", function(){
  return this.length >= this.capacity && !this.closed
})

ProtoMessageQueue.close = function(){
  if( this.closed )return this
  this.closed = true
  if( this.getPromise ){
    this.getPromise.resolve()
  }
  if( this.putPromise ){
    this.putPromise.resolve()
  }
  var pending = this.putters.concat(this.getters)
  this.putters = []
  this.getters = []
  for(var i=0; i<pending.length; i++){
    Rendezvous.deliver(pending[i], undefined, l8.breakEvent)
  }
  return true
}

