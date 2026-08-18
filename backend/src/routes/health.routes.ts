import { Router, Request, Response } from 'express';
import { prisma } from '../config/db';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  let dbStatus = 'disconnected';

  try {
    // Basic cheap check to confirm database connection and availability
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch (error: any) {
    console.error('[Health Check] Database connectivity check failed:', error.message || error);
    dbStatus = 'error';
  }

  // If database is down/not configured yet, return 503 Service Unavailable, otherwise 200 OK
  const statusCode = dbStatus === 'connected' ? 200 : 503;

  res.status(statusCode).json({
    success: dbStatus === 'connected',
    message: 'API is running',
    database: dbStatus,
  });
});

export default router;
