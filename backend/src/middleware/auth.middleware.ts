import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { AppError } from './error.middleware';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    gsuiteEmail: string;
    email: string;
    role: string;
    name?: string | null;
  };
}

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.cookies?.token;

    if (!token) {
      res.status(401);
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    // Verify JWT
    let decoded: any;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      res.status(401);
      return next(new AppError('Invalid or expired authentication session.', 401));
    }

    // Fetch user from DB
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        gsuiteEmail: true,
        role: true,
        name: true,
      },
    });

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
