import { env } from "../config/env.js";

export function notFoundHandler(_req, res, _next) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(error, _req, res, _next) {
  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  const response = {
    message:
      env.NODE_ENV === "production" && statusCode >= 500
        ? "Internal server error"
        : error.message || "Internal server error",
  };

  if (env.NODE_ENV !== "production" && error.stack) {
    response.stack = error.stack;
  }

  res.status(statusCode).json(response);
}
