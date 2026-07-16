import argon2 from 'argon2';
import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { HttpError } from '../lib/http-error.js';
import { signAccessToken, signResetToken, verifyResetToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { authWriteLimiter, otpVerifyLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  verifyOtpSchema,
} from '../schemas/auth.js';

export const authRouter = Router();

const publicUser = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const;

const OTP_TTL_MS = 10 * 60 * 1000;

function createOtp(): string {
  return String(randomInt(100_000, 1_000_000));
}

authRouter.post('/signup', authWriteLimiter, validate(signupSchema), async (req, res) => {
  const { name, email, password } = signupSchema.parse(req.body);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new HttpError(409, 'An account with this email already exists');

  const user = await prisma.user.create({
    data: { name, email, passwordHash: await argon2.hash(password) },
    select: publicUser,
  });
  const token = signAccessToken({ sub: user.id, email: user.email });
  res.status(201).json({ user, token });
});

authRouter.post('/login', authWriteLimiter, validate(loginSchema), async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await argon2.verify(user.passwordHash, password))) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const token = signAccessToken({ sub: user.id, email: user.email });
  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
  res.json({ user: safeUser, token });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: publicUser,
  });
  if (!user) throw new HttpError(401, 'User no longer exists');
  res.json({ user });
});

authRouter.post('/forgot-password', authWriteLimiter, validate(forgotPasswordSchema), async (req, res) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.json({
      message: 'If an account exists, an OTP was sent',
      email,
      expiresInSeconds: OTP_TTL_MS / 1000,
    });
    return;
  }

  const otp = createOtp();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetOtpHash: await argon2.hash(otp),
      resetOtpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      resetOtpAttempts: 0,
    },
  });

  // No email provider in this assessment — return OTP in non-production for review.
  res.json({
    message: 'OTP sent successfully',
    email,
    expiresInSeconds: OTP_TTL_MS / 1000,
    ...(env.NODE_ENV === 'production' ? {} : { debugOtp: otp }),
  });
});

authRouter.post('/verify-otp', otpVerifyLimiter, validate(verifyOtpSchema), async (req, res) => {
  const { email, otp } = verifyOtpSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.resetOtpHash || !user.resetOtpExpiresAt) {
    throw new HttpError(400, 'No active reset code. Request a new OTP.');
  }
  if ((user.resetOtpAttempts ?? 0) >= 5) {
    throw new HttpError(429, 'Too many incorrect attempts. Request a new code.');
  }
  if (user.resetOtpExpiresAt.getTime() < Date.now()) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetOtpHash: null,
        resetOtpExpiresAt: null,
        resetOtpAttempts: 0,
      },
    });
    throw new HttpError(400, 'OTP has expired. Request a new code.');
  }
  if (!(await argon2.verify(user.resetOtpHash, otp))) {
    await prisma.user.update({
      where: { id: user.id },
      data: { resetOtpAttempts: { increment: 1 } },
    });
    throw new HttpError(400, 'Invalid OTP. Please try again.');
  }

  // Consume OTP so it cannot be reused.
  await prisma.user.update({
    where: { id: user.id },
    data: { resetOtpHash: null, resetOtpExpiresAt: null, resetOtpAttempts: 0 },
  });

  const resetToken = signResetToken({ sub: user.id, email: user.email });
  res.json({
    message: 'OTP verified',
    resetToken,
    email: user.email,
  });
});

authRouter.post('/reset-password', validate(resetPasswordSchema), async (req, res) => {
  const { resetToken, password } = resetPasswordSchema.parse(req.body);

  let payload;
  try {
    payload = verifyResetToken(resetToken);
  } catch {
    throw new HttpError(401, 'Reset session expired. Start again from forgot password.');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || user.email !== payload.email) {
    throw new HttpError(401, 'Reset session is no longer valid');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await argon2.hash(password),
      resetOtpHash: null,
      resetOtpExpiresAt: null,
      resetOtpAttempts: 0,
    },
  });

  res.json({ message: 'Password updated successfully' });
});
