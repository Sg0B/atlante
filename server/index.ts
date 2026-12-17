import { buildApp } from "./app";
import { readConfig } from "./config";
import { openDatabase } from "./db";

const config = readConfig();
const db = openDatabase(config.DATABASE_PATH);
const app = await buildApp(db, config);

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });

await app.listen({ host: config.HOST, port: config.PORT });
