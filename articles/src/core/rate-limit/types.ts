export interface RateLimitDescriptor {
  readonly limit: number;
  readonly window: number;
  readonly namespace?: string;
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfter: number;
}

export interface RateLimitStore {
  get(key: string): Promise<RateLimitEntry | null>;
  put(key: string, entry: RateLimitEntry, ttlSeconds: number): Promise<void>;
  increment?(key: string, windowSeconds: number, now: number): Promise<RateLimitEntry>;
}

export interface RateLimitOutcome {
  response: Response | null;
  headers: Headers;
}

export interface RateLimitInstance<Env = unknown> {
  check(req: Request, env: Env): Promise<RateLimitDecision>;
}

export class RateLimitExceededError extends Error {
  readonly name = "RateLimitExceededError";
  constructor(public readonly decision: RateLimitDecision) {
    super(`rate limit exceeded; retry after ${decision.retryAfter}s`);
  }
}
