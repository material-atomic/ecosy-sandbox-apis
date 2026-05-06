import { RateLimit } from "./rate-limit";
import { bearerToken } from "./identity";
import type { RateLimitDescriptor, RateLimitStore } from "./types";
import type { StoreFactory } from "./ip-limit";

export type AccountResolve<Env = unknown> = (
  token: string,
  env: Env,
) => Promise<string | null> | string | null;

export interface AccountLimitConfig<Env> extends Partial<RateLimitDescriptor> {
  store: StoreFactory<Env>;
  resolve: AccountResolve<Env>;
}

export function AccountLimit<Env = unknown>(
  descriptor: Partial<RateLimitDescriptor> = {},
) {
  abstract class AccountLimitBase extends RateLimit<Env>({
    limit: 600,
    window: 60,
    namespace: "limit.account",
    ...descriptor,
  }) {
    abstract resolve(token: string, env: Env): Promise<string | null> | string | null;

    async key(req: Request, env: Env) {
      const token = bearerToken(req);
      if (!token) return "anonymous";
      const id = await this.resolve(token, env);
      return id ?? "anonymous";
    }
  }
  return AccountLimitBase;
}

export function accountLimit<Env = unknown>(config: AccountLimitConfig<Env>) {
  const { store, resolve, ...descriptor } = config;
  return class AccountLimitConfigured extends AccountLimit<Env>(descriptor) {
    resolve(token: string, env: Env) {
      return resolve(token, env);
    }
    store(req: Request, env: Env): RateLimitStore | Promise<RateLimitStore> {
      return store(req, env);
    }
  };
}

/**
 * Built-in resolver: look up account_id in a D1 table by Bearer token.
 *
 * Default: `SELECT account_id FROM api_keys WHERE token = ?`
 */
export interface D1TokenLookupOptions<Env> {
  db: (env: Env) => D1Database;
  table?: string;
  tokenColumn?: string;
  accountColumn?: string;
}

export function d1TokenLookup<Env>(
  options: D1TokenLookupOptions<Env>,
): AccountResolve<Env> {
  const table = options.table ?? "api_keys";
  const tokenCol = options.tokenColumn ?? "token";
  const accountCol = options.accountColumn ?? "account_id";
  const sql = `SELECT ${accountCol} AS account_id FROM ${table} WHERE ${tokenCol} = ?`;

  return async (token, env) => {
    const row = await options
      .db(env)
      .prepare(sql)
      .bind(token)
      .first<{ account_id: string }>();
    return row?.account_id ?? null;
  };
}
