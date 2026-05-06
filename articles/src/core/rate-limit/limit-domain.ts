import { Injectable } from "@ecosy/classable";
import type { InjectMap } from "@ecosy/classable";
import type {
  RateLimitDecision,
  RateLimitInstance,
  RateLimitOutcome,
} from "./types";

export interface LimitDomainLike {
  evaluate(req: Request, env: unknown): Promise<RateLimitOutcome>;
}

function buildOutcome(decisions: RateLimitDecision[]): RateLimitOutcome {
  const headers = new Headers();
  if (decisions.length === 0) {
    return { response: null, headers };
  }

  const rejected = decisions.find((d) => !d.allowed);
  const reported = rejected ?? decisions[0]!;

  headers.set("X-RateLimit-Limit", String(reported.limit));
  headers.set("X-RateLimit-Remaining", String(reported.remaining));
  headers.set("X-RateLimit-Reset", String(Math.ceil(reported.resetAt / 1000)));

  if (!rejected) {
    return { response: null, headers };
  }

  headers.set("Retry-After", String(rejected.retryAfter));

  const body = JSON.stringify({
    error: "rate_limit_exceeded",
    retryAfter: rejected.retryAfter,
    limit: rejected.limit,
  });
  const responseHeaders = new Headers();
  responseHeaders.set("Content-Type", "application/json");
  for (const [name, value] of headers.entries()) {
    responseHeaders.set(name, value);
  }

  return {
    response: new Response(body, { status: 429, headers: responseHeaders }),
    headers,
  };
}

export function LimitDomain<M extends InjectMap>(map: M) {
  const keys = Object.keys(map);
  const Base = Injectable(map) as unknown as new () => Record<string, unknown>;

  return class LimitDomainImpl extends Base {
    async evaluate(req: Request, env: unknown): Promise<RateLimitOutcome> {
      const limiters = keys
        .map((k) => this[k])
        .filter((v): v is RateLimitInstance => isRateLimitInstance(v));
      const decisions = await Promise.all(
        limiters.map((l) => l.check(req, env)),
      );
      return buildOutcome(decisions);
    }
  };
}

function isRateLimitInstance(value: unknown): value is RateLimitInstance {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { check?: unknown }).check === "function"
  );
}
