import { Request, Response, NextFunction } from 'express';
import { ENV } from '../config/env.js';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  // Always log internal error for debugging
  console.error(`[ERROR] ${new Date().toISOString()} ${req.method} ${req.url}:`, err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = typeof err.statusCode === 'number' ? err.statusCode : 500;
  
  // Safe user-facing message
  let message = 'An unexpected internal error occurred. Please try again later.';
  
  if (err.isOperational && err.message) {
    message = err.message;
  } else if (!ENV.IS_PRODUCTION && err.message) {
    // In dev mode, provide descriptive message without leaking full internals
    message = err.message;
  }

  res.status(statusCode).json({
    error: message
  });
};
