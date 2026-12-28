// Push delivery (FCM) was removed along with Firebase. In-app notifications are unaffected.
// Re-introduce a provider (e.g. Web Push) here if browser push is needed later.
export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushDispatchResult {
  status: 'sent' | 'failed' | 'no_tokens' | 'unconfigured';
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  errorMessage?: string;
}

export function isFcmConfigured(): boolean {
  return false;
}

export async function sendFcmMulticast(
  tokens: string[],
  _payload: PushPayload,
): Promise<PushDispatchResult> {
  const hasTokens = tokens.some((t) => t.trim());
  return {
    status: hasTokens ? 'unconfigured' : 'no_tokens',
    successCount: 0,
    failureCount: 0,
    invalidTokens: [],
    errorMessage: hasTokens ? 'Push delivery is not enabled.' : undefined,
  };
}
