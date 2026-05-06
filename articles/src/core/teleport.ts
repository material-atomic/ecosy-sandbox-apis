import { Teleportability, createInject } from "@ecosy/classable";

export const AppTeleport = Teleportability({
  key: Symbol.for("ecosy:cloudflare:app"),
  injects: {},
});

export const Inject = createInject(() => AppTeleport);
