import { z } from 'zod';
import { linkDecision } from './specialist-inputs.js';
import { finding } from './review-contract.js';

export const fictionalCase = {
  id: 'studio-lockup', version: 1, title: 'Fictional case · Studio lockup',
  accounts: [
    { sourceId: 'interview:mira:1', kind: 'interview', speaker: 'Mira Sen', reference: 'Fictional interview A',
      interviewedAt: '2026-11-13T10:00:00+05:30', eventTime: 'Around 8:00, day and AM/PM unspecified',
      text: 'I saw Dev leave the print studio around eight. I was packing the display boards.' },
    { sourceId: 'interview:dev:1', kind: 'interview', speaker: 'Dev Rao', reference: 'Fictional interview B',
      interviewedAt: '2026-11-13T14:30:00+05:30', eventTime: 'Just after 8:00, day and AM/PM unspecified',
      text: 'I called the studio just after eight to ask about the display boards.' },
  ],
};

export const interviewOutput = z.object({
  case: z.object({ id: z.string(), version: z.number().int(), title: z.string(), accounts: z.array(z.object({
    sourceId: z.string(), kind: z.literal('interview'), speaker: z.string(), reference: z.string(),
    interviewedAt: z.iso.datetime({ offset: true }), eventTime: z.string(), text: z.string(),
  })) }),
  link: z.object({ id: z.literal('departure-call'), decision: linkDecision, question: z.string(), excerpts: z.array(z.string()) }),
  history: z.array(z.object({ prior: linkDecision, decision: linkDecision, actor: z.string(), at: z.iso.datetime() })),
});

export function reviewInterview({ caseSnapshot, typedInputs, previousOutput }) {
  const question = 'Which day and event does each speaker mean, and do the two accounts describe the same sequence?';
  const history = [...(previousOutput?.history || [])];
  const prior = previousOutput?.link.decision || 'open';
  const decision = typedInputs?.decision || prior;
  if (typedInputs?.decision) history.push({ prior, decision, actor: typedInputs.actor || 'Reviewer', at: new Date().toISOString() });
  const evidence = caseSnapshot.accounts.map(({ sourceId, text }) => ({ sourceId, quote: text }));
  const output = interviewOutput.parse({ case: caseSnapshot,
    link: { id: 'departure-call', question, decision, excerpts: evidence.map(({ sourceId }) => sourceId) }, history });
  return {
    findings: decision === 'open' ? [finding('departure-call', 'ambiguous', 'Possible departure and call connection',
      'Fictional interviews A and B use approximate times without a shared day or confirmed sequence.', question, evidence)] : [],
    output,
    draft: [caseSnapshot.title, ...caseSnapshot.accounts.map(({ speaker, reference, interviewedAt, eventTime, text }) =>
      `${speaker} · ${reference}\nInterview: ${interviewedAt}\nClaimed event: ${eventTime}\n“${text}”`),
    `Reviewer decision: ${decision}`, question].join('\n\n'),
  };
}
