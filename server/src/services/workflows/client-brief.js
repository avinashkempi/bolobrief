import { buildExtractionPrompt } from '../../prompts/extraction.js';
import { buildClarificationPrompt } from '../../prompts/clarification.js';
import { buildComparisonPrompt } from '../../prompts/comparison.js';
import { ExtractionSchema, ClarificationSchema, ComparisonSchema } from '../../schemas/aiSchemas.js';
import { callLLMWithRetry, demo, shouldUseDemoForLLM, simulateAiDelay } from '../ai-orchestrator.js';
import { finding } from './review-contract.js';

export const briefChecklist = {
  deliverables: 'Deliverables and acceptance criteria',
  responsibilities: 'Responsibilities and approvals',
  dependencies: 'Dependencies and required inputs',
};

export function buildBriefFindings(result, userMessages) {
  const findings = (result.review_checks || []).map(({ item, question, source_quote }) => ({
    item: briefChecklist[item],
    question,
    source_quote: source_quote && userMessages.some((message) => message.includes(source_quote)) ? source_quote : null,
  }));
  if (findings.length || result.ready_for_scope) return findings;

  return (result.missing_info || result.topics_remaining || []).map((topic) => ({
    item: 'Project brief checklist',
    question: topic,
    source_quote: null,
  }));
}

export async function analyzeBrief({ text, language, history = [], requirements = [], scope, useDemo, delay = 0 }) {
  if (useDemo && delay) await simulateAiDelay(delay);
  const followUp = history.length > 0;
  const conversation = [...history, { role: 'user', content: text }];
  if (useDemo) {
    const parsed = scope ? demo.getDemoComparison(text, scope)
      : followUp ? demo.getDemoFollowUp(conversation) : demo.getDemoExtraction(text);
    return { success: true, parsed };
  }
  if (scope) return callLLMWithRetry(buildComparisonPrompt(text, scope), { zodSchema: ComparisonSchema });
  return followUp
    ? callLLMWithRetry(buildClarificationPrompt(conversation, requirements, language), { zodSchema: ClarificationSchema })
    : callLLMWithRetry(buildExtractionPrompt(text, language), { zodSchema: ExtractionSchema });
}

export async function reviewClientBrief({ input, language, references, sources, answers, previous, followUps }) {
  const scope = references.find(({ type }) => type === 'approved-scope');
  const scopeText = scope ? { supplied_approved_scope: scope.text } : null;
  const extras = sources.filter(({ kind }) => kind !== 'input' && kind !== 'follow-up' && kind !== 'approved-scope');
  const history = [{ role: 'user', content: input }];
  if (previous?.details?.question) history.push({ role: 'assistant', content: previous.details.question });
  const statements = [...extras, ...followUps].map(({ text }) => text);
  const text = scope || !followUps.length ? [input, ...statements].join('\n\n') : statements.join('\n\n');
  const useDemo = await shouldUseDemoForLLM();
  const response = await analyzeBrief({
    text, language, scope: scopeText, useDemo,
    history: !scope && followUps.length ? history : [],
    requirements: previous?.details?.requirements,
  });
  if (!response.success) throw Object.assign(new Error('Project brief analysis failed. Retry the review.'), { status: 502, code: 'LLM_ERROR' });

  const result = response.parsed;
  if (scope) {
    const findings = (result.classifications || []).slice(0, 30).flatMap((check, index) => {
      if (check.classification === 'already_included') return [];
      const excerpt = check.original_scope_reference;
      const evidence = excerpt && scope.text.includes(excerpt) ? [{ sourceId: scope.sourceId, quote: excerpt }] : [];
      return [finding(`change-${index}`, 'unverified', check.aspect,
        `Proposed scope classification: ${check.classification.replaceAll('_', ' ')}.`,
        check.confirm || 'Verify the proposed change against the approved scope.', evidence, 'Approved scope comparison')];
    });
    return { findings, demo: useDemo, details: { comparison: result }, draft: result.overall_assessment || null };
  }

  const findings = buildBriefFindings(result, sources.map(({ text }) => text)).slice(0, 30).map((check, index) => {
    const source = check.source_quote && sources.find(({ text }) => text.includes(check.source_quote));
    return finding(`brief-${index}`, source ? 'ambiguous' : 'missing', check.item,
      'The project brief review identified an open detail to confirm.', check.question,
      source ? [{ sourceId: source.sourceId, quote: check.source_quote }] : []);
  });
  const requirements = [
    ...(previous?.details?.requirements || []),
    ...(result.features || []).map(({ name, description }) => ({ category: 'feature', description: `${name}: ${description}` })),
    ...(result.new_requirements || []),
  ];
  const question = result.follow_up_question || result.question;
  const statedRequirements = [...new Set([
    ...(previous?.details?.statedRequirements || []),
    ...(result.features || []).map(({ source_quote }) => source_quote),
    ...(result.new_requirements || []).map(({ source_quote }) => source_quote),
  ].filter((quote) => quote && sources.some(({ text }) => text.includes(quote))))].slice(0, 30);
  return {
    findings, demo: useDemo, details: { question, requirements, statedRequirements, analysis: result },
    draft: ['Project scope draft', '',
      ...(statedRequirements.length ? ['Requirements stated in the brief', ...statedRequirements.map((quote) => `- ${quote}`), ''] : []),
      'Brief supplied for review', input,
      ...(Object.values(answers).length ? ['', 'User confirmations', ...Object.values(answers).map((answer) => `- ${answer}`)] : []),
      ...(findings.length ? ['', 'Open questions', ...findings.map(({ nextAction }) => `- ${nextAction}`)] : []),
    ].join('\n'),
  };
}
