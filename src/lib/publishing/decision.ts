export type PublishAttempt = {
  ok: boolean;
  externalId?: string;
  transient?: boolean;
  error?: string;
};

export function acceptedPublication(attempt: PublishAttempt) {
  return attempt.ok && typeof attempt.externalId === "string" && attempt.externalId.trim().length > 0;
}

export function nextRetryDelayMs(attemptCount: number) {
  return Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.max(0, attemptCount - 1));
}

export function shouldRetry(attempt: PublishAttempt, attemptCount: number, maxAttempts: number) {
  return !acceptedPublication(attempt) && attempt.transient === true && attemptCount < maxAttempts;
}
