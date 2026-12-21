import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  detectImageMime,
  isDeclaredImageMimeValid,
  createMemoryRateLimiter,
  getRequestClientKey,
} from '../lib/request-guards.mjs';

test('detects JPEG, PNG and WebP signatures', () => {
  assert.equal(detectImageMime(new Uint8Array([0xff,0xd8,0xff,0xe0])), 'image/jpeg');
  assert.equal(detectImageMime(new Uint8Array([137,80,78,71,13,10,26,10])), 'image/png');
  assert.equal(detectImageMime(new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80])), 'image/webp');
  assert.equal(detectImageMime(new Uint8Array([0,1,2,3])), null);
});

test('declared image MIME must match the actual file signature', () => {
  assert.equal(isDeclaredImageMimeValid('image/jpeg', new Uint8Array([0xff,0xd8,0xff])), true);
  assert.equal(isDeclaredImageMimeValid('image/png', new Uint8Array([0xff,0xd8,0xff])), false);
  assert.equal(isDeclaredImageMimeValid('image/svg+xml', new Uint8Array([60,115,118,103])), false);
});

test('memory limiter allows the configured count then rejects within the window', () => {
  const limiter = createMemoryRateLimiter({limit:2,windowMs:60_000});
  assert.equal(limiter.consume('client-a',1000).allowed, true);
  assert.equal(limiter.consume('client-a',2000).allowed, true);
  assert.deepEqual(limiter.consume('client-a',3000), {
    allowed:false,remaining:0,retryAfterSeconds:58,
  });
});

test('memory limiter resets after expiry and isolates keys', () => {
  const limiter = createMemoryRateLimiter({limit:1,windowMs:1000});
  assert.equal(limiter.consume('client-a',100).allowed, true);
  assert.equal(limiter.consume('client-b',100).allowed, true);
  assert.equal(limiter.consume('client-a',1100).allowed, true);
});

test('memory limiter bounds its key map', () => {
  const limiter = createMemoryRateLimiter({limit:1,windowMs:10_000,maxKeys:2});
  limiter.consume('a',0);
  limiter.consume('b',1);
  limiter.consume('c',2);
  assert.equal(limiter.size() <= 2, true);
});

test('request client key prefers x-real-ip then first forwarded address', () => {
  assert.equal(getRequestClientKey({headers:{get:n=>n==='x-real-ip'?'192.0.2.1':null}}),'192.0.2.1');
  assert.equal(getRequestClientKey({headers:{get:n=>n==='x-forwarded-for'?'198.51.100.3, 10.0.0.1':null}}),'198.51.100.3');
  assert.equal(getRequestClientKey({headers:{get:()=>null}}),'unknown');
});
