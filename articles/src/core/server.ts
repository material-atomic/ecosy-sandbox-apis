import { Injectable } from "@ecosy/classable";
import { Inject } from "./teleport";
import type { LimitDomainLike } from "./rate-limit/limit-domain";
import type { RouterLike } from "./router";

class ServerNode extends Injectable({}) {
  constructor(
    private readonly limit = Inject<LimitDomainLike>("limit"),
    private readonly router = Inject<RouterLike>("router"),
  ) {
    super();
  }

  fetch = async (
    request: Request,
    env: unknown,
    ctx: ExecutionContext,
  ): Promise<Response> => {
    const outcome = await this.limit.evaluate(request, env);
    if (outcome.response) return outcome.response;

    const downstream = await this.router.fetch(request, env, ctx);

    let hasHeaders = false;
    for (const _ of outcome.headers.keys()) {
      hasHeaders = true;
      break;
    }
    if (!hasHeaders) return downstream;

    const merged = new Headers(downstream.headers);
    for (const [name, value] of outcome.headers.entries()) {
      merged.set(name, value);
    }
    return new Response(downstream.body, {
      status: downstream.status,
      statusText: downstream.statusText,
      headers: merged,
    });
  };
}

export const Server = ServerNode;
export type { ServerNode };
