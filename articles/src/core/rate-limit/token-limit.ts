import { RateLimit } from "./rate-limit";
import { bearerToken } from "./identity";
import type { RateLimitDescriptor, RateLimitStore } from "./types";
import type { StoreFactory } from "./ip-limit";

export interface TokenLimitConfig<Env> extends Partial<RateLimitDescriptor> {
  store: StoreFactory<Env>;
}

export function TokenLimit<Env = unknown>(
  descriptor: Partial<RateLimitDescriptor> = {},
) {
  abstract class TokenLimitBase extends RateLimit<Env>({
    limit: 120,
    window: 60,
    namespace: "limit.token",
    ...descriptor,
  }) {
    key(req: Request) {
      return bearerToken(req) || "anonymous";
    }
  }
  return TokenLimitBase;
}

export function tokenLimit<Env = unknown>(config: TokenLimitConfig<Env>) {
  const { store, ...descriptor } = config;
  return class TokenLimitConfigured extends TokenLimit<Env>(descriptor) {
    store(req: Request, env: Env): RateLimitStore | Promise<RateLimitStore> {
      return store(req, env);
    }
  };
}
