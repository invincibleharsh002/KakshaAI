import mongoose from "mongoose";

/**
 * Guard middleware returning 503 immediately when MongoDB is disconnected,
 * preventing Mongoose command buffering timeouts on API requests.
 */
export function requireDb(_req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message:
        "Database is disconnected. Check MONGO_URI or MongoDB Atlas IP whitelist.",
    });
  }
  return next();
}
