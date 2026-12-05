export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return;

  const status = error.status ?? 500;
  const code = error.code ?? "INTERNAL_SERVER_ERROR";
  const message = status < 500 ? error.message : "An unexpected server error occurred.";
  if (status >= 500) console.error(error);
  res.status(status).json({ error: { code, message }, requestId: req.id });
}
