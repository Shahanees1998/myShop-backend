import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const testLimit = 10_000;

export const authWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? testLimit : 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Please try again later.' } },
});

export const otpVerifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? testLimit : 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message: 'Too many verification attempts. Request a new code.' } },
});
