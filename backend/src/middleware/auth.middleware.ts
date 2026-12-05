import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from './error.middleware';
import {
  SessionTokenPayload,
  checkTokenRevocation,
  getAuthenticatedUser,
} from '../services/session.service';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    gsuiteEmail: string;
    email: string;
    role: string;
    name?: string | null;
  };
  tokenPayload?: SessionTokenPayload;
}

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.cookies?.token;

    if (!token || typeof token !== 'string') {
      res.status(401);
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    // 1. Always verify JWT signature and expiration
    let decoded: SessionTokenPayload;
    try {
      decoded = jwt.verify(token, secret) as SessionTokenPayload;
    } catch {
      res.status(401);
      return next(new AppError('Invalid or expired authentication session.', 401));
    }

    if (!decoded || !decoded.id) {
      res.status(401);
      return next(new AppError('Invalid authentication session.', 401));
    }

    // 2. Check JWT revocation (jti & user-wide revoked_before)
    const revocation = await checkTokenRevocation(decoded);
    if (revocation.status === 'revoked') {
      res.status(401);
      return next(new AppError('Session has been revoked. Please log in again.', 401));
    }
    if (revocation.status === 'unverifiable') {
      res.status(503);
      return next(
        new AppError(
          'Authentication service temporarily unavailable. Please try again shortly.',
          503
        )
      );
    }

    // 3. Retrieve minimal user authorization info (short-lived Redis cache -> Prisma fallback)
    const user = await getAuthenticatedUser(decoded.id);

    if (!user) {
      res.status(401);
      return next(new AppError('User not found. Please log in again.', 401));
    }

    req.user = {
      id: user.id,
      gsuiteEmail: user.gsuiteEmail,
      email: user.gsuiteEmail,
      role: user.role,
      name: user.name,
    };
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403);
    return next(new AppError('Access forbidden. Administrative privileges required.', 403));
  }
  next();
};
