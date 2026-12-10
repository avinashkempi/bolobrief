import { finding } from './review-contract.js';
import { reasonAboutReview } from './reasoning-review.js';

export const generalLimits = 'General review checks the supplied material for open questions and unclear details. It cannot verify external facts or provide specialist assurance.';

export async function reviewGeneral(context) {
  const { sources } = context;
  const checks = ['Goal and outcome', 'Ownership and next steps', 'Evidence and assumptions'];
  const result = await reasonAboutReview(context, generalLimits, checks);
  if (result) return { findings: result.findings, limits: generalLimits };
  const source = sources.find(({ kind }) => kind === 'input') || sources[0];
  return {
    limits: `${generalLimits} Offline review offers a checklist.`,
    findings: [finding('goal', 'unverified', checks[0],
      'The supplied material is available for a completeness check.',
      'Write the intended outcome and identify what evidence would show it is complete.',
      [{ sourceId: source.sourceId, quote: source.text.slice(0, 350).trim() }])],
  };
}
