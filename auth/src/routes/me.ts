import { Descriptor } from "@ecosy/hoapp/descriptor";

export default Descriptor({
  url: "/me",
}).use(async (ctx) => {
  return {
    id: "123",
    name: "John Doe",
    email: "",
  };
});
