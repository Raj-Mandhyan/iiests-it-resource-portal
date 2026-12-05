import { Router } from 'express';
import {
  getSubjects,
  getSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
} from '../controllers/subject.controller';
import { getResourcesBySubjectId } from '../controllers/resource.controller';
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

// Subject CRUD Routes
router
  .route('/')
  .get(publicReadLimiter, searchLimiter, getSubjects)
  .post(requireAuth as any, requireAdmin as any, adminMutationLimiter, createSubject);

router
  .route('/:id')
  .get(publicReadLimiter, getSubjectById)
  .put(requireAuth as any, requireAdmin as any, adminMutationLimiter, updateSubject)
  .delete(requireAuth as any, requireAdmin as any, adminMutationLimiter, deleteSubject);

// Subject-specific resources (paginated & cached)
router.get('/:id/resources', publicReadLimiter, getResourcesBySubjectId);

export default router;
