import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (env.JWT_SECRET) {
    if (!token) {
      return res.status(401).json({ message: "Authentication required." });
    }
    try {
      req.user = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
      return next();
    } catch {
      return res.status(401).json({ message: "Invalid or expired authentication token." });
    }
  }

  if (env.NODE_ENV === "production") {
    return res.status(503).json({
      message: "JWT_SECRET is not configured. Configure authentication before production use.",
    });
  }

  req.user = { id: "dev-user", role: "teacher", name: "Development Teacher" };
  return next();
}
