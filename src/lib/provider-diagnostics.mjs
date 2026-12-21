/**
 * Classify provider failures without retaining provider response bodies or credentials.
 * @param {number} status
 * @param {unknown} body
 */
export function classifyProviderFailure(status, body) {
  const root = body && typeof body === 'object' ? body : {};
  const error = root.error && typeof root.error === 'object' ? root.error : root;
  const code = typeof error.code === 'string' ? error.code : null;
  const type = typeof error.type === 'string' ? error.type : null;
  const normalized = (code || type || '').toLowerCase();
  const providerRequestId = typeof root.request_id === 'string' ? root.request_id : null;
  const base = { providerCode: code, providerType: type, providerRequestId };

  if (status === 401) return { category: 'authentication_failed', retryable: false, ...base };
  if (status === 403) return { category: 'permission_denied', retryable: false, ...base };
  if (status === 404 || normalized.includes('model_not_found')) return { category: 'model_unavailable', retryable: false, ...base };
  if (status === 429 && (normalized.includes('insufficient_quota') || normalized.includes('billing'))) return { category: 'quota_exhausted', retryable: false, ...base };
  if (status === 429) return { category: 'rate_limited', retryable: true, ...base };
  if (status === 408) return { category: 'provider_timeout', retryable: true, ...base };
  if (status >= 500) return { category: 'provider_unavailable', retryable: true, ...base };
  if (status === 400) return { category: 'invalid_provider_request', retryable: false, ...base };
  return { category: 'provider_rejected_request', retryable: false, ...base };
}

/**
 * Classify transport failures without logging arbitrary exception messages.
 * @param {unknown} error
 */
export function classifyNetworkFailure(error) {
  const err = error instanceof Error ? error : null;
  const code = err?.code || err?.cause?.code || null;
  const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError' || code === 'ETIMEDOUT';
  return {
    category: timedOut ? 'provider_timeout' : 'network_error',
    retryable: true,
    errorName: err?.name || 'UnknownError',
    errorCode: typeof code === 'string' ? code : null,
  };
}
