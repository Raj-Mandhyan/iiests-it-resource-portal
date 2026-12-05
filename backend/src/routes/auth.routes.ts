import { Router } from 'express';
import { login, logout, getMe, register, changePassword } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth.middleware';
import {
  loginLimiter,
  registerLimiter,
  changePasswordLimiter,
} from '../middleware/rateLimit.middleware';

const router = Router();

router.post('/login', loginLimiter, login);
router.post('/register', registerLimiter, register);
router.post('/logout', logout);
router.get('/me', requireAuth as any, getMe);
router.post('/change-password', requireAuth as any, changePasswordLimiter, changePassword);

export default router;
