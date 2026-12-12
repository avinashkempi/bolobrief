import { bathroomSample, checkBathroom, buildBathroomDraft } from './bathroom.js';
import { reviewBathroom } from './bathroom-review.js';
import { reviewClientBrief } from './client-brief.js';
import { reviewRenovation } from './renovation.js';
import { reviewDelivery } from './delivery.js';
import { reviewLesson } from './lesson.js';
import { reviewQuote, quoteOutput } from './quote.js';
import { reviewInterview, interviewOutput } from './interview.js';
import { reviewGeneral } from './general-review.js';
import { z } from 'zod';

const draftOutput = z.object({ draft: z.string().nullable().optional() });
const lessonOutput = z.object({ objective: z.string(), activity: z.string(), followUpQuestion: z.string() });
const generalOutput = z.object({ clear: z.array(z.string()), standard: z.string().nullable(), nextQuestion: z.string().nullable() });
const deliveryOutput = z.object({
  rows: z.array(z.object({
    item: z.string(), ordered: z.number().nullable(), received: z.number().nullable(), damaged: z.number().nullable(),
    shortage: z.number().optional(), excess: z.number().optional(), undamaged: z.number().nullable().optional(),
  }).passthrough()),
  report: z.string(), supplierMessage: z.string(),
});

const workflows = new Map([
  ['client-brief', {
    title: 'Review a project brief',
    description: 'Clarify deliverables, responsibilities and dependencies, or compare a new request with approved scope.',
    startPath: '/projects/new',
    examples: ['Check the software scope for a clinic booking portal.'],
    excludes: 'Physical renovation quotes and goods received.',
    references: ['approved-scope', 'other'], required: 'Brief or new request to compare.',
    output: 'Clarifying questions, scope draft or proposed change summary.',
    tools: ['source-lookup', 'approved-scope-comparison'], schema: draftOutput, review: reviewClientBrief,
  }],
  ['renovation-quote', {
    title: 'Check a renovation quote',
    description: 'Start with a bathroom. Compare site notes with an optional quote and draft the agreed work.',
    startPath: '/workflows/renovation-quote/new',
    examples: [bathroomSample],
    excludes: 'Non-bathroom work, or an explicit request for a broader pre-quote review.',
    references: ['quote'], required: 'Bathroom site notes.',
    output: 'Bathroom checklist, notes and quote excerpts, and a draft from confirmed answers.',
    sample: bathroomSample,
    analyze: checkBathroom,
    buildDraft: buildBathroomDraft,
    tools: ['bathroom-checklist', 'draft-renderer'], schema: draftOutput, review: reviewBathroom,
  }],
  ['renovation-scope', {
    title: 'Renovation Quote Check',
    description: 'Check what still needs to be specified before quoting renovation work.',
    examples: ['Check my kitchen renovation notes before I quote.'],
    excludes: 'Bathroom-specific checklist requests and delivery reconciliation.',
    references: ['quote'], required: 'Site notes.',
    output: 'Pre-quote questions and editable scope draft.',
    tools: ['source-lookup', 'renovation-checklist', 'draft-renderer'], schema: draftOutput, review: reviewRenovation,
  }],
  ['supplier-delivery', {
    title: 'Supplier Delivery Check',
    description: 'Reconcile ordered and received quantities and record damage.',
    examples: ['The invoice says 24 boxes, but I counted 20.'],
    excludes: 'Approving quotes and comparing prices.',
    references: ['order', 'received'], required: 'Order lines and confirmed received counts with matching units.',
    output: 'Item differences and a draft supplier message.',
    tools: ['source-lookup', 'quantity-reconciliation', 'report-renderer'], schema: deliveryOutput, review: reviewDelivery,
  }],
  ['lesson-learning-gap', {
    title: 'Lesson Learning-Gap Review',
    description: 'Review classroom evidence against a lesson objective.',
    examples: ['What misconception might explain this fraction work sample?'],
    excludes: 'Learner diagnosis and staff performance review.',
    references: ['objective', 'observations'], required: 'Lesson objective and anonymised observations.',
    output: 'Tentative interpretation, reteaching activity and a check for understanding.',
    tools: ['source-lookup', 'lesson-interpretation'], schema: lessonOutput, review: reviewLesson,
  }],
  ['project-quote', {
    title: 'Prepare or check a quote', description: 'Prepare an itemised commercial quote or check an existing draft.',
    examples: ['Prepare a maintenance quote for two visits at ₹4,500 each.', 'Check this design quote for revision terms.'],
    excludes: 'Stock reconciliation and formal approval of a project baseline.',
    references: ['quote', 'approved-scope', 'other'], required: 'Client conversation, quote draft or typed price lines.',
    requiredByMode: { prepare: ['conversation or price lines'], check: ['existing quote'] },
    output: 'Editable quote fields, price lines, one-time and recurring subtotals, and print draft.',
    tools: ['source-lookup', 'quote-calculator', 'bathroom-checklist', 'approved-scope-comparison', 'draft-renderer'],
    followUp: 'Ask about unpriced work, unsettled terms and conflicting coverage.',
    schema: quoteOutput, review: reviewQuote,
  }],
  ['interview-accounts', {
    title: 'Compare interview accounts', description: 'Compare attributed excerpts in the built-in fictional case.',
    examples: ['Compare the departure and call times in the fictional studio case.'],
    excludes: 'Real cases, credibility judgments and guilt conclusions.',
    references: [], required: 'The built-in studio-lockup case.',
    output: 'Fictional excerpts, proposed link, reviewer choice and decision history.',
    tools: ['fictional-excerpt-lookup', 'link-decision'], schema: interviewOutput, review: reviewInterview,
    followUp: 'Ask the reviewer which day and event each excerpt refers to until a decision is saved.',
  }],
  ['general', {
    title: 'Review', description: 'Check supplied material for missing details, unclear statements, and conflicting information.',
    examples: ['Please review these notes and flag anything I still need to confirm.'],
    excludes: 'External verification.',
    references: ['standard', 'other'], required: 'Spoken notes, typed notes or a pasted reference.',
    output: 'Findings, source excerpts and follow-up questions.',
    tools: ['source-lookup', 'completeness-checklist'], schema: generalOutput, review: reviewGeneral,
    followUp: 'Ask for the intended outcome or standard when it affects the review.',
  }],
]);

export function listWorkflows() {
  return workflowContracts().flatMap(({ id, title, description }) => {
    const { startPath } = getWorkflow(id);
    return startPath ? [{ id, title, description, startPath }] : [];
  });
}

export function workflowContracts() {
  return Array.from(workflows, ([id, { title, description, examples, excludes, references, required, requiredByMode, output, tools, followUp, schema }]) =>
    ({ id, title, purpose: description, description, examples, excludes, references, required,
      requiredByMode: requiredByMode || { review: [required] },
      output, outputSchema: z.toJSONSchema(schema), tools, schemaVersion: 1,
      followUp: followUp || 'Ask for the missing required material, or ask about an unresolved finding using its evidence.',
      stop: 'Return a validated result when sufficient material is supplied.' }));

}

export function getWorkflow(id) {
  return workflows.get(id);
}
