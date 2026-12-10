import { finding } from './review-contract.js';
import { reasonAboutReview } from './reasoning-review.js';

const checklist = ['Lesson objective', 'Observation evidence', 'Possible misconception', 'Evidence to collect'];

export async function reviewLesson(context) {
  const { references, followUps, sources } = context;
  const objective = references.find(({ type }) => type === 'objective');
  const observations = [
    ...references.filter(({ type }) => type === 'observations'),
    ...followUps,
  ];
  const needed = [];
  if (!objective) needed.push('A specific lesson objective.');
  if (!observations.length) needed.push('Anonymised observations or work samples that show what learners did or said.');
  if (needed.length) return { needed };

  const result = await reasonAboutReview(context,
    'Compare anonymised observations with the lesson objective. Keep explanations tentative. Include an objective-specific reteaching activity and a question that distinguishes a misconception from a slip or unclear instructions. Cite the observed work for each proposed misconception. Return no gap findings if evidence supports the objective.', checklist);
  const excerpt = observations[0];
  const fallback = {
    findings: [finding('understanding', 'unverified', 'Understanding across examples',
      'Use the supplied observation as a starting point. Check whether the response recurs on a comparable task.',
      'Ask learners to explain their reasoning on a new example aligned to the objective.',
      [{ sourceId: excerpt.sourceId, quote: excerpt.text.slice(0, 500).trim() }], 'Evidence to collect')],
    activity: 'Model one example of the objective aloud. Contrast it with a near-miss, then have learners explain the difference and try a fresh example.',
    followUpQuestion: 'What would you do on this new example, and how does your reasoning show the lesson objective?',
  };
  const { findings, activity = fallback.activity, followUpQuestion = fallback.followUpQuestion } = result || fallback;
  return { findings, ...(result ? {} : { limits: 'Offline lesson review offers a check for understanding based on the supplied observation.' }), details: { activity, followUpQuestion, objective: sources.find((source) => source.sourceId === objective.sourceId).text } };
}
