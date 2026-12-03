import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";

try {
  await connectDB();
  app.listen(env.PORT, () => {
    console.info(`KakshaAI server listening on http://localhost:${env.PORT}`);
  });
} catch {
  process.exit(1);
}
