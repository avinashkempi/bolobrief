import { Router } from 'express';
import { fictionalCase } from '../services/workflows/interview.js';
import { findMissing, listMissingReviews, readMissingReview, workflowContracts } from '../services/workflows/find-missing.js';

const router = Router();

router.get('/fictional-case', (_req, res) => res.json({ case: fictionalCase }));

router.get('/workflows', (_req, res) => res.json({ workflows: workflowContracts().filter(({ id }) => id === 'general') }));
router.get('/reviews', (_req, res) => res.json({ reviews: listMissingReviews() }));
router.get('/reviews/:id', (req, res) => {
  const review = readMissingReview(req.params.id);
  const workflow = review.workflowId && workflowContracts().find(({ id }) => id === review.workflowId);
  res.json({ review, ...(workflow ? { workflow } : {}) });
});
router.post('/', async (req, res, next) => {
  const started = performance.now();
  let event;
  try {
    const review = await findMissing(req.body);
    event = { workflow: review.workflowId, provider: review.execution?.provider || review.route?.execution?.provider,
      model: review.execution?.model || review.route?.execution?.model, outcome: review.outcome };
    res.json({ review });
  } catch (error) {
    event = { failure: error.code || 'REVIEW_ERROR' };
    next(error);
  } finally {
    if (process.env.NODE_ENV === 'production') {
      console.info(JSON.stringify({ event: 'spot-the-gap.review', ...event, durationMs: Math.round(performance.now() - started) }));
    }
  }
});

export default router;
