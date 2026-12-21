export type ProviderFailure = {
  category: string;
  retryable: boolean;
  providerCode: string | null;
  providerType: string | null;
  providerRequestId: string | null;
};

export function classifyProviderFailure(status: number, body: unknown): ProviderFailure {
  const root = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const error = root.error && typeof root.error === 'object' ? root.error as Record<string, unknown> : root;
  const code = typeof error.code === 'string' ? error.code : null;
  const type = typeof error.type === 'string' ? error.type : null;
  const normalized = (code || type || '').toLowerCase();
  const providerRequestId = typeof root.request_id === 'string' ? root.request_id : null;

  if (status === 401) return {category:'authentication_failed',retryable:false,providerCode:code,providerType:type,providerRequestId};
  if (status === 403) return {category:'permission_denied',retryable:false,providerCode:code,providerType:type,providerRequestId};
  if (status === 404 || normalized.includes('model_not_found')) return {category:'model_unavailable',retryable:false,providerCode:code,providerType:type,providerRequestId};
  if (status === 429 && (normalized.includes('insufficient_quota') || normalized.includes('billing'))) return {category:'quota_exhausted',retryable:false,providerCode:code,providerType:type,providerRequestId};
  if (status === 429) return {category:'rate_limited',retryable:true,providerCode:code,providerType:type,providerRequestId};
  if (status === 408) return {category:'provider_timeout',retryable:true,providerCode:code,providerType:type,providerRequestId};
  if (status >= 500) return {category:'provider_unavailable',retryable:true,providerCode:code,providerType:type,providerRequestId};
  if (status === 400) return {category:'invalid_provider_request',retryable:false,providerCode:code,providerType:type,providerRequestId};
  return {category:'provider_rejected_request',retryable:false,providerCode:code,providerType:type,providerRequestId};
}

export function classifyNetworkFailure(error: unknown) {
  const err = error instanceof Error ? error as Error & {code?:string; cause?:{code?:string}} : null;
  const code = err?.code || err?.cause?.code || null;
  const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError' || code === 'ETIMEDOUT';
  return {
    category: timedOut ? 'provider_timeout' : 'network_error',
    retryable: true,
    errorName: err?.name || 'UnknownError',
    errorCode: code,
    errorMessage: (err?.message || 'Unknown network error').slice(0,240),
  };
}
