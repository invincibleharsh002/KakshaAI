import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";

try {
  await connectDB();
} catch (error) {
  if (env.NODE_ENV === "production") {
    process.exit(1);
  }
  console.warn(
    `Starting KakshaAI server in degraded mode (MongoDB unavailable): ${error.message}`,
  );
}

app.listen(env.PORT, () => {
  console.info(`KakshaAI server listening on http://localhost:${env.PORT}`);
});
