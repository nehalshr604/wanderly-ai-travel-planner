import { Router } from 'express';
import {
  register,
  login,
  googleLogin,
  me,
  updateProfile,
  changePassword,
  deleteAccount,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);

// Everything below needs a logged-in user
router.get('/me', protect, me);
router.patch('/me', protect, updateProfile);
router.delete('/me', protect, deleteAccount);
router.put('/password', protect, changePassword);

export default router;