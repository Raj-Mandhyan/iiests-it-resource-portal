import { Router } from 'express';
import { getProfile, updateProfile } from '../controllers/profile.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { adminMutationLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

// Secure profile routes - require authentication
router.use(requireAuth as any);

router
  .route('/')
  .get(getProfile)
  .put(adminMutationLimiter, updateProfile);

export default router;
