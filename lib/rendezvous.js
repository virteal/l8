'use strict';
// Internal rendezvous mechanism for Port and Generator. No buffered messages:
// each offer belongs to a still-paused task until claimed by exactly one peer.
// GPT-6.2 under JHR, 2026-11-29, Inox #42.
var l8 = require('./l8.js')
function Rendezvous(){
  this.sides = [[], []]
  this.ready = [null, null]
  this.heads = [null, null]
  this.closed = false
}
var proto = Rendezvous.prototype
function live(entry){
  return entry.task.id === entry.taskId && !entry.task.done && entry.task.pauseToken === entry.token && entry.task.pausedStep === entry.step && entry.step.isBlocking
}
// Retain task identity across allocator reuse and preserve the historical
// asynchronous delivery boundary. The matching operation reserves first.
Rendezvous.waiter = function(task, value){
  return {task:task, taskId:task.id, step:task.pausedStep, token:task.pauseToken, value:value}
}
Rendezvous.takeLive = function(queue){
  while(queue.length){
    var entry = queue.shift()
    if(live(entry))return entry
  }
  return null
}
Rendezvous.deliver = function(entry, value, error){
  l8.tick(function(){
    if(!live(entry))return
    if(error){entry.task.stepError = error;entry.task.stepFailed = true}
    entry.task.resume(value)
  })
}
proto.refresh = function(side){
  var q = this.sides[side]
  while(q.length && !live(q[0]))q.shift()
  var head = q[0] || null
  if(this.heads[side] !== head){
    // A pending readiness promise survives until the first offer. A resolved
    // promise describes only that offer, never the subsequent queue head.
    if(this.heads[side])this.ready[side] = null
    this.heads[side] = head
  }
  if(this.ready[side]){
    if(this.closed)this.ready[side].resolve(l8.closeEvent)
    else if(head)this.ready[side].resolve(head.value)
  }
  return head
}
proto.promise = function(side){
  this.refresh(side)
  if(!this.ready[side])this.ready[side] = l8.promise()
  this.refresh(side)
  return this.ready[side]
}
proto.claim = function(side, value){
  if(this.closed)return [false]
  var peer = 1-side, entry = this.refresh(peer)
  if(!entry)return [false]
  this.sides[peer].shift()
  this.refresh(peer)
  Rendezvous.deliver(entry, value)
  return [true, entry.value]
}
proto.exchange = function(side, value){
  var task = l8.current
  if(this.closed){task.break; return [false]}
  task.pause()
  var own = Rendezvous.waiter(task, value)
  var result = this.claim(side, value)
  if(result[0]){
    Rendezvous.deliver(own, result[1])
  }else{
    this.sides[side].push(own)
    this.refresh(side)
  }
  return result
}
proto.close = function(){
  if(this.closed)return
  this.closed = true
  for(var side=0; side<2; side++){
    var q = this.sides[side]
    this.sides[side] = []
    this.heads[side] = null
    if(this.ready[side])this.ready[side].resolve(l8.closeEvent)
    this.ready[side] = null
    for(var i=0; i<q.length; i++){
      var entry = q[i]
      Rendezvous.deliver(entry, undefined, l8.breakEvent)
    }
  }
}
module.exports = Rendezvous
