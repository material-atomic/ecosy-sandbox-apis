export interface QueryLimitDescriptor {
  readonly maxQueries: number;
}

export class QueryLimitExceededError extends Error {
  readonly name = "QueryLimitExceededError";
  constructor(public readonly limit: number) {
    super(`D1 query limit exceeded (max ${limit} queries per request)`);
  }
}

export interface QueryQuotaState {
  used: number;
  readonly limit: number;
}

export interface QuotaWrappedDb {
  db: D1Database;
  state: QueryQuotaState;
}

export function withQueryLimit(
  db: D1Database,
  descriptor: QueryLimitDescriptor,
): QuotaWrappedDb {
  const state: QueryQuotaState = { used: 0, limit: descriptor.maxQueries };
  const consume = (n: number) => {
    state.used += n;
    if (state.used > state.limit) {
      throw new QueryLimitExceededError(state.limit);
    }
  };

  const wrapped = new Proxy(db, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;

      if (prop === "prepare" || prop === "exec") {
        return (...args: unknown[]) => {
          consume(1);
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      if (prop === "batch") {
        return (stmts: unknown[]) => {
          consume(Array.isArray(stmts) ? stmts.length : 1);
          return (value as (...a: unknown[]) => unknown).apply(target, [stmts]);
        };
      }
      return (value as (...a: unknown[]) => unknown).bind(target);
    },
  });

  return { db: wrapped, state };
}
