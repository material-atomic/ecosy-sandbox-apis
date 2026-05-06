export type Handler<Env = unknown> = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  params: Record<string, string>,
) => Response | Promise<Response>;

export interface RouteSpec<Env = unknown> {
  method: string;
  pathname: string;
  handler: Handler<Env>;
}

export interface RouterLike {
  fetch(
    request: Request,
    env: unknown,
    ctx: ExecutionContext,
  ): Promise<Response>;
}

interface CompiledRoute<Env = unknown> {
  method: string;
  pattern: URLPattern;
  handler: Handler<Env>;
}

export function routerFrom<Env = unknown>(specs: RouteSpec<Env>[]) {
  return class RouterConfigured extends Router<Env> {
    constructor() {
      super(specs);
    }
  };
}

export class Router<Env = unknown> implements RouterLike {
  private readonly routes: CompiledRoute<Env>[];

  constructor(specs: RouteSpec<Env>[] = []) {
    this.routes = specs.map((s) => ({
      method: s.method.toUpperCase(),
      pattern: new URLPattern({ pathname: s.pathname }),
      handler: s.handler,
    }));
  }

  fetch = async (
    request: Request,
    env: unknown,
    ctx: ExecutionContext,
  ): Promise<Response> => {
    const url = new URL(request.url);
    for (const route of this.routes) {
      if (route.method !== request.method) continue;
      const match = route.pattern.exec({ pathname: url.pathname });
      if (match) {
        const params = (match.pathname.groups ?? {}) as Record<string, string>;
        return route.handler(request, env as Env, ctx, params);
      }
    }
    return new Response(
      JSON.stringify({ error: "not_found", path: url.pathname }),
      {
        status: 404,
        headers: { "Content-Type": "application/json" },
      },
    );
  };
}
