import { z } from 'zod';

const text = (max) => z.string().trim().min(1).max(max);
export const referenceTypes = ['quote', 'approved-scope', 'order', 'received', 'objective', 'observations', 'other'];
export const referenceSchema = z.object({ id: text(80), type: z.enum(referenceTypes), text: text(16000) });
export const reviewInput = z.object({
  input: z.string().trim().max(16000).optional(),
  selectedUseCaseId: z.string().trim().max(80).optional(),
  references: z.array(referenceSchema).max(12).optional(),
  language: text(40).optional(),
  originalTranscript: text(16000).optional(),
  demo: z.boolean().optional(),
  confirmed: z.boolean().optional(),
  followUpTo: text(80).optional(),
  reviewId: z.uuid().optional(),
  revision: z.number().int().positive().optional(),
  requestId: z.uuid().optional(),
  draft: z.string().max(32000).optional(),
}).refine(({ references = [] }) => new Set(references.map(({ id }) => id)).size === references.length, {
  message: 'Reference IDs must be unique.',
});

const excerpt = z.object({ sourceId: text(100), quote: text(16000) });
export const findingSchema = z.object({
  id: text(80),
  status: z.enum(['missing', 'ambiguous', 'conflicting', 'unverified']),
  item: text(240),
  checked: text(1200),
  nextAction: text(1200),
  evidence: z.array(excerpt).max(30),
  checklist: text(240).optional(),
}).refine(({ evidence, checklist }) => evidence.length > 0 || Boolean(checklist));
export const modelReviewSchema = z.object({
  findings: z.array(findingSchema).max(30),
  activity: text(1600).optional(),
  followUpQuestion: text(1200).optional(),
});

export function finding(id, status, item, checked, nextAction, evidence = [], checklist = item) {
  return { id, status, item, checked, nextAction, evidence, checklist };
}

export function validateFindings(findings, sources) {
  const validated = z.array(findingSchema).max(50).parse(findings);
  const byId = new Map(sources.map((source) => [source.sourceId, source.text]));
  if (new Set(validated.map(({ id }) => id)).size !== validated.length ||
      validated.some(({ evidence }) => evidence.some(({ sourceId, quote }) => !byId.get(sourceId)?.includes(quote)))) {
    throw Object.assign(new Error('The review returned unsupported evidence. Retry the review.'), {
      status: 502, code: 'INVALID_EVIDENCE',
    });
  }
  return validated;
}
