import app from "./app.js";
import { connectDBWithRetry } from "./config/db.js";
import { env } from "./config/env.js";

app.listen(env.PORT, () => {
  console.info(`KakshaAI server listening on http://localhost:${env.PORT}`);
});

void connectDBWithRetry().catch((error) => {
  if (env.NODE_ENV === "production") {
    process.exit(1);
  }
  console.warn(
    `KakshaAI continues in degraded mode (MongoDB unavailable): ${error.message}`,
  );
});
