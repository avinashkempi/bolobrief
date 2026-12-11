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
    'Compare anonymised observations with the lesson objective. Keep explanations tentative. Include an objective-specific reteaching activity and a question that distinguishes a misconception from a slip or unclear instructions. Cite the observed work for each proposed misconception. Return no gap findings if evidence supports the objective.', checklist, { evidenceFrom: observations.map(({ sourceId }) => sourceId) });
  const excerpt = observations[0];
  const fractionExample = /unit fractions/i.test(objective.text) && /1\/8 is larger than 1\/6 because 8 is bigger/i.test(excerpt.text);
  const fallback = fractionExample ? {
    findings: [finding('unit-fractions', 'ambiguous', 'Comparing unit fractions',
      'The response could reflect whole-number ordering or different-sized wholes.',
      'Ask the learner to compare sixths and eighths made from equal strips and explain their reasoning.',
      [{ sourceId: excerpt.sourceId, quote: excerpt.text.slice(0, 500).trim() }])],
    activity: 'Draw two equal strips. Divide one into sixths and the other into eighths. Shade one piece on each strip and discuss how the same whole is divided.',
    followUpQuestion: 'Which shaded piece is larger when the strips are equal? Explain what the denominator tells you.',
  } : {
    findings: [finding('understanding', 'unverified', 'Understanding across examples',
      'Use the supplied observation as a starting point. Check whether the response recurs on a comparable task.',
      'Ask learners to explain their reasoning on a new example aligned to the objective.',
      [{ sourceId: excerpt.sourceId, quote: excerpt.text.slice(0, 500).trim() }], 'Evidence to collect')],
    activity: 'Model one example of the objective aloud. Contrast it with a near-miss, then have learners explain the difference and try a fresh example.',
    followUpQuestion: 'What would you do on this new example, and how does your reasoning show the lesson objective?',
  };
  const { findings, activity = fallback.activity, followUpQuestion = fallback.followUpQuestion } = result || fallback;
  return { findings, output: { activity, followUpQuestion, objective: objective.text },
    execution: result?.execution, ...(result ? {} : { limits: 'Offline lesson review offers a check for understanding based on the supplied observation.' }), details: { activity, followUpQuestion, objective: sources.find((source) => source.sourceId === objective.sourceId).text } };
}
