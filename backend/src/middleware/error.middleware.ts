import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  // Log error details
  console.error(`[Error] ${req.method} ${req.path} - Status: ${statusCode} - Message: ${message}`);
  if (process.env.NODE_ENV !== 'production' && err.stack) {
    console.error(err.stack);
  }

  // Handle Prisma client error for unique constraint violation
  if (err.code === 'P2002') {
    res.status(400).json({
      success: false,
      message: 'A record with this unique field already exists.',
    });
    return;
  }

  // Handle Prisma client error for record not found
  if (err.code === 'P2025') {
    res.status(404).json({
      success: false,
      message: 'The requested record was not found.',
    });
    return;
  }

  // Handle database connection or pool errors gracefully
  if (err.code === 'P2003') {
    res.status(400).json({
      success: false,
      message: 'Foreign key constraint failed.',
    });
    return;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
};
