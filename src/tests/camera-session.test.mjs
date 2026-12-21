import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCameraRequestGate,stopMediaStream} from '../lib/camera-session.mjs';

test('camera request gate accepts only the newest pending request',()=>{
  const gate=createCameraRequestGate();
  const first=gate.begin();
  const second=gate.begin();
  assert.equal(gate.isCurrent(first),false);
  assert.equal(gate.isCurrent(second),true);
});

test('camera request gate invalidates a pending permission result on backgrounding',()=>{
  const gate=createCameraRequestGate();
  const request=gate.begin();
  gate.invalidate();
  assert.equal(gate.isCurrent(request),false);
});

test('camera request gate rejects malformed request tokens',()=>{
  const gate=createCameraRequestGate();
  gate.begin();
  assert.equal(gate.isCurrent(NaN),false);
  assert.equal(gate.isCurrent('1'),false);
});

test('stopping a camera stream releases every track',()=>{
  const stopped=[];
  const stream={getTracks:()=>[
    {stop:()=>stopped.push('video')},
    {stop:()=>stopped.push('audio')},
  ]};
  assert.equal(stopMediaStream(stream),2);
  assert.deepEqual(stopped,['video','audio']);
});

test('camera stream cleanup continues when one track stop throws',()=>{
  let secondStopped=false;
  const stream={getTracks:()=>[
    {stop:()=>{throw new Error('already stopped');}},
    {stop:()=>{secondStopped=true;}},
  ]};
  assert.equal(stopMediaStream(stream),2);
  assert.equal(secondStopped,true);
});

test('stopping a missing stream is a safe no-op',()=>{
  assert.equal(stopMediaStream(null),0);
});
