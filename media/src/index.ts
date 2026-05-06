import { Router } from "@ecosy/hoapp/router";
import routes from "./routes";

const app = Router.create("/v1");

Router.add(app, routes);

export default app;
