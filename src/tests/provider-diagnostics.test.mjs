import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyProviderFailure,classifyNetworkFailure} from '../lib/provider-diagnostics.mjs';

test('distinguishes exhausted quota from transient rate limits',()=>{
  assert.equal(classifyProviderFailure(429,{error:{code:'insufficient_quota'}}).category,'quota_exhausted');
  assert.equal(classifyProviderFailure(429,{error:{code:'rate_limit_exceeded'}}).category,'rate_limited');
  assert.equal(classifyProviderFailure(429,{error:{code:'insufficient_quota'}}).retryable,false);
});
test('classifies credentials, permissions, model and provider capacity',()=>{
  assert.equal(classifyProviderFailure(401,{}).category,'authentication_failed');
  assert.equal(classifyProviderFailure(403,{}).category,'permission_denied');
  assert.equal(classifyProviderFailure(404,{}).category,'model_unavailable');
  assert.equal(classifyProviderFailure(503,{}).category,'provider_unavailable');
});
test('classifies timeout and network exceptions without retaining raw messages',()=>{
  assert.equal(classifyNetworkFailure(Object.assign(new Error('timed out'),{name:'TimeoutError'})).category,'provider_timeout');
  const result=classifyNetworkFailure(Object.assign(new Error('socket hang up'),{code:'ECONNRESET'}));
  assert.equal(result.category,'network_error');
  assert.equal(result.errorCode,'ECONNRESET');
  assert.equal('errorMessage' in result,false);
});
