const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const OPENAI_ENDPOINT = 'https://api.openai.com/v1/responses';

// A deterministic 128×128 RGB PNG (red square on white), used only for the inference health probe.
// The regression test decodes the actual image sent to each provider and checks every chunk CRC.
const PROBE_IMAGE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAAA5ElEQVR42u3RAQ0AQAgDMbTgXxBu/lUQAullCtZ4Gi1cAACAAAAQAAACAEAAAAgAAAEAIAAABACAAAAQAAACAEAAAAgAAAEAoAUAlbl6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAUAAQAgAAAEAIAAABAAAAIAQAAACAAAAAIAQAAACAAAAQAgAAAEAIAAAFB7H2DrOXDdxw90AAAAAElFTkSuQmCC';

function getAbortSignal(timeoutMs) {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
}

function retryAfterMilliseconds(headers) {
  const raw = headers?.get?.('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

function providerParamFrom(payload) {
  const value = payload?.error?.param;
  return typeof value === 'string' ? value.replace(/[^a-zA-Z0-9_.[\]-]/g, '').slice(0, 100) : null;
}

function providerCodeFrom(payload) {
  const candidate = payload?.error?.status || payload?.error?.code || payload?.error?.type;
  return typeof candidate === 'string'
    ? candidate.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 80)
    : null;
}

function providerRequestIdFrom(headers) {
  for (const name of ['x-request-id', 'request-id', 'x-goog-request-id']) {
    const value = headers?.get?.(name);
    if (typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(value)) return value;
  }
  return null;
}

function providerMessageCategoryFrom(payload) {
  const message = typeof payload?.error?.message === 'string' ? payload.error.message : '';
  if (/unsupported|unknown parameter|unrecognized field/i.test(message)) return 'unsupported_parameter';
  if (/model.{0,30}(not found|unavailable|does not exist|not available)/i.test(message)) return 'model_unavailable';
  if (/image|mime|base64|media type/i.test(message)) return 'image_input_rejected';
  if (/json|structured output|response format/i.test(message)) return 'structured_output_rejected';
  if (/quota|billing|insufficient.{0,20}(credit|quota)/i.test(message)) return 'quota_or_billing';
  if (/api key|authentication|unauthorized/i.test(message)) return 'authentication';
  return message ? 'provider_error' : null;
}

export function classifyProviderFailure({ status, errorName } = {}) {
  if (errorName === 'TimeoutError' || errorName === 'AbortError' || status === 408) {
    return { category: 'timeout', retryable: true };
  }
  if (errorName === 'TypeError' || (!Number.isInteger(status) && errorName)) {
    return { category: 'network_error', retryable: true };
  }
  if (status === 401 || status === 403) return { category: 'invalid_credentials', retryable: false };
  if (status === 404) return { category: 'model_not_found', retryable: false };
  if (status === 413) return { category: 'payload_too_large', retryable: false };
  if (status === 429) return { category: 'rate_limited_or_quota_exceeded', retryable: true };
  if (status === 400) return { category: 'invalid_provider_request', retryable: false };
  if (Number.isInteger(status) && (status >= 500 || RETRYABLE_STATUSES.has(status))) {
    return { category: 'provider_unavailable', retryable: true };
  }
  if (Number.isInteger(status) && status >= 400) {
    return { category: 'provider_rejected_request', retryable: false };
  }
  return { category: 'network_error', retryable: true };
}

function extractOutputText(payload, provider) {
  if (provider === 'openai') {
    if (typeof payload?.output_text === 'string') return payload.output_text.trim();
    return (payload?.output || [])
      .flatMap(item => item?.content || [])
      .filter(part => part?.type === 'output_text' && typeof part.text === 'string')
      .map(part => part.text)
      .join('')
      .trim();
  }

  return (payload?.candidates?.[0]?.content?.parts || [])
    .filter(part => typeof part?.text === 'string')
    .map(part => part.text)
    .join('')
    .trim();
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function requestProvider({
  provider,
  apiKey,
  model,
  prompt,
  mimeType,
  imageBase64,
  timeoutMs = 12_000,
  maxOutputTokens = 5000,
  fetchImpl = fetch,
}) {
  const resolvedModel = (model || (provider === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL)).trim();
  const signal = getAbortSignal(timeoutMs);
  let url;
  let headers;
  let body;

  if (provider === 'gemini') {
    url = `${GEMINI_ENDPOINT}/${encodeURIComponent(resolvedModel)}:generateContent`;
    headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
    const parts = [{ text: prompt }];
    if (imageBase64 && mimeType) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    body = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens,
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    };
  } else if (provider === 'openai') {
    url = OPENAI_ENDPOINT;
    headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
    const content = [{ type: 'input_text', text: prompt }];
    if (imageBase64 && mimeType) {
      content.push({ type: 'input_image', image_url: `data:${mimeType};base64,${imageBase64}`, detail: 'high' });
    }
    body = {
      model: resolvedModel,
      input: [{ role: 'user', content }],
      text: { format: { type: 'json_object' } },
      max_output_tokens: maxOutputTokens,
    };
  } else {
    return {
      ok: false,
      provider,
      model: resolvedModel,
      status: null,
      providerCode: null,
      ...classifyProviderFailure({ errorName: 'TypeError' }),
      outputText: '',
    };
  }

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
      cache: 'no-store',
    });
    const providerRequestId = providerRequestIdFrom(response.headers);
    const payload = await readJson(response);
    if (!response.ok) {
      return {
        ok: false,
        provider,
        model: resolvedModel,
        status: response.status,
        providerRequestId,
        providerCode: providerCodeFrom(payload),
        providerParam: providerParamFrom(payload),
        providerMessageCategory: providerMessageCategoryFrom(payload),
        retryAfterMs: retryAfterMilliseconds(response.headers),
        ...classifyProviderFailure({ status: response.status }),
        outputText: '',
      };
    }

    const outputText = extractOutputText(payload, provider);
    if (!outputText) {
      return {
        ok: false,
        provider,
        model: resolvedModel,
        status: response.status,
        providerRequestId,
        providerCode: providerCodeFrom(payload),
        providerMessageCategory: providerMessageCategoryFrom(payload),
        category: 'empty_model_response',
        retryable: false,
        outputText: '',
      };
    }

    return {
      ok: true,
      provider,
      model: resolvedModel,
      status: response.status,
      providerRequestId,
      providerCode: null,
      category: null,
      retryable: false,
      outputText,
    };
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    return {
      ok: false,
      provider,
      model: resolvedModel,
      status: null,
      providerCode: null,
      ...classifyProviderFailure({ errorName }),
      outputText: '',
    };
  }
}

export async function runProviderSequence({
  providers,
  prompt,
  mimeType,
  imageBase64,
  requestId,
  timeoutMs = 12_000,
  attempts = 2,
  maxTotalDurationMs = 50_000,
  fetchImpl = fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  random = Math.random,
  validateOutput = outputText => ({ success: true, value: outputText }),
  onEvent = () => {},
}) {
  const failures = [];
  const sequenceStartedAt = Date.now();
  const boundedProviders = providers.slice(0, 2);

  for (const config of boundedProviders) {
    const provider = config.provider;
    const model = (config.model || (provider === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL)).trim();

    if (!config.apiKey) {
      const failure = {
        provider, model, status: null, providerCode: null,
        category: 'missing_credentials', retryable: false, attempt: 0, durationMs: 0,
      };
      failures.push(failure);
      onEvent({ event: 'ai_provider_skipped', requestId, ...failure });
      continue;
    }

    for (let attempt = 1; attempt <= Math.min(3, Math.max(1, attempts)); attempt += 1) {
      const remainingMs = maxTotalDurationMs - (Date.now() - sequenceStartedAt);
      if (remainingMs <= 0) break;
      const startedAt = Date.now();
      const result = await requestProvider({
        provider,
        apiKey: config.apiKey,
        model,
        prompt,
        mimeType,
        imageBase64,
        timeoutMs: Math.max(1, Math.min(timeoutMs, remainingMs)),
        fetchImpl,
      });
      const durationMs = Math.max(0, Date.now() - startedAt);

      if (!result.ok) {
        const failure = {
          provider, model, status: result.status, providerRequestId: result.providerRequestId ?? null,
          providerCode: result.providerCode, providerParam: result.providerParam ?? null,
          providerMessageCategory: result.providerMessageCategory ?? null,
          category: result.category, retryable: result.retryable, attempt, durationMs,
          retryAfterMs: result.retryAfterMs ?? null,
        };
        failures.push(failure);
        onEvent({ event: 'ai_provider_attempt_failed', requestId, ...failure });
        if (result.retryable && attempt < Math.min(3, Math.max(1, attempts))) {
          const remainingAfterCall = maxTotalDurationMs - (Date.now() - sequenceStartedAt);
          const exponentialDelay = Math.min(4_000, 300 * (2 ** (attempt - 1)));
          const jitteredDelay = Math.round(exponentialDelay * (0.5 + Math.max(0, Math.min(1, random()))));
          const delayMs = result.retryAfterMs == null ? jitteredDelay : Math.max(jitteredDelay, result.retryAfterMs);
          if (delayMs < remainingAfterCall) {
            await sleep(delayMs);
            continue;
          }
        }
        break;
      }

      let validation;
      try {
        validation = validateOutput(result.outputText);
      } catch {
        validation = { success: false };
      }
      if (!validation || validation.success !== true) {
        const failure = {
          provider, model, status: result.status, providerCode: null,
          category: 'invalid_model_output', retryable: false, attempt, durationMs,
        };
        failures.push(failure);
        onEvent({ event: 'ai_provider_attempt_failed', requestId, ...failure });
        break;
      }

      onEvent({
        event: 'ai_provider_success',
        requestId,
        provider,
        model,
        status: result.status,
        providerRequestId: result.providerRequestId ?? null,
        attempt,
        durationMs,
        failoverCount: failures.filter(item => item.category !== 'missing_credentials').length,
      });
      return {
        ok: true,
        provider,
        model,
        data: validation.value,
        failures,
      };
    }
  }

  return { ok: false, failures };
}

export async function probeProvider({
  provider,
  apiKey,
  model,
  timeoutMs = 7_000,
  fetchImpl = fetch,
}) {
  const resolvedModel = (model || (provider === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL)).trim();
  if (!apiKey) {
    return { provider, model: resolvedModel, configured: false, available: false, category: 'missing_credentials', durationMs: 0 };
  }

  const startedAt = Date.now();
  const result = await requestProvider({
    provider,
    apiKey,
    model: resolvedModel,
    prompt: 'This is a service health probe. Inspect the attached image. If it shows a red square on a white background, return exactly the JSON object {"ok":true}; otherwise return {"ok":false}.',
    mimeType: 'image/png',
    imageBase64: PROBE_IMAGE_BASE64,
    timeoutMs,
    maxOutputTokens: 128,
    fetchImpl,
  });
  const durationMs = Math.max(0, Date.now() - startedAt);
  let acknowledged = false;
  if (result.ok) {
    try {
      acknowledged = JSON.parse(result.outputText)?.ok === true;
    } catch {
      // A nonempty but invalid response does not establish inference readiness.
    }
  }
  return {
    provider,
    model: resolvedModel,
    configured: true,
    available: result.ok && acknowledged,
    category: result.ok ? (acknowledged ? null : 'invalid_model_output') : result.category,
    providerRequestId: result.providerRequestId ?? null,
    providerCode: result.ok ? null : result.providerCode,
    providerParam: result.ok ? null : result.providerParam,
    providerMessageCategory: result.ok ? null : result.providerMessageCategory ?? null,
    status: result.status,
    durationMs,
  };
}
