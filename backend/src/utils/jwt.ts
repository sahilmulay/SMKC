import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../config';

export interface JwtUserPayload {
  userId: string;
  username: string;
  roles: string[];
  employeeId?: string;
  wardId?: string;
  sessionId?: string;
}

export function generateAccessToken(payload: JwtUserPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiry as any,
  });
}

export function generateRefreshToken(userId: string): { token: string; hash: string } {
  // Cryptographically random refresh token
  const token = crypto.randomBytes(40).toString('hex');
  const hash = hashToken(token);
  return { token, hash };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyAccessToken(token: string): JwtUserPayload {
  return jwt.verify(token, config.jwt.accessSecret) as JwtUserPayload;
}
