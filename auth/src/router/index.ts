import { Router } from "@ecosy/hoapp/router";
import type { AuthEnv } from "../env";
import login from "./login";
import me from "./me";

const authRouter = new Router<string, AuthEnv>();

authRouter.post(login);
authRouter.get(me);

export default authRouter;
