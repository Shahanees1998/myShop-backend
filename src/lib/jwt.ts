import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
}

export interface ResetTokenPayload {
  sub: string;
  email: string;
  purpose: 'password-reset';
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_SECRET);
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }
  return { sub: payload.sub, email: payload.email };
}

export function signResetToken(payload: Omit<ResetTokenPayload, 'purpose'>): string {
  return jwt.sign({ ...payload, purpose: 'password-reset' }, env.JWT_SECRET, {
    expiresIn: '15m',
  });
}

export function verifyResetToken(token: string): ResetTokenPayload {
  const payload = jwt.verify(token, env.JWT_SECRET);
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    payload.purpose !== 'password-reset'
  ) {
    throw new Error('Invalid reset token');
  }
  return {
    sub: payload.sub,
    email: payload.email,
    purpose: 'password-reset',
  };
}
