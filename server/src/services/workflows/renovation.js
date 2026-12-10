import { reasonAboutReview } from './reasoning-review.js';
import { finding } from './review-contract.js';

const checks = [
  ['measurements', 'Measured areas and units', /\d\s*(?:m²|ft²|sq\.?\s*(?:ft|m)\b|square (?:feet|metres|meters)|[x×]\s*\d+\s*(?:m|ft|cm)\b)/i, 'What dimensions and units should the quote use for each area?'],
  ['materials', 'Materials and supply responsibility', /(?=.*\b(?:suppl\w*|provid\w*|buys?|purchases?)\b)(?=.*\b(?:material\w*|paint|tiles?|fixtures?|flooring|adhesive|grout)\b)/i, 'Which materials are specified and who supplies them?'],
  ['labour', 'Labour inclusions', /\b(?:labou?r|installation|preparation|demolition|disposal)\b.{0,50}\b(?:includ\w*|covered|exclud\w*|separate)\b|\b(?:includ\w*|exclud\w*)\b.{0,50}\b(?:labou?r|install\w*|prepar\w*|demolition|disposal)\b/i, 'Which labour tasks, preparation and cleanup does the quote cover?'],
  ['exclusions', 'Exclusions', /\b(?:exclu\w*|not included|separately priced)\b/i, 'What work is excluded or priced separately?'],
  ['extras', 'Responsibility for extra work', /(?=.*\b(?:extras?|additional work|variations?|hidden damage)\b)(?=.*\b(?:approv\w*|authoris\w*|authoriz\w*|pay\w*)\b)/i, 'Who approves and pays for extra work before it begins?'],
];

export async function reviewRenovation(context) {
  const { sources, answers } = context;
  const material = sources.filter(({ kind }) => kind === 'input' || kind === 'follow-up' || kind === 'quote');
  const checklistFindings = checks.flatMap(([id, item, pattern, question]) => {
    const evidence = material.flatMap(({ sourceId, text }) => text.split(/\n|(?<=[.!?])\s+/u)
      .filter((line) => pattern.test(line)).slice(0, 1).map((line) => ({ sourceId, quote: line.trim() })));
    if (Object.hasOwn(answers, id)) return [];
    const quote = material.some(({ kind }) => kind === 'quote');
    const coveredByQuote = evidence.some((entry) => material.find(({ sourceId }) => sourceId === entry.sourceId)?.kind === 'quote');
    if (evidence.length && (!quote || coveredByQuote)) return [];
    return [finding(id, evidence.length ? 'ambiguous' : 'missing', item, evidence.length
      ? 'Site notes cover this item. The quote has no matching detail in the supplied text.'
      : 'No clear detail matched this checklist item in the supplied notes or quote.', question, evidence)];
  });
  const model = await reasonAboutReview(context,
    'Review renovation site notes and optional quote for scope completeness and discrepancies. Use the named checklist items. Treat answers linked to a finding as user confirmations. Keep estimates and commitments as supplied. Return no findings when all five topics are covered and consistent.',
    checks.map(([, item]) => item));
  const findings = model?.findings.filter(({ checklist }) =>
    !checks.some(([id, item]) => item === checklist && Object.hasOwn(answers, id))) ?? checklistFindings;
  const confirmed = Object.entries(answers).map(([id, answer]) => `- ${checks.find(([key]) => key === id)?.[1] || context.previous?.findings?.find((entry) => entry.id === id)?.item || 'Confirmed detail'}: ${answer}`);
  return {
    findings,
    draft: ['Renovation scope draft', '', 'Site notes for review', material[0]?.text, '',
      ...(confirmed.length ? ['Confirmed details', ...confirmed, ''] : []),
      ...(findings.length ? ['Before quoting', ...findings.map(({ nextAction }) => `- ${nextAction}`)] : []),
    ].join('\n'),
  };
}
