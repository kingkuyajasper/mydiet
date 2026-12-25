export type AIProvider = 'openai' | 'gemini';
export type ProviderFailureCategory =
  | 'timeout'
  | 'network_error'
  | 'invalid_credentials'
  | 'model_not_found'
  | 'payload_too_large'
  | 'rate_limited_or_quota_exceeded'
  | 'invalid_provider_request'
  | 'provider_unavailable'
  | 'provider_rejected_request'
  | 'empty_model_response'
  | 'invalid_model_output'
  | 'missing_credentials';

export interface ProviderConfig {
  provider: AIProvider;
  apiKey?: string;
  model?: string;
}

export interface ProviderFailure {
  provider: AIProvider;
  model: string;
  status: number | null;
  providerCode: string | null;
  providerParam?: string | null;
  providerRequestId?: string | null;
  providerMessageCategory?: string | null;
  category: ProviderFailureCategory;
  retryable: boolean;
  attempt: number;
  durationMs: number;
  retryAfterMs?: number | null;
}

export function classifyProviderFailure(input?: {
  status?: number;
  errorName?: string;
}): { category: ProviderFailureCategory; retryable: boolean };

export function runProviderSequence<T = unknown>(args: {
  providers: ProviderConfig[];
  prompt: string;
  mimeType: string;
  imageBase64: string;
  requestId?: string;
  timeoutMs?: number;
  attempts?: number;
  maxTotalDurationMs?: number;
  random?: () => number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  validateOutput?: (outputText: string) => { success: boolean; value?: T };
  onEvent?: (event: Record<string, unknown>) => void;
}): Promise<
  | { ok: true; provider: AIProvider; model: string; data: T; failures: ProviderFailure[] }
  | { ok: false; failures: ProviderFailure[] }
>;

export function probeProvider(args: {
  provider: AIProvider;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  provider: AIProvider;
  model: string;
  configured: boolean;
  available: boolean;
  category: ProviderFailureCategory | null;
  providerCode?: string | null;
  providerParam?: string | null;
  providerRequestId?: string | null;
  providerMessageCategory?: string | null;
  status?: number | null;
  durationMs: number;
}>;
