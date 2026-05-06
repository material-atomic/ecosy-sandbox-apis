import { RateLimit } from "./rate-limit";
import { clientIp } from "./identity";
import type { RateLimitDescriptor, RateLimitStore } from "./types";

export type StoreFactory<Env> = (
  req: Request,
  env: Env,
) => RateLimitStore | Promise<RateLimitStore>;

export interface IpLimitConfig<Env> extends Partial<RateLimitDescriptor> {
  store: StoreFactory<Env>;
}

/**
 * Abstract factory — for advanced users who want to override `key()`/`store()`.
 */
export function IpLimit<Env = unknown>(
  descriptor: Partial<RateLimitDescriptor> = {},
) {
  abstract class IpLimitBase extends RateLimit<Env>({
    limit: 30,
    window: 60,
    namespace: "limit.ip",
    ...descriptor,
  }) {
    key(req: Request) {
      return clientIp(req);
    }
  }
  return IpLimitBase;
}

/**
 * Declarative factory — pass config, get a ready-to-inject class.
 */
export function ipLimit<Env = unknown>(config: IpLimitConfig<Env>) {
  const { store, ...descriptor } = config;
  return class IpLimitConfigured extends IpLimit<Env>(descriptor) {
    store(req: Request, env: Env): RateLimitStore | Promise<RateLimitStore> {
      return store(req, env);
    }
  };
}
