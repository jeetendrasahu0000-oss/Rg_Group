const { env } = require("../config/env");

const notFoundHandler = (req, res, _next) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

const errorHandler = (err, _req, res, _next) => {
  const statusCode = err.statusCode || err.status || 500;
  const message =
    err.isOperational || !env.isProd
      ? err.message || "Internal Server Error"
      : "Internal Server Error";

  if (statusCode >= 500) {
    console.error("[ServerError]", err.stack || err.message);
  }

  const payload = {
    success: false,
    message,
  };

  if (err.errors) {
    payload.errors = err.errors;
  }

  if (!env.isProd && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
};

module.exports = { notFoundHandler, errorHandler };
