import { Router } from "@ecosy/hoapp/router";
import login from "./login";
import me from "./me";

const authRouter = new Router();

authRouter.post(login);
authRouter.get(me);

export default authRouter;
