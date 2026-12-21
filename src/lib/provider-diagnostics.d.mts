export type ProviderFailure = {
  category: string;
  retryable: boolean;
  providerCode: string | null;
  providerType: string | null;
  providerRequestId: string | null;
};
export function classifyProviderFailure(status: number, body: unknown): ProviderFailure;
export function classifyNetworkFailure(error: unknown): {
  category: 'provider_timeout' | 'network_error';
  retryable: true;
  errorName: string;
  errorCode: string | null;
};
