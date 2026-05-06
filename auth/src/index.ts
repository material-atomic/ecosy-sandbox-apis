import { Router } from "@ecosy/hoapp/router";
import type { RouterBinding } from "@ecosy/hoapp";
import type { Context, MiddlewareHandler } from "hono";
import {
  RateLimit,
  CacheStore,
  D1Store,
  KvStore,
  clientIp,
  bearerToken,
  withQueryLimit,
  QueryLimitExceededError,
  type RateLimitDecision,
  type RateLimitStore,
} from "./middleware/rate-limit";
import type { AuthEnv } from "./env";
import router from "./router";

type AuthBinding = RouterBinding<AuthEnv>;

class IpLimit extends RateLimit<AuthEnv>({
  limit: 30,
  window: 60,
  namespace: "auth.ip",
}) {
  private readonly cache = new CacheStore("auth.ip");
  key(req: Request) {
    return clientIp(req);
  }
  store(): RateLimitStore {
    return this.cache;
  }
}

class TokenLimit extends RateLimit<AuthEnv>({
  limit: 120,
  window: 60,
  namespace: "auth.token",
}) {
  key(req: Request) {
    return bearerToken(req) || "anonymous";
  }
  store(_req: Request, env: AuthEnv): RateLimitStore {
    return new D1Store(env.DB, "auth.token");
  }
}

class AccountLimit extends RateLimit<AuthEnv>({
  limit: 600,
  window: 60,
  namespace: "auth.account",
}) {
  async key(req: Request, env: AuthEnv) {
    const token = bearerToken(req);
    if (!token) return "anonymous";
    const row = await env.DB
      .prepare("SELECT account_id FROM api_keys WHERE token = ?")
      .bind(token)
      .first<{ account_id: string }>();
    return row?.account_id ?? "anonymous";
  }
  store(_req: Request, env: AuthEnv): RateLimitStore {
    return new KvStore(env.RL_KV, "auth.account");
  }
}

const ipLimit = new IpLimit();
const tokenLimit = new TokenLimit();
const accountLimit = new AccountLimit();

function applyHeaders(c: Context, d: RateLimitDecision) {
  c.header("X-RateLimit-Limit", String(d.limit));
  c.header("X-RateLimit-Remaining", String(d.remaining));
  c.header("X-RateLimit-Reset", String(Math.ceil(d.resetAt / 1000)));
  if (!d.allowed) c.header("Retry-After", String(d.retryAfter));
}

const rateLimit: MiddlewareHandler<AuthBinding> = async (c, next) => {
  const req = c.req.raw;
  const env = c.env;

  const decisions: RateLimitDecision[] = [await ipLimit.check(req, env)];
  if (bearerToken(req)) {
    decisions.push(await tokenLimit.check(req, env));
    decisions.push(await accountLimit.check(req, env));
  }

  const rejected = decisions.find((d) => !d.allowed);
  applyHeaders(c, rejected ?? decisions[0]!);

  if (rejected) {
    return c.json(
      {
        error: "rate_limit_exceeded",
        retryAfter: rejected.retryAfter,
        limit: rejected.limit,
      },
      429,
    );
  }
  return next();
};

const queryQuota: MiddlewareHandler<AuthBinding> = async (c, next) => {
  const wrapped = withQueryLimit(c.env.DB, { maxQueries: 50 });
  Object.defineProperty(c.env, "DB", {
    value: wrapped.db,
    configurable: true,
    writable: true,
  });
  try {
    return await next();
  } catch (e) {
    if (e instanceof QueryLimitExceededError) {
      return c.json({ error: "query_limit_exceeded", limit: e.limit }, 429);
    }
    throw e;
  }
};

const app = Router.create<AuthEnv>({
  base: "/v1",
  useFactory: [
    { path: "*", use: queryQuota },
    { path: "*", use: rateLimit },
  ],
});

Router.add(app, router);

export default app;
