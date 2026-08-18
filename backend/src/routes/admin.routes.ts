import { Router } from 'express';
import { getAdmins, createAdmin, deleteAdmin, getJuniors, deleteJunior } from '../controllers/admin.controller';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';

const router = Router();

// Apply requireAuth and requireAdmin to all admin-management routes
router.use(requireAuth as any);
router.use(requireAdmin as any);

router.get('/', getAdmins);
router.post('/', createAdmin);
router.delete('/:id', deleteAdmin);

// Juniors Management Routes
router.get('/juniors', getJuniors);
router.delete('/juniors/:id', deleteJunior);

export default router;
