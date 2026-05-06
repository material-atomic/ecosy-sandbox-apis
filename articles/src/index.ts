import { AppTeleport } from "./core/teleport";
import { Anchor, type AnchorLike } from "./core/anchor";
import { routerFrom, type RouteSpec } from "./core/router";
import {
  ipLimit,
  tokenLimit,
  accountLimit,
  d1TokenLookup,
  LimitDomain,
  CacheStore,
  D1Store,
  KvStore,
} from "./core/rate-limit";
import type { ArticlesEnv } from "./env";

const routes: RouteSpec<ArticlesEnv>[] = [
  {
    method: "GET",
    pathname: "/v1/articles",
    handler: async (_req, env) => {
      const result = await env.DB
        .prepare("SELECT id, title, author_id, created_at FROM articles ORDER BY created_at DESC LIMIT 50")
        .all();
      return Response.json({ articles: result.results });
    },
  },
  {
    method: "GET",
    pathname: "/v1/articles/:id",
    handler: async (_req, env, _ctx, params) => {
      const row = await env.DB
        .prepare("SELECT id, title, body, author_id, created_at FROM articles WHERE id = ?")
        .bind(params.id)
        .first();
      if (!row) {
        return Response.json({ error: "not_found", id: params.id }, { status: 404 });
      }
      return Response.json(row);
    },
  },
  {
    method: "POST",
    pathname: "/v1/articles",
    handler: async (req, env) => {
      const body = (await req.json().catch(() => null)) as
        | { title?: string; body?: string; authorId?: string }
        | null;
      if (!body?.title || !body.body || !body.authorId) {
        return Response.json(
          { error: "bad_request", missing: ["title", "body", "authorId"] },
          { status: 400 },
        );
      }
      const id = crypto.randomUUID();
      await env.DB
        .prepare("INSERT INTO articles (id, title, body, author_id) VALUES (?, ?, ?, ?)")
        .bind(id, body.title, body.body, body.authorId)
        .run();
      return Response.json({ id, title: body.title }, { status: 201 });
    },
  },
];

AppTeleport.inject({
  anchor: Anchor({
    limit: LimitDomain({
      ip: ipLimit<ArticlesEnv>({
        store: () => new CacheStore("articles.ip"),
      }),
      token: tokenLimit<ArticlesEnv>({
        store: (_req, env) => new D1Store(env.DB, "articles.token"),
      }),
      account: accountLimit<ArticlesEnv>({
        store: (_req, env) => new KvStore(env.RL_KV, "articles.account"),
        resolve: d1TokenLookup({ db: (env) => env.DB }),
      }),
    }),
    router: routerFrom<ArticlesEnv>(routes),
  }),
});

export default {
  async fetch(
    request: Request,
    env: ArticlesEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return AppTeleport.get<AnchorLike>("anchor").server.fetch(request, env, ctx);
  },
};
