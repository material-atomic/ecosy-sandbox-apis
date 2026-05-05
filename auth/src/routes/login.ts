import { Descriptor } from "@ecosy/hoapp/descriptor";

export default Descriptor({
  url: "/login",
}).use(async (ctx) => {
  return {
    accessToken: "mytoken",
    refreshToken: "myRefreshToken",
    user: {},
  }
});
