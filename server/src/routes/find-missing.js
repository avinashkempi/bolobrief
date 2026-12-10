import { Router } from 'express';
import { findMissing, listMissingReviews, readMissingReview, workflowContracts } from '../services/workflows/find-missing.js';

const router = Router();

router.get('/workflows', (_req, res) => res.json({ workflows: workflowContracts() }));
router.get('/reviews', (_req, res) => res.json({ reviews: listMissingReviews() }));
router.get('/reviews/:id', (req, res) => res.json({ review: readMissingReview(req.params.id) }));
router.post('/', async (req, res, next) => {
  try {
    res.json({ review: await findMissing(req.body) });
  } catch (error) {
    next(error);
  }
});

export default router;
