import { finding } from './review-contract.js';
import { reasonAboutReview } from './reasoning-review.js';

export const generalLimits = 'General review checks the supplied material for open questions and unclear details. It cannot verify external facts or provide specialist assurance.';

export async function reviewGeneral(context) {
  const { sources, references, answers } = context;
  const checks = ['Goal and outcome', 'Ownership and next steps', 'Evidence and assumptions'];
  const source = sources.find(({ kind }) => kind === 'input') || sources.find(({ kind }) => kind !== 'standard');
  if (!source) return { needed: ['Describe the situation or paste the account you want reviewed.'] };
  const result = await reasonAboutReview(context, generalLimits, checks);
  const standard = references.find(({ type }) => type === 'standard')?.text || answers.goal || null;
  const output = { clear: [source.text.slice(0, 1000)], standard, nextQuestion: standard
    ? 'Which parts of the supplied account can be checked against this standard, and what evidence is still needed?'
    : 'What outcome are you trying to reach, or what standard should this be checked against?' };
  if (result) return { findings: result.findings, output, execution: result.execution, limits: generalLimits };
  return {
    output,
    limits: `${generalLimits} Offline review offers a checklist.`,
    findings: [finding('goal', 'unverified', checks[0],
      'The supplied material is available for a completeness check.',
      output.nextQuestion,
      [{ sourceId: source.sourceId, quote: source.text.slice(0, 350).trim() }])],
  };
}
