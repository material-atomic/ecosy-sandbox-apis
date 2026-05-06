import type {
  RateLimitDecision,
  RateLimitDescriptor,
  RateLimitEntry,
  RateLimitStore,
} from "./types";

export function RateLimit<Env = unknown>(descriptor: RateLimitDescriptor) {
  abstract class RateLimitBase {
    static readonly descriptor: RateLimitDescriptor = Object.freeze({ ...descriptor });

    abstract key(req: Request, env: Env): string | Promise<string>;
    abstract store(req: Request, env: Env): RateLimitStore | Promise<RateLimitStore>;

    async check(req: Request, env: Env): Promise<RateLimitDecision> {
      const desc = (this.constructor as typeof RateLimitBase).descriptor;
      const ns = desc.namespace ?? "default";
      const ident = await this.key(req, env);
      const fullKey = `${ns}:${ident}`;
      const store = await this.store(req, env);
      const now = Date.now();

      const entry = await this.bump(store, fullKey, desc.window, now);
      const ttl = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      const remaining = Math.max(0, desc.limit - entry.count);
      const allowed = entry.count <= desc.limit;

      return {
        allowed,
        limit: desc.limit,
        remaining,
        resetAt: entry.resetAt,
        retryAfter: allowed ? 0 : ttl,
      };
    }

    private async bump(
      store: RateLimitStore,
      key: string,
      windowSeconds: number,
      now: number,
    ): Promise<RateLimitEntry> {
      if (store.increment) {
        return store.increment(key, windowSeconds, now);
      }
      const previous = await store.get(key);
      const entry: RateLimitEntry =
        previous && previous.resetAt > now
          ? { count: previous.count + 1, resetAt: previous.resetAt }
          : { count: 1, resetAt: now + windowSeconds * 1000 };
      const ttl = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      await store.put(key, entry, ttl);
      return entry;
    }
  }

  return RateLimitBase;
}
