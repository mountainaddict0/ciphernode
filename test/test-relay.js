#!/usr/bin/env node
const WebSocket = require('ws');
const endpoint = process.env.ENDPOINT || 'ws://127.0.0.1:8787/ciphernode';

const uidA = '1000-0000-0001';
const uidB = '1000-0000-0002';
let receivedByB = false;
let deliveryStatusSeen = false;

function makeClient(uid){
  const ws = new WebSocket(endpoint);
  ws.on('open', () => {
    console.log(`${uid} OPEN`);
    ws.send(JSON.stringify({ type: 'hello', uid }));
  });
  ws.on('message', (data) => {
    let pkt;
    try { pkt = JSON.parse(data); } catch (e) { console.log(uid, 'recv-binary', data); return; }
    console.log(uid, 'RECV', pkt);
    if(uid === uidB && pkt && pkt.type === 'text' && pkt.fromUid === uidA && pkt.id === 'msg-1'){
      receivedByB = true;
    }
    if(uid === uidA && pkt && pkt.type === 'delivery-status' && pkt.messageId === 'msg-1'){
      deliveryStatusSeen = true;
    }
  });
  ws.on('error', (e) => console.error(uid, 'ERROR', e && e.message));
  ws.on('close', () => console.log(uid, 'CLOSED'));
  return ws;
}

const a = makeClient(uidA);
const b = makeClient(uidB);

// Give sockets a moment to connect and register
setTimeout(() => {
  console.log('Sending message from A to B');
  const pkt = { type: 'text', id: 'msg-1', recipientUid: uidB, body: 'Hello B from A' };
  try { a.send(JSON.stringify(pkt)); } catch (e) { console.error('SEND ERROR', e && e.message); }
}, 600);

// Wait and evaluate
setTimeout(() => {
  console.log('RESULTS: receivedByB=', receivedByB, 'deliveryStatusSeen=', deliveryStatusSeen);
  if(receivedByB && deliveryStatusSeen){
    console.log('TEST PASSED: B received message and A received delivery status');
    process.exit(0);
  } else {
    console.error('TEST FAILED: B did NOT receive message or A did NOT receive delivery status');
    process.exit(2);
  }
}, 3500);
