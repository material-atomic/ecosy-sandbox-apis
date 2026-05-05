import { Router } from "@ecosy/hoapp/router";
import type { MiddlewareHandler } from "hono";
import { IpRateLimit } from "./middleware/rate-limit";
import authRouter from "./routes";

const limiter = new IpRateLimit();

const rateLimitMiddleware: MiddlewareHandler = (c, next) =>
  limiter.intercept(c, next) as Promise<Response | void>;

const app = Router.create({
  base: "/v1",
  useFactory: [{ path: "*", use: rateLimitMiddleware }],
});

Router.add(app, authRouter);

export default app;
