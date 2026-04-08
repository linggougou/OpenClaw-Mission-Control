import { pathToFileURL } from "node:url";
export { buildServer } from "./app/build-server.js";
import { buildServer } from "./app/build-server.js";

async function start() {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 4311);
  const host = process.env.HOST ?? "127.0.0.1";

  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;

if (entryHref && import.meta.url === entryHref) {
  void start();
}
