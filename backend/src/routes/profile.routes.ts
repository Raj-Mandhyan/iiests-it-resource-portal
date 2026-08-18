import { Router } from 'express';
import { getProfile, updateProfile } from '../controllers/profile.controller';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// Secure profile routes - require junior authentication
router.use(requireAuth as any);

router.route('/')
  .get(getProfile)
  .put(updateProfile);

export default router;
