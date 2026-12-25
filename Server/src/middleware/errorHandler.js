import { env } from "../config/env.js";

export function notFoundHandler(_req, res, _next) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(error, _req, res, _next) {
  let statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  let message = error.message || "Internal server error";

  if (error.name === "MulterError") {
    statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds the maximum allowed size."
        : error.message;
  } else if (error.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for ${error.path || "parameter"}.`;
  } else if (error.name === "ValidationError") {
    statusCode = 400;
  }

  const response = {
    message:
      env.NODE_ENV === "production" && statusCode >= 500
        ? "Internal server error"
        : message,
  };

  if (env.NODE_ENV !== "production" && error.stack) {
    response.stack = error.stack;
  }

  res.status(statusCode).json(response);
}
