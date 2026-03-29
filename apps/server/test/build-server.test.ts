import assert from "node:assert/strict";
import test from "node:test";
import { buildServer } from "../src/app/build-server.js";

test("buildServer registers core routes", async () => {
  const app = buildServer();
  await app.ready();
  const routes = app.printRoutes();

  assert.match(routes, /healthz/);
  assert.match(routes, /summary/);

  await app.close();
});
