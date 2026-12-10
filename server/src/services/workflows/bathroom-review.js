import { checkBathroom, buildBathroomDraft } from './bathroom.js';
import { finding } from './review-contract.js';

export function reviewBathroom({ input, sources, references, answers }) {
  const quote = references.find(({ type }) => type === 'quote');
  const notes = sources.find(({ kind }) => kind === 'input' || kind === 'follow-up');
  const legacy = checkBathroom({ notes: input, quote: quote?.text || '' });
  const findings = legacy.filter(({ id }) => !Object.hasOwn(answers, id)).map((check) => {
    const status = { missing: 'missing', confirm: 'unverified', compare: 'ambiguous' }[check.status];
    const evidence = check.evidence.map(({ source, quote: excerpt }) => ({
      sourceId: source === 'Site notes' ? notes.sourceId : quote.sourceId, quote: excerpt,
    }));
    return finding(check.id, status, check.item,
      check.status === 'missing' ? 'The bathroom checklist found no matching detail in the material supplied.'
        : check.status === 'compare' ? 'The notes and quote differ in wording or coverage for this item.'
          : 'The material mentions this item. Confirm what was agreed.',
      check.question, evidence);
  });
  return { findings, details: { checklist: legacy }, draft: buildBathroomDraft(legacy, answers) };
}
