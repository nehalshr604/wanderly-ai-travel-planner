import { Router } from 'express';
import { createTrip, listTrips, getTrip, updateTrip, deleteTrip } from '../controllers/tripController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// Every trip route needs a logged-in user
router.use(protect);

router.route('/').get(listTrips).post(createTrip);
router.route('/:id').get(getTrip).put(updateTrip).delete(deleteTrip);

export default router;