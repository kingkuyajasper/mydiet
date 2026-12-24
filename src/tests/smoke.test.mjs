import {test} from 'node:test';
import assert from 'node:assert/strict';

const base=(process.env.MYDIET_BASE_URL||'').replace(/\/$/,'');
const options={skip:!base?'Set MYDIET_BASE_URL to run deployed HTTP smoke checks.':false};

test('deployed MyDiet HTTP smoke checks',options,async t=>{
  const home=await fetch(base+'/');
  assert.equal(home.status,200,'homepage should return HTTP 200');
  const html=await home.text();
  assert.match(html,/SPARTAN|myDiet|myDiet/i,'homepage should contain the application shell');

  await t.test('status endpoint reports provider availability without secret values',async()=>{
    const response=await fetch(base+'/api/status',{cache:'no-store'});
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(typeof body.aiConfigured,'boolean');
    assert.equal(typeof body.modelAvailable,'boolean');
    assert.equal(typeof body.analysisAvailable,'boolean');
    assert.equal(typeof body.model,'string');
    assert.equal(typeof body.providers?.openai?.available,'boolean');
    assert.equal(typeof body.providers?.gemini?.available,'boolean');
    assert.equal(body.activeProvider === null || ['openai','gemini'].includes(body.activeProvider),true);
    const serialized=JSON.stringify(body);
    assert.equal(/(?:sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,})/.test(serialized),false,'status response must never contain API credentials');
    assert.equal(Object.keys(body).some(key=>/key|secret|token/i.test(key)),false);
  });

  await t.test('analysis endpoint is POST-only',async()=>{
    const response=await fetch(base+'/api/analyze',{method:'GET'});
    assert.equal(response.status,405);
  });
});
