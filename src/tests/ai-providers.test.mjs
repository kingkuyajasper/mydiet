import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crc32, inflateSync} from 'node:zlib';
import {
  classifyProviderFailure,
  probeProvider,
  requestProvider,
  runProviderSequence,
} from '../lib/ai-providers.mjs';

const validJson = '{"ok":true}';
const openAiSuccess = () => ({
  ok: true,
  status: 200,
  json: async () => ({ output: [{ content: [{ type: 'output_text', text: validJson }] }] }),
});
const geminiSuccess = () => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text: validJson }] } }] }),
});
const failed = (status, code = 'test_error', message = 'This private message must never be logged.') => ({
  ok: false,
  status,
  headers: { get: name => name.toLowerCase() === 'x-request-id' ? 'req-provider-123' : null },
  json: async () => ({ error: { code, message, param: 'input[0].content[1]' } }),
});
const validateJson = raw => {
  try { return { success: true, value: JSON.parse(raw) }; }
  catch { return { success: false }; }
};

test('classifies provider failures without exposing provider messages', () => {
  assert.deepEqual(classifyProviderFailure({ status: 401 }), { category: 'invalid_credentials', retryable: false });
  assert.deepEqual(classifyProviderFailure({ status: 403 }), { category: 'invalid_credentials', retryable: false });
  assert.deepEqual(classifyProviderFailure({ status: 404 }), { category: 'model_not_found', retryable: false });
  assert.deepEqual(classifyProviderFailure({ status: 429 }), { category: 'rate_limited_or_quota_exceeded', retryable: true });
  assert.deepEqual(classifyProviderFailure({ status: 503 }), { category: 'provider_unavailable', retryable: true });
  assert.deepEqual(classifyProviderFailure({ errorName: 'TimeoutError' }), { category: 'timeout', retryable: true });
  assert.deepEqual(classifyProviderFailure({ errorName: 'TypeError' }), { category: 'network_error', retryable: true });
});

test('OpenAI request sends image bytes through the Responses API contract', async () => {
  let captured;
  const result = await requestProvider({
    provider: 'openai',
    apiKey: 'openai-test-secret',
    model: 'gpt-4.1-mini',
    prompt: 'Return JSON.',
    mimeType: 'image/png',
    imageBase64: 'cG5n',
    maxOutputTokens: 96,
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return openAiSuccess();
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.outputText, validJson);
  assert.equal(captured.url, 'https://api.openai.com/v1/responses');
  assert.equal(captured.options.headers.Authorization, 'Bearer openai-test-secret');
  assert.equal(captured.body.max_output_tokens, 96);
  assert.equal(captured.body.input[0].content[1].image_url, 'data:image/png;base64,cG5n');
});

test('Gemini request uses the configured model, image inlineData and a header API key', async () => {
  let captured;
  const result = await requestProvider({
    provider: 'gemini',
    apiKey: 'gemini-test-secret',
    model: 'gemini-3.8-flash',
    prompt: 'Return JSON.',
    mimeType: 'image/webp',
    imageBase64: 'd2VicA==',
    maxOutputTokens: 192,
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return geminiSuccess();
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.outputText, validJson);
  assert.match(captured.url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(captured.url.includes('gemini-test-secret'), false);
  assert.equal(captured.options.headers['x-goog-api-key'], 'gemini-test-secret');
  assert.equal(captured.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(captured.body.generationConfig.maxOutputTokens, 192);
  assert.deepEqual(captured.body.contents[0].parts[1].inlineData, { mimeType: 'image/webp', data: 'd2VicA==' });
});

test('Gemini fallback runs after OpenAI provider overload and returns the validated response', async () => {
  const order = [];
  const events = [];
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: 'openai-secret', model: 'gpt-4.1-mini' },
      { provider: 'gemini', apiKey: 'gemini-secret', model: 'gemini-3.8-flash' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/jpeg',
    imageBase64: 'aW1hZ2U=',
    requestId: 'req-test',
    attempts: 1,
    fetchImpl: async url => {
      order.push(url.includes('openai.com') ? 'openai' : 'gemini');
      return url.includes('openai.com') ? failed(503, 'server_error') : geminiSuccess();
    },
    validateOutput: validateJson,
    onEvent: event => events.push(event),
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.provider, 'gemini');
    assert.deepEqual(result.data, { ok: true });
    assert.equal(result.failures[0].category, 'provider_unavailable');
  }
  assert.deepEqual(order, ['openai', 'gemini']);
  assert.equal(events.some(event => event.event === 'ai_provider_success' && event.provider === 'gemini'), true);
  assert.equal(JSON.stringify(events).includes('private message'), false);
});

test('transient primary failure is retried before fallback is considered', async () => {
  let openAiCalls = 0;
  let geminiCalls = 0;
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: 'openai-secret' },
      { provider: 'gemini', apiKey: 'gemini-secret' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 2,
    sleep: async () => {},
    fetchImpl: async url => {
      if (url.includes('openai.com')) {
        openAiCalls += 1;
        return openAiCalls === 1 ? failed(503) : openAiSuccess();
      }
      geminiCalls += 1;
      return geminiSuccess();
    },
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.provider, 'openai');
  assert.equal(openAiCalls, 2);
  assert.equal(geminiCalls, 0);
});

test('credential failures skip retry but still allow the secondary provider', async () => {
  let openAiCalls = 0;
  let geminiCalls = 0;
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: 'bad-key' },
      { provider: 'gemini', apiKey: 'working-key' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 3,
    fetchImpl: async url => {
      if (url.includes('openai.com')) { openAiCalls += 1; return failed(401, 'invalid_api_key'); }
      geminiCalls += 1;
      return geminiSuccess();
    },
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.provider, 'gemini');
  assert.equal(openAiCalls, 1);
  assert.equal(geminiCalls, 1);
});

test('invalid model output triggers fallback rather than returning an unchecked response', async () => {
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: 'openai-secret' },
      { provider: 'gemini', apiKey: 'gemini-secret' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 1,
    fetchImpl: async url => url.includes('openai.com')
      ? { ok: true, status: 200, json: async () => ({ output_text: 'not-json' }) }
      : geminiSuccess(),
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.provider, 'gemini');
    assert.equal(result.failures[0].category, 'invalid_model_output');
  }
});

test('both provider failures return safe diagnostic categories only', async () => {
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: 'openai-secret' },
      { provider: 'gemini', apiKey: 'gemini-secret' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 1,
    fetchImpl: async url => failed(url.includes('openai.com') ? 401 : 429),
    validateOutput: validateJson,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.failures.map(item => item.category), ['invalid_credentials', 'rate_limited_or_quota_exceeded']);
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal(JSON.stringify(result).includes('private message'), false);
});

test('provider probe performs a minimal image inference request without returning secrets', async () => {
  let captured;
  const result = await probeProvider({
    provider: 'gemini',
    apiKey: 'probe-secret',
    model: 'gemini-3.8-flash',
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return geminiSuccess();
    },
  });
  assert.equal(result.available, true);
  assert.equal(result.configured, true);
  assert.equal(captured.body.contents[0].parts.some(part => Boolean(part.inlineData)), true);
  assert.equal(JSON.stringify(result).includes('probe-secret'), false);
});

test('provider probe does not make network calls when credentials are missing', async () => {
  let calls = 0;
  const result = await probeProvider({
    provider: 'openai',
    apiKey: '',
    fetchImpl: async () => { calls += 1; return openAiSuccess(); },
  });
  assert.equal(result.configured, false);
  assert.equal(result.available, false);
  assert.equal(result.category, 'missing_credentials');
  assert.equal(calls, 0);
});

test('unconfigured providers are skipped and reported without blocking an available fallback', async () => {
  const result = await runProviderSequence({
    providers: [
      { provider: 'openai', apiKey: '' },
      { provider: 'gemini', apiKey: 'gemini-secret' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 1,
    fetchImpl: async () => geminiSuccess(),
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.provider, 'gemini');
    assert.equal(result.failures[0].category, 'missing_credentials');
  }
});

test('Retry-After is parsed and takes precedence over exponential jitter', async () => {
  let calls = 0;
  const delays = [];
  const result = await runProviderSequence({
    providers: [{ provider: 'openai', apiKey: 'openai-secret' }, { provider: 'gemini', apiKey: 'gemini-secret' }],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 2,
    random: () => 0,
    sleep: async ms => delays.push(ms),
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return {
        ok: false,
        status: 429,
        headers: { get: name => name.toLowerCase() === 'retry-after' ? '2' : null },
        json: async () => ({ error: { code: 'rate_limit_exceeded' } }),
      };
      return openAiSuccess();
    },
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(delays, [2000]);
  assert.equal(calls, 2);
});

test('configured provider order supports Gemini-primary and OpenAI-fallback', async () => {
  const order = [];
  const result = await runProviderSequence({
    providers: [
      { provider: 'gemini', apiKey: 'gemini-secret' },
      { provider: 'openai', apiKey: 'openai-secret' },
    ],
    prompt: 'Analyze.',
    mimeType: 'image/png',
    imageBase64: 'aW1hZ2U=',
    attempts: 1,
    fetchImpl: async url => {
      order.push(url.includes('generativelanguage.googleapis.com') ? 'gemini' : 'openai');
      return url.includes('generativelanguage.googleapis.com') ? failed(503) : openAiSuccess();
    },
    validateOutput: validateJson,
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.provider, 'openai');
  assert.deepEqual(order, ['gemini', 'openai']);
});


test('provider failures retain safe request diagnostics without logging raw provider messages', async () => {
  const result = await requestProvider({
    provider: 'openai',
    apiKey: 'openai-test-secret',
    model: 'gpt-4.1-mini',
    prompt: 'Return JSON.',
    mimeType: 'image/jpeg',
    imageBase64: 'aW1hZ2U=',
    fetchImpl: async () => failed(400, 'invalid_request_error', 'Unsupported parameter temperature for this model.'),
  });
  assert.equal(result.ok, false);
  assert.equal(result.providerRequestId, 'req-provider-123');
  assert.equal(result.providerCode, 'invalid_request_error');
  assert.equal(result.providerParam, 'input[0].content[1]');
  assert.equal(result.providerMessageCategory, 'unsupported_parameter');
  assert.equal(JSON.stringify(result).includes('Unsupported parameter temperature'), false);
  assert.equal(JSON.stringify(result).includes('openai-test-secret'), false);
});


function decodeProbePng(base64) {
  const png = Buffer.from(base64, 'base64');
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  let offset = 8;
  let header;
  const imageChunks = [];
  let ended = false;
  while (offset < png.length) {
    assert.ok(offset + 12 <= png.length, 'PNG chunk header and CRC must fit');
    const size = png.readUInt32BE(offset);
    const end = offset + 12 + size;
    assert.ok(end <= png.length, 'PNG chunk must fit');
    const type = png.toString('ascii', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + size);
    assert.equal(crc32(png.subarray(offset + 4, offset + 8 + size)), png.readUInt32BE(end - 4), `${type} CRC must match`);
    if (type === 'IHDR') header = data;
    if (type === 'IDAT') imageChunks.push(data);
    if (type === 'IEND') { ended = true; assert.equal(end, png.length); }
    offset = end;
  }
  assert.ok(ended && header && imageChunks.length, 'PNG must contain IHDR, IDAT and IEND');
  const raw = inflateSync(Buffer.concat(imageChunks));
  assert.equal(header.readUInt32BE(0), 128);
  assert.equal(header.readUInt32BE(4), 128);
  assert.deepEqual([...header.subarray(8)], [8, 2, 0, 0, 0], 'RGB, 8-bit, non-interlaced');
  assert.equal(raw.length, 128 * (1 + 128 * 3));
  for (let y = 0; y < 128; y++) {
    const row = y * (1 + 128 * 3);
    assert.equal(raw[row], 0, 'fixture must use unfiltered scanlines');
    for (let x = 0; x < 128; x++) {
      const expected = x >= 32 && x < 96 && y >= 32 && y < 96 ? [216, 34, 34] : [255, 255, 255];
      assert.deepEqual([...raw.subarray(row + 1 + x * 3, row + 4 + x * 3)], expected);
    }
  }
  return png;
}

test('both provider probes send the same decodable RGB PNG with valid chunk CRCs', async () => {
  const capturedImages = [];
  for (const provider of ['openai', 'gemini']) {
    let body;
    const result = await probeProvider({
      provider, apiKey: 'mock-only-key',
      fetchImpl: async (_url, options) => {
        body = JSON.parse(options.body);
        return provider === 'openai' ? openAiSuccess() : geminiSuccess();
      },
    });
    assert.equal(result.available, true);
    assert.ok(body);
    if (provider === 'openai') {
      const imageUrl = body.input[0].content[1].image_url;
      assert.match(imageUrl, /^data:image\/png;base64,/);
      capturedImages.push(decodeProbePng(imageUrl.split(',')[1]));
    } else {
      const {mimeType, data} = body.contents[0].parts[1].inlineData;
      assert.equal(mimeType, 'image/png');
      capturedImages.push(decodeProbePng(data));
    }
  }
  assert.deepEqual(capturedImages[0], capturedImages[1]);
});

test('a 200 probe response without a positive JSON acknowledgement is not healthy', async () => {
  for (const outputText of ['not json', '{"ok":false}', '{"unexpected":true}']) {
    const result = await probeProvider({
      provider: 'openai', apiKey: 'mock-only-key',
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({output_text: outputText}) }),
    });
    assert.equal(result.available, false);
    assert.equal(result.category, 'invalid_model_output');
    assert.equal(result.status, 200);
  }
});
