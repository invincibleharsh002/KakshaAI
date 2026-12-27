import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDB() {
  try {
    await mongoose.connect(env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      heartbeatFrequencyMS: 10000,
    });
    console.info("MongoDB connected successfully.");
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }
}

export async function connectDBWithRetry({
  intervalMs = 30000,
  maxAttempts = 0,
} = {}) {
  let attempt = 0;

  while (maxAttempts === 0 || attempt < maxAttempts) {
    attempt += 1;
    try {
      await connectDB();
      return true;
    } catch (error) {
      if (maxAttempts > 0 && attempt >= maxAttempts) {
        throw error;
      }
      console.warn(
        `MongoDB retry ${attempt} failed. Retrying in ${intervalMs / 1000}s...`,
      );
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }

  return false;
}

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB connection disconnected.");
});

mongoose.connection.on("reconnected", () => {
  console.info("MongoDB connection re-established.");
});
