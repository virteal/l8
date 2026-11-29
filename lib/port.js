//  port.js
//    Ports. Producer/Consumer protocol with no buffering at all.
//
// 13/04/08, JHR, extracted from l8.js
//
"use strict";

// This file adds methods to the l8 global object
var l8 = require( "l8/lib/l8.js" )
module.exports = l8;

function Port(){
  this.exchange = new (require("./rendezvous.js"))()
  this.value      = null
  this.closed     = false
}
var ProtoPort = Port.prototype

l8.proto.port = function(){
  return new Port()
}

ProtoPort.__defineGetter__( "promise", function(){
  return this.in
})

ProtoPort.then = function port_then( callback, errback ){
  return this.in.then( callback, errback)
}

// Side 0 is the producer, side 1 the consumer. A put's completion
// acknowledges consumption, rather than buffering the message in the Port.
ProtoPort.get = function(){
  var result = this.exchange.exchange(1, undefined)
  if(result[0])this.value = result[1]
  return this
}

ProtoPort.try_get = function(){
  if(this.closed)return [false]
  var result = this.exchange.claim(1, undefined)
  if(result[0])this.value = result[1]
  return result
}

ProtoPort.put = function( msg ){
  if(this.exchange.exchange(0, msg)[0])this.value = msg
  return this
}

ProtoPort.try_put = function( msg ){
  if(this.closed)return false
  var matched = this.exchange.claim(0, msg)[0]
  if(matched)this.value = msg
  return matched
}

ProtoPort.signal = ProtoPort.try_put

ProtoPort.__defineGetter__( "in", function(){
  return this.exchange.promise(0)
})

ProtoPort.__defineGetter__( "out", function(){
  return this.exchange.promise(1)
})
