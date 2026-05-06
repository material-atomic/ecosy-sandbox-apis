import type { RateLimitEntry, RateLimitStore } from "./types";

export class CacheStore implements RateLimitStore {
  constructor(private readonly namespace: string) {}

  private cacheKey(key: string): Request {
    return new Request(
      `https://${this.namespace}.rate-limit.invalid/${encodeURIComponent(key)}`,
    );
  }

  async get(key: string): Promise<RateLimitEntry | null> {
    const cached = await caches.default.match(this.cacheKey(key));
    if (!cached) return null;
    return (await cached.json()) as RateLimitEntry;
  }

  async put(key: string, entry: RateLimitEntry, ttlSeconds: number): Promise<void> {
    await caches.default.put(
      this.cacheKey(key),
      new Response(JSON.stringify(entry), {
        headers: { "Cache-Control": `public, max-age=${ttlSeconds}` },
      }),
    );
  }
}

export interface D1StoreOptions {
  table?: string;
}

export class D1Store implements RateLimitStore {
  private readonly table: string;

  constructor(
    private readonly db: D1Database,
    private readonly namespace: string,
    options?: D1StoreOptions,
  ) {
    this.table = options?.table ?? "rate_limit_entries";
  }

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async get(key: string): Promise<RateLimitEntry | null> {
    const row = await this.db
      .prepare(`SELECT count, reset_at FROM ${this.table} WHERE key = ?`)
      .bind(this.fullKey(key))
      .first<{ count: number; reset_at: number }>();
    if (!row) return null;
    return { count: row.count, resetAt: row.reset_at };
  }

  async put(key: string, entry: RateLimitEntry, _ttlSeconds: number): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO ${this.table} (key, count, reset_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET count = excluded.count, reset_at = excluded.reset_at`,
      )
      .bind(this.fullKey(key), entry.count, entry.resetAt)
      .run();
  }

  async increment(
    key: string,
    windowSeconds: number,
    now: number,
  ): Promise<RateLimitEntry> {
    const fk = this.fullKey(key);
    const newReset = now + windowSeconds * 1000;
    const row = await this.db
      .prepare(
        `INSERT INTO ${this.table} (key, count, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET
           count = CASE WHEN ${this.table}.reset_at > ? THEN ${this.table}.count + 1 ELSE 1 END,
           reset_at = CASE WHEN ${this.table}.reset_at > ? THEN ${this.table}.reset_at ELSE ? END
         RETURNING count, reset_at`,
      )
      .bind(fk, newReset, now, now, newReset)
      .first<{ count: number; reset_at: number }>();
    if (!row) {
      throw new Error("D1Store.increment: no row returned");
    }
    return { count: row.count, resetAt: row.reset_at };
  }
}

export class KvStore implements RateLimitStore {
  constructor(
    private readonly kv: KVNamespace,
    private readonly namespace: string,
  ) {}

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async get(key: string): Promise<RateLimitEntry | null> {
    const json = await this.kv.get<RateLimitEntry>(this.fullKey(key), "json");
    return json ?? null;
  }

  async put(key: string, entry: RateLimitEntry, ttlSeconds: number): Promise<void> {
    await this.kv.put(this.fullKey(key), JSON.stringify(entry), {
      expirationTtl: Math.max(60, ttlSeconds),
    });
  }
}
