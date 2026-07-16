import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Route ${req.method} ${req.path} not found`));
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  void _next;
  let status = 500;
  let message = 'Internal server error';
  let details: unknown;

  if (error instanceof HttpError) {
    status = error.status;
    message = error.message;
    details = error.details;
  } else if (error instanceof SyntaxError && 'body' in error) {
    status = 400;
    message = 'Invalid JSON body';
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      status = 409;
      message = 'Resource already exists';
    } else if (error.code === 'P2025') {
      status = 404;
      message = 'Resource not found';
    }
  }

  if (status >= 500) req.log?.error({ err: error }, 'Request failed');
  res.status(status).json({
    error: { message, ...(details === undefined ? {} : { details }) },
  });
};
