import type { Context } from "hono";

interface InterceptorLike<Ctx = unknown> {
  intercept(ctx: Ctx, next: () => Promise<unknown>): unknown | Promise<unknown>;
}

export interface RateLimitDescriptor {
  readonly limit: number;
  readonly window: number;
  readonly namespace?: string;
}

interface Entry {
  count: number;
  resetAt: number;
}

export function RateLimit(descriptor: RateLimitDescriptor) {
  abstract class RateLimitBase<Ctx = unknown> implements InterceptorLike<Ctx> {
    static readonly descriptor: RateLimitDescriptor = Object.freeze({ ...descriptor });

    abstract key(ctx: Ctx): string | Promise<string>;

    setHeader?(ctx: Ctx, name: string, value: string): void;
    reject?(
      ctx: Ctx,
      info: { retryAfter: number; limit: number },
    ): unknown | Promise<unknown>;

    async intercept(ctx: Ctx, next: () => Promise<unknown>): Promise<unknown> {
      const desc = (this.constructor as typeof RateLimitBase).descriptor;
      const ns = desc.namespace ?? "rate-limit.invalid";
      const cacheKey = new Request(
        `https://${ns}/${encodeURIComponent(await this.key(ctx))}`,
      );
      const cache = caches.default;
      const now = Date.now();

      const cached = await cache.match(cacheKey);
      const previous = cached ? ((await cached.json()) as Entry) : null;

      const entry: Entry =
        previous && previous.resetAt > now
          ? { count: previous.count + 1, resetAt: previous.resetAt }
          : { count: 1, resetAt: now + desc.window * 1000 };

      const ttl = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(entry), {
          headers: { "Cache-Control": `public, max-age=${ttl}` },
        }),
      );

      this.setHeader?.(ctx, "X-RateLimit-Limit", String(desc.limit));
      this.setHeader?.(
        ctx,
        "X-RateLimit-Remaining",
        String(Math.max(0, desc.limit - entry.count)),
      );
      this.setHeader?.(ctx, "X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

      if (entry.count > desc.limit) {
        this.setHeader?.(ctx, "Retry-After", String(ttl));
        if (this.reject) {
          return this.reject(ctx, { retryAfter: ttl, limit: desc.limit });
        }
        throw new Error(`Rate limit exceeded. Retry after ${ttl}s.`);
      }

      return next();
    }
  }

  return RateLimitBase;
}

export class IpRateLimit extends RateLimit({
  limit: 30,
  window: 60,
  namespace: "auth",
}) {
  async key(c: Context) {
    return (
      c.req.header("CF-Connecting-IP") ??
      c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ??
      "unknown"
    );
  }

  setHeader(c: Context, name: string, value: string) {
    c.header(name, value);
  }

  reject(c: Context, info: { retryAfter: number; limit: number }) {
    return c.json(
      { error: "rate_limit_exceeded", retryAfter: info.retryAfter, limit: info.limit },
      429,
    );
  }
}
