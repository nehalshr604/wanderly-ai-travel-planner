import { Router } from 'express';
import {
  listEntries,
  getEntry,
  createEntry,
  updateEntry,
  deleteEntry,
} from '../controllers/journalController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// Every journal route needs a logged-in user
router.use(protect);

router.route('/').get(listEntries).post(createEntry);
router.route('/:id').get(getEntry).put(updateEntry).delete(deleteEntry);

export default router;