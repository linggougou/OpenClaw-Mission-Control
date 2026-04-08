import assert from "node:assert/strict";
import test from "node:test";
import { buildServer } from "../src/app/build-server.js";

test("buildServer registers core routes", async () => {
  const app = buildServer();
  await app.ready();
  const routes = app.printRoutes();

  assert.match(routes, /healthz/);
  assert.match(routes, /daily-digests/);
  assert.match(routes, /import \(POST\)/);
  assert.match(routes, /summary/);
  assert.match(routes, /operator \(GET, HEAD, PATCH\)/);
  assert.match(routes, /restart-strategy \(GET, HEAD, PATCH\)/);

  await app.close();
});
