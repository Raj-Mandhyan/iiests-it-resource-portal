import { Router } from 'express';
import {
  getResources,
  getResourceById,
  createResource,
  updateResource,
  deleteResource,
  getResourceStats,
} from '../controllers/resource.controller';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';
import {
  publicReadLimiter,
  searchLimiter,
  adminMutationLimiter,
} from '../middleware/rateLimit.middleware';
import { isValidCuid } from '../utils/validation.helper';
import { AppError } from '../middleware/error.middleware';

const router = Router();

// Validate CUID format for ID parameter
router.param('id', (req, res, next, id) => {
  if (!isValidCuid(id)) {
    res.status(400);
    return next(new AppError('Invalid ID format', 400));
  }
  next();
});

// Resource CRUD Routes
router
  .route('/')
  .get(publicReadLimiter, searchLimiter, getResources)
  .post(requireAuth as any, requireAdmin as any, adminMutationLimiter, createResource);

// Strictly protected admin statistics endpoint (auth checked BEFORE cache lookup)
router.get('/stats', requireAuth as any, requireAdmin as any, getResourceStats);

router
  .route('/:id')
  .get(publicReadLimiter, getResourceById)
  .put(requireAuth as any, requireAdmin as any, adminMutationLimiter, updateResource)
  .delete(requireAuth as any, requireAdmin as any, adminMutationLimiter, deleteResource);

export default router;
