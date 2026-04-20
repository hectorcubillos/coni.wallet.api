"use strict";

function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  const isDev = process.env.NODE_ENV !== "production";

  console.error(`[${new Date().toISOString()}] ${status} ${req.method} ${req.path} — ${err.message}`);

  res.status(status).json({
    error: err.message || "Internal server error",
    code: err.code || undefined,
    ...(isDev && err.stack ? { stack: err.stack } : {}),
  });
}

module.exports = errorHandler;
