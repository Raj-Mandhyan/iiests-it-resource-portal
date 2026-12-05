import { Router } from 'express';
import {
  getAdmins,
  createAdmin,
  deleteAdmin,
  getJuniors,
  deleteJunior,
} from '../controllers/admin.controller';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';
import { adminMutationLimiter } from '../middleware/rateLimit.middleware';
import { isValidCuid } from '../utils/validation.helper';
import { AppError } from '../middleware/error.middleware';

const router = Router();

// Apply requireAuth and requireAdmin to all admin-management routes
router.use(requireAuth as any);
router.use(requireAdmin as any);

// Validate CUID format for :id route params across all admin endpoints
router.param('id', (req, res, next, id) => {
  if (!isValidCuid(id)) {
    res.status(400);
    return next(new AppError('Invalid ID format', 400));
  }
  next();
});

router.get('/', getAdmins);
router.post('/', adminMutationLimiter, createAdmin);
router.delete('/:id', adminMutationLimiter, deleteAdmin);

// Juniors Management Routes
router.get('/juniors', getJuniors);
router.delete('/juniors/:id', adminMutationLimiter, deleteJunior);

export default router;
