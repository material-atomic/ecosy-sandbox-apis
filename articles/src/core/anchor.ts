import { Injectable } from "@ecosy/classable";
import type { InjectClassable, InjectedAccessor } from "@ecosy/classable";
import { Server, type ServerNode } from "./server";
import type { LimitDomainLike } from "./rate-limit/limit-domain";
import type { RouterLike } from "./router";

export interface AnchorOptions {
  limit: InjectClassable<unknown, InjectedAccessor>;
  router: InjectClassable<unknown, InjectedAccessor>;
}

export interface AnchorLike {
  readonly limit: LimitDomainLike;
  readonly router: RouterLike;
  readonly server: ServerNode;
}

export function Anchor(options: AnchorOptions) {
  return class AnchorImpl extends Injectable({
    limit: options.limit,
    router: options.router,
    server: Server,
  }) {};
}
