/**
 * Global error-handling middleware for Express.
 */
export function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const message = status === 500 ? 'Internal server error' : err.message || 'Something went wrong';

  if (status >= 500) {
    console.error('[ERROR]', err);
  }

  res.status(status).json({
    error: {
      message,
      code: err.code || 'INTERNAL_ERROR',
      ...(process.env.NODE_ENV === 'development' && status === 500 ? { details: err.message } : {}),
    },
  });
}
